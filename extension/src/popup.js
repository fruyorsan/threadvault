import { CONFIG } from './config.js';
import {
  normalizeThread,
  slugifyFilename,
  exportMarkdown,
  exportObsidianMarkdown,
  exportCodeBundle,
  exportJson,
  exportPrintableHtml,
} from './core/exporters.js';
import {
  createPolarLicenseClient,
  createChromeStorageAdapter,
} from './core/polar-license.js';

const hasChromeStorage = typeof chrome !== 'undefined' && Boolean(chrome.storage?.local);
const storageAdapter = hasChromeStorage ? createChromeStorageAdapter(chrome.storage.local) : null;

const hasRealOrgId =
  Boolean(CONFIG.polarOrganizationId) && !CONFIG.polarOrganizationId.includes('REPLACE_WITH_');

const licenseClient = hasRealOrgId
  ? createPolarLicenseClient({
      organizationId: CONFIG.polarOrganizationId,
      sandbox: CONFIG.sandbox,
      offlineGraceDays: CONFIG.offlineGraceDays,
      storage: storageAdapter,
    })
  : null;

const state = {
  thread: null,
  selectedIndices: new Set(),
  isPro: false,
  licenseKey: '',
};

const $ = (id) => document.getElementById(id);

function showBanner(text, kind = 'ok') {
  const el = $('status-banner');
  if (!el) return;
  el.textContent = text;
  el.className = `banner ${kind}`;
  el.hidden = false;
}

function clearBanner() {
  const el = $('status-banner');
  if (el) el.hidden = true;
}

function switchTab(tabName) {
  document.querySelectorAll('.tab').forEach((btn) => {
    const active = btn.dataset.tab === tabName;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-selected', active ? 'true' : 'false');
  });
  ['export', 'turns', 'pro'].forEach((name) => {
    const panel = $(`panel-${name}`);
    if (panel) panel.hidden = name !== tabName;
  });
}

function updateProUi(isPro, detailText) {
  state.isPro = Boolean(isPro);
  document.body.classList.toggle('is-pro', state.isPro);
  const badge = $('tier-badge');
  if (badge) {
    badge.textContent = state.isPro ? 'PRO' : 'Free';
    badge.className = state.isPro ? 'badge badge-pro' : 'badge badge-free';
  }
  const licState = $('license-state');
  if (licState && detailText) {
    licState.textContent = detailText;
  }
}

function getSelectedIndicesArray() {
  if (!state.thread) return [];
  if (!state.isPro) {
    return state.thread.messages.map((_, i) => i);
  }
  return Array.from(state.selectedIndices).sort((a, b) => a - b);
}

function renderTurnsList() {
  const list = $('turns-list');
  const countPill = $('selected-count');
  if (!list) return;
  list.innerHTML = '';

  const messages = state.thread?.messages || [];
  if (countPill) countPill.textContent = String(state.selectedIndices.size);

  if (messages.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'thread-stats';
    empty.textContent = 'No conversation turns detected on this tab.';
    list.appendChild(empty);
    return;
  }

  messages.forEach((msg, idx) => {
    const label = document.createElement('label');
    label.className = 'turn-item';

    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.checked = state.selectedIndices.has(idx);
    checkbox.addEventListener('change', () => {
      if (checkbox.checked) state.selectedIndices.add(idx);
      else state.selectedIndices.delete(idx);
      if (countPill) countPill.textContent = String(state.selectedIndices.size);
    });

    const wrap = document.createElement('div');
    const meta = document.createElement('div');
    meta.className = 'turn-meta';
    meta.textContent = `#${idx + 1} · ${msg.role.toUpperCase()} · ${msg.wordCount}w`;
    const preview = document.createElement('div');
    preview.className = 'turn-preview';
    preview.textContent = msg.text.slice(0, 140);
    wrap.appendChild(meta);
    wrap.appendChild(preview);

    label.appendChild(checkbox);
    label.appendChild(wrap);
    list.appendChild(label);
  });
}

