const fs = require('node:fs');
const path = require('node:path');

const root = __dirname;
const output = path.join(root, 'mobile-app');
const excludedDirs = new Set(['.git', 'node_modules', 'android', 'mobile-app', '.github']);
const excludedFiles = new Set([
  'package.json',
  'package-lock.json',
  'capacitor.config.json',
  'mobile-build.js',
  '.gitignore',
  '.DS_Store'
]);
const allowedExtensions = new Set([
  '.html', '.css', '.js', '.json',
  '.png', '.jpg', '.jpeg', '.svg', '.webp', '.gif', '.ico',
  '.woff', '.woff2', '.ttf', '.otf'
]);

function copyStaticFiles(sourceDir, targetDir) {
  fs.mkdirSync(targetDir, { recursive: true });
  for (const entry of fs.readdirSync(sourceDir, { withFileTypes: true })) {
    if (entry.isDirectory() && excludedDirs.has(entry.name)) continue;
    if (entry.isFile() && excludedFiles.has(entry.name)) continue;

    const source = path.join(sourceDir, entry.name);
    const target = path.join(targetDir, entry.name);

    if (entry.isDirectory()) {
      copyStaticFiles(source, target);
    } else if (entry.isFile() && allowedExtensions.has(path.extname(entry.name).toLowerCase())) {
      fs.copyFileSync(source, target);
    }
  }
}

fs.rmSync(output, { recursive: true, force: true });
copyStaticFiles(root, output);

if (!fs.existsSync(path.join(output, 'index.html'))) {
  throw new Error('Mobil uygulama için index.html bulunamadı.');
}
if (!fs.existsSync(path.join(output, 'courier.html'))) {
  throw new Error('Kurye paneli courier.html bulunamadı.');
}

console.log('MotoMAX mobil dosyaları hazır: ' + output);
