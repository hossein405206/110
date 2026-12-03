'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '..', 'Code.gs'), 'utf8');

function makeEnvironment() {
  const context = { console };
  vm.createContext(context);
  vm.runInContext(source, context, { filename: 'Code.gs' });

  const tables = {};
  function makeRow(sheetName, values) {
    return context.HEADERS[sheetName].map((key) =>
      Object.prototype.hasOwnProperty.call(values, key) ? values[key] : ''
    );
  }
  function seed(sheetName, rows) {
    tables[sheetName] = [context.HEADERS[sheetName]].concat(rows.map((row) => makeRow(sheetName, row)));
  }

  seed('مساجد', [
    { id: 'mosque-A', name: 'مسجد الف', status: 'فعال', features: JSON.stringify({ game: true, events: true, schedule: true, registrations: true, attendance: true, reports: true, feedback: true }) },
    { id: 'mosque-B', name: 'مسجد ب', status: 'فعال', features: JSON.stringify({ game: true, events: true, schedule: true, registrations: true, attendance: true, reports: true, feedback: true }) }
  ]);
  seed('رویدادها', [
    { id: 'shared-event', title: 'رویداد الف', active: true, mosqueId: 'mosque-A' },
    { id: 'shared-event', title: 'رویداد ب', active: true, mosqueId: 'mosque-B' }
  ]);
  seed('بازی', [
    { weekKey: '2026-12-01', memberId: 'member-A', playerName: 'عضو الف', score: 12, mosqueId: 'mosque-A' },
    { weekKey: '2026-12-01', memberId: 'member-A', playerName: 'عضو الف', score: 99, mosqueId: 'mosque-B' }
  ]);
  seed('اعضا', [
    { id: 'member-A', firstName: 'علی', lastName: 'الف', name: 'علی الف', phone: '09120000001', active: true, approvalStatus: 'approved' },
    { id: 'member-B', firstName: 'رضا', lastName: 'ب', name: 'رضا ب', phone: '09120000002', active: true, approvalStatus: 'approved' }
  ]);
  seed('عضویت‌های مسجد', [
    { id: 'membership-A', mosqueId: 'mosque-A', memberId: 'member-A', status: 'تأیید شد' },
    { id: 'membership-B', mosqueId: 'mosque-B', memberId: 'member-B', status: 'تأیید شد' }
  ]);

  context.getSheet = (name) => ({
    getName: () => name,
    getDataRange: () => ({ getValues: () => tables[name] || [context.HEADERS[name] || []] })
  });
  return { context, tables };
}

test('operational reads only return rows for the active mosque', () => {
  const { context } = makeEnvironment();
  context.setTenantContext_('mosque-A');
  const rows = context.getSheetObjects('رویدادها');
  assert.equal(rows.length, 1);
  assert.equal(rows[0].title, 'رویداد الف');
  assert.equal(rows[0].__rowNumber, 2);
});

test('operational reads fail closed when no mosque is selected', () => {
  const { context } = makeEnvironment();
  context.setTenantContext_('');
  assert.deepEqual(JSON.parse(JSON.stringify(context.getSheetObjects('رویدادها'))), []);
  assert.throws(() => context.rowToArray('رویدادها', { id: 'new-event' }), /بدون انتخاب مسجد/);
});

test('writes cannot override the signed active mosque context', () => {
  const { context } = makeEnvironment();
  context.setTenantContext_('mosque-A');
  const row = context.rowToArray('رویدادها', { id: 'new-event', title: 'رویداد تازه' });
  const mosqueIndex = context.HEADERS['رویدادها'].indexOf('mosqueId');
  assert.equal(row[mosqueIndex], 'mosque-A');
  assert.throws(
    () => context.rowToArray('رویدادها', { id: 'forged', mosqueId: 'mosque-B' }),
    /مسجد دیگر/
  );
});

test('row updates resolve physical sheet rows and cannot cross mosque boundaries', () => {
  const { context } = makeEnvironment();
  context.setTenantContext_('mosque-A');
  const sheet = context.getSheet('رویدادها');
  assert.equal(context.findRow(sheet, 'id', 'shared-event'), 2);
  context.setTenantContext_('mosque-B');
  assert.equal(context.findRow(sheet, 'id', 'shared-event'), 3);
  context.setTenantContext_('');
  assert.throws(() => context.findRow(sheet, 'id', 'shared-event'), /مسجد فعال/);
});

test('member roster only contains approved members of the active mosque', () => {
  const { context } = makeEnvironment();
  context.setTenantContext_('mosque-A');
  const members = context.listActiveMembers();
  assert.equal(members.length, 1);
  assert.equal(members[0].id, 'member-A');
});