function downloadFile(filename, content, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function openPrintableTab(html) {
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  if (typeof chrome !== 'undefined' && chrome.tabs?.create) {
    chrome.tabs.create({ url });
  } else {
    window.open(url, '_blank', 'noopener');
  }
}

function ensureThread() {
  if (!state.thread || state.thread.messages.length === 0) {
    showBanner('No extractable content found on this tab.', 'warn');
    return false;
  }
  if (state.isPro && state.selectedIndices.size === 0) {
    showBanner('Select at least one turn in "Select Turns".', 'warn');
    return false;
  }
  return true;
}

function requirePro() {
  if (state.isPro) return true;
  switchTab('pro');
  showBanner('Unlock ThreadVault Pro ($9 one-time) to use this export format.', 'warn');
  return false;
}

async function loadActiveTab() {
  try {
    if (typeof chrome === 'undefined' || !chrome.tabs?.query || !chrome.scripting?.executeScript) {
      $('platform-badge').textContent = 'Demo';
      $('thread-title').textContent = 'Open inside Chrome extension popup';
      return;
    }

    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.id || !tab.url || /^(chrome|edge|about|chrome-extension):/i.test(tab.url)) {
      $('platform-badge').textContent = 'Restricted';
      $('thread-title').textContent = 'Open ChatGPT, Claude, Gemini, or any web page';
      $('thread-stats').textContent = 'Browser internal pages cannot be exported.';
      return;
    }

    const [injection] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      files: ['src/page-extractor.js'],
    });

    const raw = injection?.result;
    if (!raw) {
      $('platform-badge').textContent = 'Empty';
      $('thread-title').textContent = 'Could not read page content.';
      return;
    }

    state.thread = normalizeThread(raw);
    state.selectedIndices = new Set(state.thread.messages.map((_, i) => i));

    $('platform-badge').textContent = state.thread.platform;
    $('thread-title').textContent = state.thread.title;
    $('thread-stats').textContent =
      `${state.thread.stats.turns} turns · ${state.thread.stats.words} words · ${state.thread.stats.codeBlocks} code blocks`;

    renderTurnsList();
  } catch (err) {
    $('platform-badge').textContent = 'Error';
    $('thread-title').textContent = 'Unable to inspect this tab';
    showBanner(err?.message || 'Permission denied on this page.', 'err');
  }
}

async function hydrateLicense() {
  if (!licenseClient) {
    updateProUi(false, 'Status: Free tier (Polar Org ID not yet configured)');
    return;
  }
  const cached = await licenseClient.getCachedState();
  if (cached?.key) {
    state.licenseKey = cached.key;
    $('license-input').value = cached.key;
  }
  if (cached?.valid) {
    updateProUi(true, `Status: PRO active (${cached.key})`);
    try {
      const check = await licenseClient.validate({ key: cached.key, activationId: cached.activationId });
      if (check.valid) {
        updateProUi(
          true,
          check.offline
            ? `Status: PRO active (offline grace · ${cached.key})`
            : `Status: PRO verified (${cached.key})`
        );
      } else {
        updateProUi(false, 'Status: License revoked or expired');
      }
    } catch {
      // Keep cached state if validation hits transient error
    }
  } else {
    updateProUi(false, 'Status: Free tier active');
  }
}

