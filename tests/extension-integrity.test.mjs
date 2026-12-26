import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const EXT_DIR = path.join(ROOT, 'extension');

test('manifest.json is valid MV3 with minimal permissions', () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(EXT_DIR, 'manifest.json'), 'utf8'));
  assert.equal(manifest.manifest_version, 3);
  assert.deepEqual(manifest.permissions, ['activeTab', 'scripting', 'storage']);
  assert.deepEqual(manifest.host_permissions, ['https://api.polar.sh/*']);
  assert.equal(manifest.action.default_popup, 'src/popup.html');
});

test('all 4 PNG icons have valid PNG signatures and exact IHDR dimensions', () => {
  const pngSig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  for (const size of [16, 32, 48, 128]) {
    const filePath = path.join(EXT_DIR, 'icons', `icon-${size}.png`);
    assert.ok(fs.existsSync(filePath), `Missing icon-${size}.png`);
    const buf = fs.readFileSync(filePath);
    assert.ok(buf.subarray(0, 8).equals(pngSig), `Invalid PNG signature in icon-${size}.png`);
    assert.equal(buf.subarray(12, 16).toString('ascii'), 'IHDR');
    assert.equal(buf.readUInt32BE(16), size, `Width mismatch for icon-${size}.png`);
    assert.equal(buf.readUInt32BE(20), size, `Height mismatch for icon-${size}.png`);
  }
});

test('popup.html is MV3 CSP compliant (no inline scripts or event handlers)', () => {
  const html = fs.readFileSync(path.join(EXT_DIR, 'src', 'popup.html'), 'utf8');
  assert.match(html, /<script type="module" src="\.\/popup\.js"><\/script>/);
  const inlineScripts = html.match(/<script\b(?![^>]*\bsrc=)[^>]*>/gi);
  assert.equal(inlineScripts, null, 'Found disallowed inline <script> in popup.html');
  assert.doesNotMatch(html, /\bon[a-z]+\s*=/i, 'Found disallowed inline event handler in popup.html');
});

test('packaged Chrome/Edge and Firefox AMO ZIPs exist and docs/privacy.html is synced', () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(EXT_DIR, 'manifest.json'), 'utf8'));
  const chromeZip = path.join(ROOT, 'dist', `ThreadVault-v${manifest.version}-chrome.zip`);
  const firefoxZip = path.join(ROOT, 'dist', `ThreadVault-v${manifest.version}-firefox.zip`);
  assert.ok(fs.existsSync(chromeZip), `Missing ZIP: ${chromeZip}`);
  assert.ok(fs.statSync(chromeZip).size > 5 * 1024, 'Chrome ZIP unexpectedly small');
  assert.ok(fs.existsSync(firefoxZip), `Missing ZIP: ${firefoxZip}`);
  assert.ok(fs.statSync(firefoxZip).size > 5 * 1024, 'Firefox ZIP unexpectedly small');
  assert.ok(fs.existsSync(path.join(ROOT, 'docs', 'index.html')), 'Missing docs/index.html');
  assert.ok(fs.existsSync(path.join(ROOT, 'docs', 'privacy.html')), 'Missing docs/privacy.html');
});
