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
    'getMosquePortal', 'listMosqueRings'
  ];
  for (const action of requiredActions) {
    if (!backend.includes("'" + action + "'")) errors.push('Missing backend action: ' + action);
  }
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

console.log('Quality check: ' + jsFiles.length + ' JavaScript files, ' + cssFiles.length + ' CSS files, ' + gsFiles.length + ' Apps Script files, ' + htmlFiles.length + ' HTML pages checked.');
if (errors.length) {
  console.error(errors.join('\n\n'));
  process.exitCode = 1;
} else {
  console.log('JavaScript/Apps Script syntax, CSS braces, duplicate IDs, in-page anchors and local HTML references passed.');
}