function wireEvents() {
  document.querySelectorAll('.tab').forEach((btn) => {
    btn.addEventListener('click', () => {
      clearBanner();
      switchTab(btn.dataset.tab);
    });
  });

  // Free exports
  $('btn-copy-md').addEventListener('click', async () => {
    if (!ensureThread()) return;
    const md = exportMarkdown(state.thread, { selectedIndices: getSelectedIndicesArray() });
    try {
      await navigator.clipboard.writeText(md);
      showBanner('Markdown copied to clipboard!', 'ok');
    } catch {
      showBanner('Clipboard blocked — use Download .md instead.', 'warn');
    }
  });

  $('btn-dl-md').addEventListener('click', () => {
    if (!ensureThread()) return;
    const md = exportMarkdown(state.thread, { selectedIndices: getSelectedIndicesArray() });
    downloadFile(`${slugifyFilename(state.thread.title)}.md`, md, 'text/markdown;charset=utf-8');
    showBanner('Downloaded clean Markdown (.md)!', 'ok');
  });

  // Pro exports
  $('btn-pdf-light').addEventListener('click', () => {
    if (!requirePro() || !ensureThread()) return;
    const html = exportPrintableHtml(state.thread, {
      selectedIndices: getSelectedIndicesArray(),
      theme: 'light',
    });
    openPrintableTab(html);
    showBanner('Opened Light Print-Ready PDF tab (Ctrl+P / ⌘P).', 'ok');
  });

  $('btn-pdf-dark').addEventListener('click', () => {
    if (!requirePro() || !ensureThread()) return;
    const html = exportPrintableHtml(state.thread, {
      selectedIndices: getSelectedIndicesArray(),
      theme: 'dark',
    });
    openPrintableTab(html);
    showBanner('Opened Dark Print-Ready PDF tab (Ctrl+P / ⌘P).', 'ok');
  });

  $('btn-obsidian').addEventListener('click', () => {
    if (!requirePro() || !ensureThread()) return;
    const md = exportObsidianMarkdown(state.thread, {
      selectedIndices: getSelectedIndicesArray(),
      useCallouts: true,
    });
    downloadFile(`${slugifyFilename(state.thread.title)}-obsidian.md`, md, 'text/markdown;charset=utf-8');
    showBanner('Downloaded Obsidian YAML note (.md)!', 'ok');
  });

  $('btn-code-bundle').addEventListener('click', () => {
    if (!requirePro() || !ensureThread()) return;
    const md = exportCodeBundle(state.thread, {
      selectedIndices: getSelectedIndicesArray(),
      format: 'markdown',
    });
    downloadFile(`${slugifyFilename(state.thread.title)}-code.md`, md, 'text/markdown;charset=utf-8');
    showBanner('Downloaded extracted Code Bundle (.md)!', 'ok');
  });

  $('btn-json').addEventListener('click', () => {
    if (!requirePro() || !ensureThread()) return;
    const json = exportJson(state.thread, { selectedIndices: getSelectedIndicesArray() });
    downloadFile(`${slugifyFilename(state.thread.title)}.json`, json, 'application/json;charset=utf-8');
    showBanner('Downloaded JSON Archive (.json)!', 'ok');
  });

  // Turn selection helpers
  $('btn-select-all').addEventListener('click', () => {
    if (!state.thread) return;
    state.selectedIndices = new Set(state.thread.messages.map((_, i) => i));
    renderTurnsList();
  });

  $('btn-select-assistant').addEventListener('click', () => {
    if (!state.thread) return;
    state.selectedIndices = new Set(
      state.thread.messages.map((m, i) => (m.role === 'assistant' ? i : -1)).filter((i) => i >= 0)
    );
    renderTurnsList();
  });

  $('btn-select-none').addEventListener('click', () => {
    state.selectedIndices = new Set();
    renderTurnsList();
  });

  // Pro purchase & license actions
  $('btn-buy-pro').addEventListener('click', () => {
    if (!CONFIG.polarCheckoutUrl || CONFIG.polarCheckoutUrl.includes('REPLACE_WITH_')) {
      showBanner('Set polarCheckoutUrl in extension/src/config.js to open live Polar checkout.', 'warn');
      return;
    }
    if (typeof chrome !== 'undefined' && chrome.tabs?.create) {
      chrome.tabs.create({ url: CONFIG.polarCheckoutUrl });
    } else {
      window.open(CONFIG.polarCheckoutUrl, '_blank', 'noopener');
    }
  });

  $('btn-activate').addEventListener('click', async () => {
    if (!licenseClient) {
      showBanner('Set polarOrganizationId in extension/src/config.js first.', 'warn');
      return;
    }
    const key = $('license-input').value.trim();
    if (!key) {
      showBanner('Enter your TVPRO-... license key.', 'warn');
      return;
    }
    try {
      const res = await licenseClient.activate({ key, label: 'Chrome Extension' });
      state.licenseKey = res.key;
      updateProUi(true, `Status: PRO active (${res.key})`);
      showBanner('Pro Lifetime unlocked! All export formats are ready.', 'ok');
    } catch (err) {
      showBanner(err?.message || 'Activation failed.', 'err');
    }
  });

  $('btn-validate').addEventListener('click', async () => {
    if (!licenseClient) {
      showBanner('Set polarOrganizationId in extension/src/config.js first.', 'warn');
      return;
    }
    const key = $('license-input').value.trim();
    try {
      const res = await licenseClient.validate({ key: key || undefined });
      if (res.valid) {
        updateProUi(
          true,
          res.offline ? `Status: PRO active (offline grace)` : `Status: PRO verified (${res.key})`
        );
        showBanner(res.offline ? 'Valid (offline grace cache).' : 'License key is valid!', 'ok');
      } else {
        updateProUi(false, 'Status: License invalid or revoked');
        showBanner('License is no longer active.', 'err');
      }
    } catch (err) {
      showBanner(err?.message || 'Validation failed.', 'err');
    }
  });

  $('btn-deactivate').addEventListener('click', async () => {
    if (!licenseClient) {
      updateProUi(false, 'Status: Free tier active');
      return;
    }
    try {
      await licenseClient.deactivate();
      $('license-input').value = '';
      updateProUi(false, 'Status: Deactivated — Free tier active');
      showBanner('License deactivated from this browser.', 'ok');
    } catch (err) {
      showBanner(err?.message || 'Deactivation failed.', 'err');
    }
  });
}

document.addEventListener('DOMContentLoaded', () => {
  $('version-label').textContent = `v${CONFIG.version}`;
  $('price-label').textContent = CONFIG.priceLabel;
  wireEvents();
  hydrateLicense();
  loadActiveTab();
});
