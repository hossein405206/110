import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const root = process.cwd();
const errors = [];
const htmlFiles = [];
const jsFiles = [];

function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === '.git' || entry.name === 'node_modules' || entry.name === 'android') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full);
    else if (entry.isFile()) {
      if (entry.name.endsWith('.html')) htmlFiles.push(full);
      if (entry.name.endsWith('.js')) jsFiles.push(full);
    }
  }
}

walk(root);

for (const file of jsFiles) {
  const result = spawnSync(process.execPath, ['--check', file], { encoding: 'utf8' });
  if (result.status !== 0) {
    errors.push(`JavaScript syntax: ${path.relative(root, file)}\n${result.stderr || result.stdout}`);
  }
}

const attrPattern = /\b(?:src|href)\s*=\s*(["'])(.*?)\1/gi;
for (const page of htmlFiles) {
  const html = fs.readFileSync(page, 'utf8');
  for (const match of html.matchAll(attrPattern)) {
    const raw = match[2].trim();
    if (!raw || raw.startsWith('#') || raw.includes("'+") || raw.includes('\${') || /^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(raw)) continue;
    const clean = decodeURIComponent(raw.split(/[?#]/, 1)[0]);
    if (!clean || clean.startsWith('/')) continue;
    const target = path.resolve(path.dirname(page), clean);
    if (!target.startsWith(root + path.sep) || !fs.existsSync(target)) {
      errors.push(`Missing local asset/link: ${path.relative(root, page)} → ${raw}`);
    }
  }
}

console.log(`Quality check: ${jsFiles.length} JavaScript files, ${htmlFiles.length} HTML pages checked.`);
if (errors.length) {
  console.error(errors.join('\n\n'));
  process.exitCode = 1;
} else {
  console.log('All JavaScript syntax and local HTML references passed.');
}