test('lifetime game best is calculated within the active mosque', () => {
  const { context } = makeEnvironment();
  context.setTenantContext_('mosque-A');
  assert.equal(context.getMosqueLifetimeBest_('member-A'), 12);
  context.setTenantContext_('mosque-B');
  assert.equal(context.getMosqueLifetimeBest_('member-A'), 99);
});

test('public operational endpoints require an explicit mosque when several are active', () => {
  const { context } = makeEnvironment();
  assert.throws(
    () => context.prepareTenantAction_({}, 'listEvents'),
    /ابتدا مسجد را انتخاب کن/
  );
  context.prepareTenantAction_({ mosqueId: 'mosque-B' }, 'listEvents');
  assert.equal(context.getSheetObjects('رویدادها')[0].title, 'رویداد ب');
});

test('member cannot choose a mosque without an approved membership', () => {
  const { context } = makeEnvironment();
  context.requireToken = () => ({ role: 'member', subject: '09120000001' });
  context.findMemberByPhone = () => ({ id: 'member-A' });
  assert.throws(
    () => context.prepareTenantAction_({ token: 'member-token', mosqueId: 'mosque-B' }, 'getGameData'),
    /عضویت تأییدشده/
  );
  context.prepareTenantAction_({ token: 'member-token', mosqueId: 'mosque-A' }, 'getGameData');
  assert.equal(context.getSheetObjects('بازی')[0].score, 12);
});

test('coach cannot override the mosque bound to the signed token', () => {
  const { context } = makeEnvironment();
  context.requireToken = () => ({ role: 'coach', isMaster: false, mosqueId: 'mosque-A' });
  assert.throws(
    () => context.prepareTenantAction_({ token: 'coach-token', mosqueId: 'mosque-B' }, 'getGameData'),
    /دسترسی به مسجد درخواستی مجاز نیست/
  );
  context.prepareTenantAction_({ token: 'coach-token' }, 'getGameData');
  assert.equal(context.getSheetObjects('بازی')[0].score, 12);
});

test('disabled mosque features hide reads and reject writes without breaking other tenants', () => {
  const { context, tables } = makeEnvironment();
  const featuresIndex = context.HEADERS['مساجد'].indexOf('features');
  const features = JSON.parse(tables['مساجد'][1][featuresIndex]);
  features.events = false;
  tables['مساجد'][1][featuresIndex] = JSON.stringify(features);
  context.setTenantContext_('mosque-A');
  assert.deepEqual(JSON.parse(JSON.stringify(context.getSheetObjects('رویدادها'))), []);
  assert.throws(
    () => context.rowToArray('رویدادها', { id: 'blocked-event' }),
    /غیرفعال/
  );
  context.setTenantContext_('mosque-B');
  assert.equal(context.getSheetObjects('رویدادها')[0].title, 'رویداد ب');
});

test('every operational tenant sheet has a mosqueId column', () => {
  const { context } = makeEnvironment();
  for (const name of context.TENANT_SCOPED_SHEETS_) {
    assert.ok(context.HEADERS[name], 'missing headers for ' + name);
    assert.ok(context.HEADERS[name].includes('mosqueId'), 'missing mosqueId in ' + name);
  }
  assert.ok(context.HEADERS['مسئولان مسجد'].includes('accountType'));
  assert.ok(context.HEADERS['دستگاه‌های اعلان'].includes('mosqueId'));
});

test('changed browser scripts remain syntactically valid', () => {
  const root = path.join(__dirname, '..', '..');
  for (const file of [
    'js/main.js',
    'js/auth.js',
    'js/mosques.js',
    'js/attendance.js',
    'js/coach.js',
    'js/network-admin.js'
  ]) {
    const code = fs.readFileSync(path.join(root, file), 'utf8');
    assert.doesNotThrow(() => new Function(code), file + ' must parse');
  }
});

test('member sign-in selects only an approved mosque membership', () => {
  const { context, tables } = makeEnvironment();
  const headers = context.HEADERS['عضویت‌های مسجد'];
  tables['عضویت‌های مسجد'].push(headers.map((key) => ({id:'membership-A-B',mosqueId:'mosque-B',memberId:'member-A',status:'تأیید شد'})[key] || ''));
  assert.equal(context.setMemberLoginMosqueContext_({ id: 'member-A' }, { mosqueId: 'mosque-A' }), 'mosque-A');
  assert.equal(context.getMosqueLifetimeBest_('member-A'), 12);
  assert.equal(context.setMemberLoginMosqueContext_({ id: 'member-A' }, { mosqueId: 'mosque-B' }), 'mosque-B');
  assert.equal(context.getMosqueLifetimeBest_('member-A'), 99);
  assert.equal(context.setMemberLoginMosqueContext_({ id: 'member-A' }, { mosqueId: 'mosque-C' }), '');
  assert.equal(context.ACTIVE_MOSQUE_CONTEXT_, '');
  assert.throws(() => context.rowToArray('بازی', { memberId: 'member-A' }), /بدون انتخاب مسجد/);
});

