import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const out = path.join(root, 'www');
const allowedFiles = /\\.(html|webmanifest)$/i;
const allowedDirs = ['css', 'js', 'images', 'fonts'];

fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });

for (const entry of fs.readdirSync(root, { withFileTypes: true })) {
  if (entry.isFile() && allowedFiles.test(entry.name)) {
    fs.copyFileSync(path.join(root, entry.name), path.join(out, entry.name));
  }
}
for (const dir of allowedDirs) {
  const src = path.join(root, dir);
  if (fs.existsSync(src) && fs.statSync(src).isDirectory()) {
    fs.cpSync(src, path.join(out, dir), { recursive: true });
  }
}
console.log('Prepared Capacitor web assets in ./www');
