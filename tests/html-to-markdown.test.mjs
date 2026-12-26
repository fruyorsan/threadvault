import test from 'node:test';
import assert from 'node:assert/strict';
import {
  decodeHtmlEntities,
  htmlToMarkdown,
  extractCodeBlocks,
} from '../extension/src/core/html-to-markdown.js';

test('decodes named and numeric HTML entities', () => {
  assert.equal(decodeHtmlEntities('A &amp; B &lt;C&gt; &quot;D&quot; &#39;E&#39; &#x21;'), 'A & B <C> "D" \'E\' !');
});

test('converts headings, bold, italic, links, and inline code', () => {
  const html = '<h2>Summary</h2><p>Use <strong>clean</strong> <em>export</em> with <code>npm test</code> via <a href="https://example.com">Docs</a>.</p>';
  const md = htmlToMarkdown(html);
  assert.match(md, /## Summary/);
  assert.match(md, /\*\*clean\*\*/);
  assert.match(md, /\*export\*/);
  assert.match(md, /`npm test`/);
  assert.match(md, /\[Docs\]\(https:\/\/example\.com\)/);
});

test('preserves fenced code blocks with language class and strips noisy tags', () => {
  const html = '<button>Copy</button><script>alert(1)</script><pre><code class="language-javascript">const x = &lt;1&gt;;\nconsole.log(x);</code></pre>';
  const md = htmlToMarkdown(html);
  assert.doesNotMatch(md, /alert\(1\)/);
  assert.doesNotMatch(md, /Copy/);
  assert.match(md, /```javascript\nconst x = <1>;\nconsole\.log\(x\);\n```/);

  const blocks = extractCodeBlocks(md);
  assert.equal(blocks.length, 1);
  assert.equal(blocks[0].language, 'javascript');
  assert.equal(blocks[0].code, 'const x = <1>;\nconsole.log(x);');
});

test('converts unordered/ordered lists and tables to GFM Markdown', () => {
  const html = '<ul><li>Alpha</li><li>Beta</li></ul><ol><li>One</li><li>Two</li></ol><table><tr><th>Key</th><th>Val</th></tr><tr><td>A</td><td>1</td></tr></table>';
  const md = htmlToMarkdown(html);
  assert.match(md, /- Alpha\n- Beta/);
  assert.match(md, /1\. One\n2\. Two/);
  assert.match(md, /\| Key \| Val \|\n\| --- \| --- \|\n\| A \| 1 \|/);
});
