import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeThread,
  exportMarkdown,
  exportObsidianMarkdown,
  exportCodeBundle,
  exportJson,
  exportPrintableHtml,
} from '../extension/src/core/exporters.js';

const RAW = {
  platform: 'ChatGPT',
  title: 'Build <REST> API & Tests',
  url: 'https://chatgpt.com/c/demo-123',
  exportedAt: '2026-12-26T12:00:00.000Z',
  messages: [
    { role: 'user', html: '<p>Show me a fast HTTP server in Node.</p>' },
    {
      role: 'assistant',
      html: '<p>Sure! Here you go:</p><pre><code class="language-js">import http from "node:http";\nhttp.createServer().listen(3000);</code></pre>',
    },
    { role: 'user', html: '<p>Add Python example too.</p>' },
    {
      role: 'assistant',
      html: '<pre><code class="language-python">print("hello")</code></pre>',
    },
  ],
};

test('normalizeThread computes turns, words, and codeBlocks stats', () => {
  const t = normalizeThread(RAW);
  assert.equal(t.stats.turns, 4);
  assert.equal(t.stats.codeBlocks, 2);
  assert.ok(t.stats.words > 10);
});

test('exportMarkdown outputs clean markdown and respects selectedIndices', () => {
  const md = exportMarkdown(RAW, { selectedIndices: [0, 1] });
  assert.match(md, /# Build <REST> API & Tests/);
  assert.match(md, /## User/);
  assert.match(md, /## Assistant/);
  assert.doesNotMatch(md, /Python example/);
});

test('exportObsidianMarkdown produces YAML frontmatter and Obsidian callouts', () => {
  const md = exportObsidianMarkdown(RAW, { useCallouts: true, tags: ['dev'] });
  assert.match(md, /^---\n/);
  assert.match(md, /source: "ChatGPT"/);
  assert.match(md, /- chatgpt/);
  assert.match(md, /> \[!question\] User/);
  assert.match(md, /> \[!note\] Assistant/);
});

test('exportCodeBundle exports markdown and json formats', () => {
  const md = exportCodeBundle(RAW, { format: 'markdown' });
  assert.match(md, /Snippet 1 \(js/);
  assert.match(md, /Snippet 2 \(python/);

  const json = JSON.parse(exportCodeBundle(RAW, { format: 'json', selectedIndices: [3] }));
  assert.equal(json.totalBlocks, 1);
  assert.equal(json.blocks[0].language, 'python');
});

test('exportJson produces valid threadvault.v1 schema', () => {
  const parsed = JSON.parse(exportJson(RAW, { selectedIndices: [1] }));
  assert.equal(parsed.schema, 'threadvault.v1');
  assert.equal(parsed.stats.turns, 1);
  assert.equal(parsed.messages[0].role, 'assistant');
});

test('exportPrintableHtml escapes HTML title safely and supports light/dark themes', () => {
  const light = exportPrintableHtml(RAW, { theme: 'light' });
  const dark = exportPrintableHtml(RAW, { theme: 'dark' });
  assert.match(light, /Build &lt;REST&gt; API &amp; Tests/);
  assert.match(light, /@media print/);
  assert.match(light, /background: #ffffff/);
  assert.match(dark, /background: #0b0d11/);
  assert.doesNotMatch(light, /<script/i);
});
