import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const EXT_DIR = path.join(ROOT, 'extension');
const LANDING_DIR = path.join(ROOT, 'landing');
const DOCS_DIR = path.join(ROOT, 'docs');
const DIST_DIR = path.join(ROOT, 'dist');
const FF_STAGE_DIR = path.join(DIST_DIR, '_firefox-stage');

const manifestPath = path.join(EXT_DIR, 'manifest.json');
if (!fs.existsSync(manifestPath)) {
  throw new Error(`Missing manifest.json at ${manifestPath}`);
}

const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
if (manifest.manifest_version !== 3) {
  throw new Error(`Expected manifest_version 3, got ${manifest.manifest_version}`);
}

for (const size of ['16', '32', '48', '128']) {
  const iconFile = path.join(EXT_DIR, 'icons', `icon-${size}.png`);
  if (!fs.existsSync(iconFile)) {
    throw new Error(`Missing required icon: ${iconFile}. Run npm run icons first.`);
  }
}

function zipFolderContents(sourceDir, outZipPath) {
  if (fs.existsSync(outZipPath)) fs.rmSync(outZipPath, { force: true });
  if (process.platform === 'win32') {
    const escapedSrc = path.join(sourceDir, '*').replace(/'/g, "''");
    const escapedZip = outZipPath.replace(/'/g, "''");
    const psCmd = `Compress-Archive -Path '${escapedSrc}' -DestinationPath '${escapedZip}' -Force`;
    execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', psCmd], {
      stdio: 'inherit',
    });
  } else {
    execFileSync('zip', ['-r', outZipPath, '.'], {
      cwd: sourceDir,
      stdio: 'inherit',
    });
  }
  const stat = fs.statSync(outZipPath);
  if (stat.size < 5 * 1024) {
    throw new Error(`Extension archive is unexpectedly small (${stat.size} bytes): ${outZipPath}`);
  }
  return stat.size;
}

fs.mkdirSync(DIST_DIR, { recursive: true });

// 1. Chrome / Edge / Brave / Arc / Opera package
const chromeZipPath = path.join(DIST_DIR, `ThreadVault-v${manifest.version}-chrome.zip`);
const chromeSize = zipFolderContents(EXT_DIR, chromeZipPath);
console.log(
  `[ThreadVault build] Packaged ${path.relative(ROOT, chromeZipPath)} (${chromeSize} bytes)`
);

// 2. Firefox Add-ons (AMO) package with required Gecko metadata + data_collection_permissions
fs.rmSync(FF_STAGE_DIR, { recursive: true, force: true });
fs.cpSync(EXT_DIR, FF_STAGE_DIR, { recursive: true });

const ffManifest = {
  ...manifest,
  browser_specific_settings: {
    gecko: {
      id: 'threadvault@fruyorsan.github.io',
      strict_min_version: '140.0',
      data_collection_permissions: {
        required: ['none'],
      },
    },
  },
};
fs.writeFileSync(
  path.join(FF_STAGE_DIR, 'manifest.json'),
  JSON.stringify(ffManifest, null, 2) + '\n',
  'utf8'
);

const ffZipPath = path.join(DIST_DIR, `ThreadVault-v${manifest.version}-firefox.zip`);
const ffSize = zipFolderContents(FF_STAGE_DIR, ffZipPath);
fs.rmSync(FF_STAGE_DIR, { recursive: true, force: true });
console.log(
  `[ThreadVault build] Packaged ${path.relative(ROOT, ffZipPath)} (${ffSize} bytes)`
);

// 3. Sync landing/ -> docs/ for GitHub Pages
fs.rmSync(DOCS_DIR, { recursive: true, force: true });
fs.cpSync(LANDING_DIR, DOCS_DIR, { recursive: true });
console.log('[ThreadVault build] Synced landing/ -> docs/');
