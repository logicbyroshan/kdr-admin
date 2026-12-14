import fs from 'node:fs';
import path from 'node:path';

const appRoot = process.cwd();
const distDir = path.join(appRoot, 'dist');
const srcDir = path.join(appRoot, 'src');

const requiredDistFiles = [
  'index.html',
  'logo-sm.webp',
];

const errors = [];

if (!fs.existsSync(distDir)) {
  errors.push('Missing dist/ directory. Run `npm run build` first.');
} else {
  for (const relPath of requiredDistFiles) {
    const absPath = path.join(distDir, relPath);
    if (!fs.existsSync(absPath)) {
      errors.push(`Missing build artifact: dist/${relPath}`);
    }
  }

  const indexHtmlPath = path.join(distDir, 'index.html');
  if (fs.existsSync(indexHtmlPath)) {
    const html = fs.readFileSync(indexHtmlPath, 'utf8');
    if (!html.includes('name="robots"') || !html.includes('noindex')) {
      errors.push('dist/index.html is missing the noindex/nofollow robots meta tag.');
    }
  }

  const assetsDir = path.join(distDir, 'assets');
  if (!fs.existsSync(assetsDir) || fs.readdirSync(assetsDir).length === 0) {
    errors.push('dist/assets directory is missing or empty.');
  }
}

function scanDirectory(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      scanDirectory(fullPath);
      continue;
    }
    if (!/\.(ts|tsx|js|jsx|mjs)$/.test(entry.name)) continue;
    const content = fs.readFileSync(fullPath, 'utf8');
    if (/from\s+['"](\.\.\/)+.*(frontend|KDR Landing)|from\s+['"]@(frontend|landing)/.test(content)) {
      errors.push(`Forbidden cross-app import in ${path.relative(appRoot, fullPath)}`);
    }
  }
}

if (fs.existsSync(srcDir)) {
  scanDirectory(srcDir);
}

if (errors.length > 0) {
  console.error('KDR Admin verification failed:');
  for (const err of errors) {
    console.error(` - ${err}`);
  }
  process.exit(1);
}

console.log(`KDR Admin verification passed (${requiredDistFiles.length} core artifacts checked, 0 cross-app imports).`);
