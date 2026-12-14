import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const root = process.cwd();
const errors = [];
const htmlFiles = [];
const jsFiles = [];
const cssFiles = [];
const gsFiles = [];

function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === '.git' || entry.name === 'node_modules' || entry.name === 'android') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full);
    else if (entry.isFile()) {
      if (entry.name.endsWith('.html')) htmlFiles.push(full);
      if (entry.name.endsWith('.js')) jsFiles.push(full);
      if (entry.name.endsWith('.css')) cssFiles.push(full);
      if (entry.name.endsWith('.gs')) gsFiles.push(full);
    }
  }
}

walk(root);

function checkJavaScript(file, label) {
  const result = spawnSync(process.execPath, ['--check', file], { encoding: 'utf8' });
  if (result.status !== 0) errors.push('JavaScript syntax: ' + label + '\n' + (result.stderr || result.stdout));
}

for (const file of jsFiles) checkJavaScript(file, path.relative(root, file));

// Catch unbalanced CSS blocks while ignoring braces inside comments and strings.
for (const file of cssFiles) {
  const css = fs.readFileSync(file, 'utf8');
  let depth = 0, state = 'code', quote = '';
  for (let i = 0; i < css.length; i++) {
    const ch = css[i], next = css[i + 1];
    if (state === 'comment') {
      if (ch === '*' && next === '/') { state = 'code'; i++; }
      continue;
    }
    if (state === 'string') {
      if (ch === '\\\\') { i++; continue; }
      if (ch === quote) state = 'code';
      continue;
    }
    if (ch === '/' && next === '*') { state = 'comment'; i++; continue; }
    if (ch === '"' || ch === "'") { state = 'string'; quote = ch; continue; }
    if (ch === '{') depth++;
    if (ch === '}') depth--;
    if (depth < 0) break;
  }
  if (depth !== 0 || state === 'comment') errors.push('Unbalanced CSS blocks: ' + path.relative(root, file));
}

const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'halqeyar-quality-'));
try {
  for (const file of gsFiles) {
    const tempFile = path.join(tempRoot, path.basename(file) + '.js');
    fs.writeFileSync(tempFile, fs.readFileSync(file, 'utf8'), 'utf8');
    checkJavaScript(tempFile, path.relative(root, file));
  }
} finally {
  fs.rmSync(tempRoot, { recursive: true, force: true });
}

// Keep the frontend/backend contract from drifting silently.
const backendPath = path.join(root, 'apps-script', 'Code.gs');
const mainPath = path.join(root, 'js', 'main.js');
if (fs.existsSync(backendPath) && fs.existsSync(mainPath)) {
  const backend = fs.readFileSync(backendPath, 'utf8');
  const main = fs.readFileSync(mainPath, 'utf8');
  const backendVersion = backend.split("APP_VERSION = '")[1]?.split("'")[0];
  const clientBackendVersion = main.split("BACKEND_VERSION: '")[1]?.split("'")[0];
  if (!backendVersion || !clientBackendVersion || backendVersion !== clientBackendVersion) {
    errors.push('Frontend/backend version mismatch: js/main.js and apps-script/Code.gs');
  }
  const requiredActions = [
    'registerFcmToken', 'unregisterFcmToken', 'sendPushNotification',
    'listMosqueMembers', 'listRingRegistrations', 'setRingRegistrationStatus',
    'getMosquePortal', 'listMosqueRings',
    'getArcadeCatalog', 'getArcadeCoachStats', 'saveArcadeCatalog', 'getMyGameRole', 'getMyAchievements', 'startGameRun', 'submitGameScore', 'startArcadeRun', 'submitArcadeRun'
  ];
  for (const action of requiredActions) {
    if (!backend.includes("'" + action + "'")) errors.push('Missing backend action: ' + action);
  }

  const roleGuard = backend.match(/function requireApprovedMosqueRingForAction_\([^)]*\)\s*\{([\s\S]*?)\n\}/);
  if (!roleGuard) {
    errors.push('Missing approved-ring access guard');
  } else {
    const guardBody = roleGuard[1];
    if (guardBody.includes("'getMyGameRole'")) errors.push('Role lookup must remain available to ordinary member accounts');
    for (const action of ['startArcadeRun', 'submitArcadeRun']) {
      if (!guardBody.includes("'" + action + "'")) errors.push('Missing approved-ring guard for ' + action);
    }
    if (!/isApprovedRingRegistration_\(r\)/.test(guardBody)) errors.push('Approved-ring guard must use the shared approval status helper');
  }

  const scoreSubmit = backend.match(/function submitGameScore\(p\)\s*\{([\s\S]*?)\n\}/);
  if (scoreSubmit && !scoreSubmit[1].includes('hasApprovedRingRegistration_(auth.subject)')) {
    errors.push('Main game score submission must require approved ring membership');
  }

  const arcadeSubmit = backend.match(/function submitArcadeRun_\(p\)\s*\{([\s\S]*?)\n\}/);
  if (arcadeSubmit && !arcadeSubmit[1].includes('hasApprovedRingRegistration_(auth.subject)')) {
    errors.push('Arcade result submission must require approved ring membership');
  }

  const profileHtml = fs.readFileSync(path.join(root, 'profile.html'), 'utf8');
  if (!profileHtml.includes("coachToken=sessionStorage.getItem('coach_token')||''")) {
    errors.push('Profile entry guard must allow the coach session without relying on sessionStorage availability');
  }

  const gameJs = fs.readFileSync(path.join(root, 'js', 'game.js'), 'utf8');
  if (!gameJs.includes("registrationStatus==='تایید شد'||registrationStatus==='تأیید شد'")) {
    errors.push('Game page must reject unapproved ring registrations before play');
  }

  const profileJs = fs.readFileSync(path.join(root, 'js', 'profile.js'), 'utf8');
  if (!profileJs.includes("setRole('unknown')") || !profileJs.includes("unknown:'تشخیص نقش ناموفق'")) {
    errors.push('Profile must not mislabel a failed role lookup as an ordinary account');
  }

  const profileCss = fs.readFileSync(path.join(root, 'css', 'profile.css'), 'utf8');
  if (!profileCss.includes('.profile-page [hidden]{display:none!important}')) {
    errors.push('Role-specific hidden profile sections must remain hidden despite component display styles');
  }
  if (!profileJs.includes("unregistered:'عضو عادی'")) errors.push('Profile role label must use the ordinary-member label');
  if (!gameJs.includes("unregistered:'عضو عادی'")) errors.push('Leaderboard role label must match the ordinary-member label');
}

