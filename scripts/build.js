const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const dist = path.join(root, 'dist');
const copyList = ['index.html', 'src', 'data'];

fs.rmSync(dist, { recursive: true, force: true });
fs.mkdirSync(dist, { recursive: true });

function copyRecursive(src, dest) {
  const stat = fs.statSync(src);
  if (stat.isDirectory()) {
    fs.mkdirSync(dest, { recursive: true });
    for (const item of fs.readdirSync(src)) {
      copyRecursive(path.join(src, item), path.join(dest, item));
    }
  } else {
    fs.copyFileSync(src, dest);
  }
}

for (const item of copyList) {
  copyRecursive(path.join(root, item), path.join(dist, item));
}

const required = [
  path.join(dist, 'index.html'),
  path.join(dist, 'src', 'app.js'),
  path.join(dist, 'src', 'styles.css'),
  path.join(dist, 'data', 'Hulhule_daily_data.csv')
];
for (const file of required) {
  if (!fs.existsSync(file)) {
    console.error(`Missing build output: ${file}`);
    process.exit(1);
  }
}
console.log('Build completed. Static files written to dist/.');
