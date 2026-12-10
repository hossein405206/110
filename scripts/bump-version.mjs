// Sets the frontend/cache version everywhere in one command: node scripts/bump-version.mjs 7.0.2
import fs from 'node:fs';
const v = process.argv[2];
if (!/^\d+\.\d+\.\d+$/.test(v || '')) { console.error('Usage: node scripts/bump-version.mjs X.Y.Z'); process.exit(1); }
const edit = (file, fn) => { const s = fs.readFileSync(file, 'utf8'), n = fn(s); if (n !== s) fs.writeFileSync(file, n); };
for (const f of fs.readdirSync('.').filter((f) => f.endsWith('.html')))
  edit(f, (s) => s.replace(/((?:css|js)\/(?:[\w.-]+\/)*[\w.-]+\.(?:css|js))\?v=\d+\.\d+\.\d+/g, '$1?v=' + v));
edit('js/main.js', (s) => s.replace(/(\sVERSION: ')\d+\.\d+\.\d+(')/, '$1' + v + '$2'));
edit('service-worker.js', (s) => s.replace(/(const VERSION=')\d+\.\d+\.\d+(')/, '$1' + v + '$2'));
console.log('Frontend version set to ' + v);