const attrPattern = /\b(?:src|href)\s*=\s*(["'])(.*?)\1/gi;
for (const page of htmlFiles) {
  const html = fs.readFileSync(page, 'utf8');
  const themeColorCount = [...html.matchAll(/<meta\\b[^>]*name=["']theme-color["']/gi)].length;
  if (themeColorCount > 1) errors.push('Duplicate theme-color meta tags: ' + path.relative(root, page));
  const viewportCount = [...html.matchAll(/<meta\\b[^>]*name=["']viewport["']/gi)].length;
  if (viewportCount > 1) errors.push('Duplicate viewport meta tags: ' + path.relative(root, page));
  for (const match of html.matchAll(attrPattern)) {
    const raw = match[2].trim();
    if (!raw || raw.startsWith('#') || raw.includes("'+") || raw.includes('\${') || /^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(raw)) continue;
    let clean;
    try { clean = decodeURIComponent(raw.split(/[?#]/, 1)[0]); }
    catch (_) { errors.push('Invalid URL encoding: ' + path.relative(root, page) + ' → ' + raw); continue; }
    if (!clean || clean.startsWith('/')) continue;
    const target = path.resolve(path.dirname(page), clean);
    if (!target.startsWith(root + path.sep) || !fs.existsSync(target)) {
      errors.push('Missing local asset/link: ' + path.relative(root, page) + ' → ' + raw);
    }
  }

  const markup = html
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, '');
  const seenIds = new Set();
  for (const match of markup.matchAll(/\bid\s*=\s*(["'])(.*?)\1/gi)) {
    const id = match[2];
    if (!id) continue;
    if (seenIds.has(id)) errors.push('Duplicate HTML id: ' + path.relative(root, page) + ' → ' + id);
    seenIds.add(id);
  }
  for (const match of markup.matchAll(/\bhref\s*=\s*(["'])#([^"']+)\1/gi)) {
    if (!seenIds.has(match[2])) errors.push('Missing in-page anchor: ' + path.relative(root, page) + ' → #' + match[2]);
  }
}

// Frontend cache version must be identical in main.js, the service worker and every ?v= parameter,
// and halqeh-ds.css must stay the last stylesheet of every page.
{
  const feVersion = (fs.readFileSync(mainPath, 'utf8').match(/\sVERSION: '(\d+\.\d+\.\d+)'/) || [])[1];
  const swVersion = (fs.readFileSync(path.join(root, 'service-worker.js'), 'utf8').match(/const VERSION='([\d.]+)'/) || [])[1];
  if (!feVersion || feVersion !== swVersion) errors.push('Frontend version mismatch: js/main.js (' + feVersion + ') vs service-worker.js (' + swVersion + ')');
  for (const page of htmlFiles) {
    const html = fs.readFileSync(page, 'utf8');
    const stale = [...html.matchAll(/(?:css|js)\/[\w.-]+\.(?:css|js)\?v=([\d.]+)/g)].find((m) => m[1] !== feVersion);
    if (stale) errors.push('Stale ?v= parameter (' + stale[1] + ' != ' + feVersion + '): ' + path.relative(root, page) + ' — run: node scripts/bump-version.mjs ' + feVersion);
    const sheets = [...html.matchAll(/<link[^>]+rel="stylesheet"[^>]*href="([^"]+)"/g)].map((m) => m[1]);
    if (!sheets.length || !/halqeh-ds\.css/.test(sheets[sheets.length - 1])) errors.push('halqeh-ds.css must be the last stylesheet: ' + path.relative(root, page));
  }
}

console.log('Quality check: ' + jsFiles.length + ' JavaScript files, ' + cssFiles.length + ' CSS files, ' + gsFiles.length + ' Apps Script files, ' + htmlFiles.length + ' HTML pages checked.');
if (errors.length) {
  console.error(errors.join('\n\n'));
  process.exitCode = 1;
} else {
  console.log('JavaScript/Apps Script syntax, CSS braces, duplicate IDs, in-page anchors and local HTML references passed.');
}