test('legacy official assignment is bound to one mosque and cannot be duplicated', () => {
  const { context, tables } = makeEnvironment();
  tables['مسئولان مسجد'] = [context.HEADERS['مسئولان مسجد']];
  const headers = context.HEADERS['مسئولان مسجد'];
  const row = { id:'official-A', mosqueId:'mosque-A', coachCode:'ATT-GUIDE-ABC12345', coachName:'مسئول حضور', role:'attendance', active:true, accountType:'official' };
  tables['مسئولان مسجد'].push(headers.map(k => row[k] == null ? '' : row[k]));
  assert.equal(context.officialMosqueAssignment_('ATT-GUIDE-ABC12345','attendance'),'mosque-A');
  const second = Object.assign({},row,{id:'official-B',mosqueId:'mosque-B'});
  tables['مسئولان مسجد'].push(headers.map(k => second[k] == null ? '' : second[k]));
  assert.equal(context.officialMosqueAssignment_('ATT-GUIDE-ABC12345','attendance'),'');
});

test('FCM recipient selection isolates a mosque unless network scope is explicit', () => {
  const { context } = makeEnvironment();
  const tokenA='A'.repeat(64),tokenB='B'.repeat(64),tokenC='C'.repeat(64),legacyToken='L'.repeat(64);
  const devices = [
    { token:tokenA, mosqueId:'mosque-A', active:true },
    { token:tokenB, mosqueId:'mosque-B', active:true },
    { token:tokenA, mosqueId:'mosque-B', active:true },
    { token:tokenC, mosqueId:'mosque-A', active:false },
    { token:tokenC, mosqueId:'mosque-B', active:true },
    { token:legacyToken, mosqueId:'', active:true }
  ];
  assert.deepEqual(
    JSON.parse(JSON.stringify(context.filterFcmDevicesForScope_(devices,'mosque','mosque-A'))),
    [devices[0]]
  );
  assert.equal(context.filterFcmDevicesForScope_(devices,'network','').length,4);
});

test('member login cannot invent a mosque when no approved membership exists', () => {
  const { context } = makeEnvironment();
  assert.equal(context.setMemberLoginMosqueContext_({id:'member-without-membership'},{mosqueId:'mosque-A'}),'');
  assert.equal(context.ACTIVE_MOSQUE_CONTEXT_,'');
});

test('pending membership review is scoped to the requested mosque', () => {
  const { context, tables } = makeEnvironment();
  const headers = context.HEADERS['عضویت‌های مسجد'];
  const pendingA = {id:'pending-A',mosqueId:'mosque-A',memberId:'member-A',status:'در انتظار بررسی'};
  const pendingB = {id:'pending-B',mosqueId:'mosque-B',memberId:'member-A',status:'در انتظار بررسی'};
  tables['عضویت‌های مسجد'].push(headers.map(k => pendingA[k] == null ? '' : pendingA[k]));
  tables['عضویت‌های مسجد'].push(headers.map(k => pendingB[k] == null ? '' : pendingB[k]));
  assert.equal(context.pendingMembershipForMember_('member-A','mosque-A').id,'pending-A');
  assert.equal(context.pendingMembershipForMember_('member-A','mosque-B').id,'pending-B');
  assert.equal(context.pendingMembershipForMember_('member-A','mosque-C'),null);
});

test('legacy camp official can manage registrations but not unrelated features', () => {
  const { context } = makeEnvironment();
  context.requireToken = () => ({ role:'camp', isMaster:false, permissions:{registrations:true,events:true} });
  assert.equal(context.requireCoachPermission('camp-token','registrations').role,'camp');
  assert.throws(() => context.requireCoachPermission('camp-token','game'), /فقط به مدیریت اردو/);
});

test('legacy attendance official receives only its assigned mosque context', () => {
  const { context } = makeEnvironment();
  context.requireToken = () => ({ role:'attendance', mosqueId:'mosque-A', permissions:{} });
  context.prepareTenantAction_({token:'attendance-token'},'getAttendanceToday');
  assert.equal(context.ACTIVE_MOSQUE_CONTEXT_,'mosque-A');
  context.requireToken = () => ({ role:'attendance', mosqueId:'', permissions:{} });
  assert.throws(() => context.prepareTenantAction_({token:'unassigned-token'},'getAttendanceToday'), /هنوز مسجدی تخصیص داده نشده/);
});
