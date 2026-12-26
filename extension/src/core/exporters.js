/**
 * ThreadVault — Export Formatters (Markdown, Obsidian YAML, Code Bundle, JSON, Print HTML)
 * Pure ESM, zero DOM dependency.
 */

import { htmlToMarkdown, extractCodeBlocks } from './html-to-markdown.js';

function countWords(text) {
  if (!text || typeof text !== 'string') return 0;
  const trimmed = text.trim();
  return trimmed ? trimmed.split(/\s+/).length : 0;
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function escapeYaml(str) {
  const clean = String(str ?? '').replace(/\r?\n/g, ' ').replace(/"/g, '\\"');
  return `"${clean}"`;
}

function formatRoleLabel(role) {
  if (role === 'user') return 'User';
  if (role === 'assistant') return 'Assistant';
  if (role === 'document') return 'Document';
  return role ? role.charAt(0).toUpperCase() + role.slice(1) : 'Message';
}

function filterMessages(thread, selectedIndices) {
  const list = Array.isArray(thread?.messages) ? thread.messages : [];
  if (!Array.isArray(selectedIndices)) return list;
  const allowed = new Set(selectedIndices);
  return list.filter((_, idx) => allowed.has(idx));
}

export function slugifyFilename(title, fallback = 'threadvault-export') {
  const clean = String(title || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
  return clean || fallback;
}

export function normalizeThread(rawThread = {}) {
  const rawMessages = Array.isArray(rawThread.messages) ? rawThread.messages : [];
  const messages = rawMessages
    .map((msg, idx) => {
      const markdown = msg.markdown
        ? String(msg.markdown).trim()
        : msg.html
          ? htmlToMarkdown(msg.html)
          : String(msg.text || '').trim();
      const plainText = String(msg.text || markdown).trim();
      const codeBlocks = extractCodeBlocks(markdown);
      return {
        index: idx,
        role: msg.role || 'assistant',
        markdown,
        text: plainText,
        codeBlocks,
        wordCount: countWords(markdown),
      };
    })
    .filter((m) => m.markdown.length > 0);

  const stats = {
    turns: messages.length,
    words: messages.reduce((sum, m) => sum + m.wordCount, 0),
    codeBlocks: messages.reduce((sum, m) => sum + m.codeBlocks.length, 0),
  };

  return {
    platform: rawThread.platform || 'Web Page',
    title: (rawThread.title || 'Untitled Conversation').trim(),
    url: rawThread.url || '',
    exportedAt: rawThread.exportedAt || new Date().toISOString(),
    messages,
    stats,
  };
}

export function exportMarkdown(thread, { selectedIndices } = {}) {
  const normalized = thread.stats ? thread : normalizeThread(thread);
  const messages = filterMessages(normalized, selectedIndices);
  const dateStr = normalized.exportedAt.slice(0, 10);

  const lines = [
    `# ${normalized.title}`,
    '',
    `- **Source:** ${normalized.platform}`,
    ...(normalized.url ? [`- **URL:** ${normalized.url}`] : []),
    `- **Exported:** ${dateStr}`,
    `- **Turns:** ${messages.length}`,
    '',
    '---',
    '',
  ];

  for (const msg of messages) {
    lines.push(`## ${formatRoleLabel(msg.role)}`, '', msg.markdown, '', '---', '');
  }

  return lines.join('\n').trim() + '\n';
}

export function exportObsidianMarkdown(
  thread,
  { selectedIndices, useCallouts = true, tags = ['ai-chat'] } = {}
) {
  const normalized = thread.stats ? thread : normalizeThread(thread);
  const messages = filterMessages(normalized, selectedIndices);
  const wordTotal = messages.reduce((s, m) => s + m.wordCount, 0);
  const platformTag = normalized.platform.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  const uniqueTags = Array.from(new Set([...tags, platformTag].filter(Boolean)));

  const frontmatter = [
    '---',
    `title: ${escapeYaml(normalized.title)}`,
    `source: ${escapeYaml(normalized.platform)}`,
    `url: ${escapeYaml(normalized.url)}`,
    `exported_at: ${escapeYaml(normalized.exportedAt)}`,
    `turns: ${messages.length}`,
    `words: ${wordTotal}`,
    'tags:',
    ...uniqueTags.map((t) => `  - ${t}`),
    '---',
    '',
    `# ${normalized.title}`,
    '',
  ];

  const body = [];
  for (const msg of messages) {
    if (useCallouts) {
      const calloutType = msg.role === 'user' ? 'question' : 'note';
      const quoted = msg.markdown
        .split('\n')
        .map((line) => (line ? `> ${line}` : '>'))
        .join('\n');
      body.push(`> [!${calloutType}] ${formatRoleLabel(msg.role)}`, quoted, '');
    } else {
      body.push(`## ${formatRoleLabel(msg.role)}`, '', msg.markdown, '');
    }
  }

  return [...frontmatter, ...body].join('\n').trim() + '\n';
}

export function exportCodeBundle(
  thread,
  { selectedIndices, format = 'markdown' } = {}
) {
  const normalized = thread.stats ? thread : normalizeThread(thread);
  const messages = filterMessages(normalized, selectedIndices);
  const allBlocks = [];

  for (const msg of messages) {
    for (const block of msg.codeBlocks) {
      allBlocks.push({
        id: allBlocks.length + 1,
        turn: msg.index + 1,
        role: msg.role,
        language: block.language || 'text',
        code: block.code,
      });
    }
  }

  if (format === 'json') {
    return JSON.stringify(
      {
        title: normalized.title,
        platform: normalized.platform,
        url: normalized.url,
        exportedAt: normalized.exportedAt,
        totalBlocks: allBlocks.length,
        blocks: allBlocks,
      },
      null,
      2
    );
  }

  const lines = [
    `# Code Snippets — ${normalized.title}`,
    '',
    `- **Source:** ${normalized.platform}`,
    ...(normalized.url ? [`- **URL:** ${normalized.url}`] : []),
    `- **Snippets:** ${allBlocks.length}`,
    '',
  ];

  if (allBlocks.length === 0) {
    lines.push('_No fenced code blocks found in the selected turns._');
  } else {
    for (const item of allBlocks) {
      const fence = item.code.includes('```') ? '````' : '```';
      lines.push(
        `## Snippet ${item.id} (${item.language} · Turn #${item.turn})`,
        '',
        `${fence}${item.language}`,
        item.code,
        fence,
        ''
      );
    }
  }

  return lines.join('\n').trim() + '\n';
}

export function exportJson(thread, { selectedIndices } = {}) {
  const normalized = thread.stats ? thread : normalizeThread(thread);
  const messages = filterMessages(normalized, selectedIndices);

  return JSON.stringify(
    {
      schema: 'threadvault.v1',
      platform: normalized.platform,
      title: normalized.title,
      url: normalized.url,
      exportedAt: normalized.exportedAt,
      stats: {
        turns: messages.length,
        words: messages.reduce((s, m) => s + m.wordCount, 0),
        codeBlocks: messages.reduce((s, m) => s + m.codeBlocks.length, 0),
      },
      messages: messages.map((m) => ({
        index: m.index,
        role: m.role,
        markdown: m.markdown,
        wordCount: m.wordCount,
        codeBlocks: m.codeBlocks,
      })),
    },
    null,
    2
  );
}

function renderMarkdownToSafeHtml(md) {
  const fencedBlocks = [];
  let text = String(md || '').replace(/(```+|~~~+)([a-zA-Z0-9_+#.-]*)\n([\s\S]*?)\n\1/g, (_, _f, lang, code) => {
    const token = `\u0000HTML_CODE_${fencedBlocks.length}\u0000`;
    const langBadge = lang ? `<div class="code-lang">${escapeHtml(lang)}</div>` : '';
    fencedBlocks.push(`<div class="code-wrap">${langBadge}<pre><code>${escapeHtml(code)}</code></pre></div>`);
    return token;
  });

  text = escapeHtml(text);

  // Headings
  text = text.replace(/^### (.+)$/gm, '<h4>$1</h4>');
  text = text.replace(/^## (.+)$/gm, '<h3>$1</h3>');
  text = text.replace(/^# (.+)$/gm, '<h2>$1</h2>');

  // Inline code, bold, italic, links
  text = text.replace(/`([^`]+)`/g, '<code class="inline-code">$1</code>');
  text = text.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  text = text.replace(/\*([^*]+)\*/g, '<em>$1</em>');
  text = text.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');

  // Paragraphs
  const paragraphs = text
    .split(/\n{2,}/)
    .map((block) => {
      const trimmed = block.trim();
      if (!trimmed) return '';
      if (/^<(h[2-4]|div)/.test(trimmed) || /^\u0000HTML_CODE_\d+\u0000$/.test(trimmed)) {
        return trimmed;
      }
      return `<p>${trimmed.replace(/\n/g, '<br>')}</p>`;
    })
    .filter(Boolean)
    .join('\n');

  return paragraphs.replace(/\u0000HTML_CODE_(\d+)\u0000/g, (_, idx) => fencedBlocks[Number(idx)] ?? '');
}

export function exportPrintableHtml(thread, { selectedIndices, theme = 'light' } = {}) {
  const normalized = thread.stats ? thread : normalizeThread(thread);
  const messages = filterMessages(normalized, selectedIndices);
  const isDark = theme === 'dark';

  const palette = isDark
    ? {
        bg: '#0b0d11',
        card: '#131720',
        userCard: '#1b2230',
        border: '#262d3d',
        text: '#f3f4f6',
        muted: '#9ca3af',
        accent: '#f59e0b',
        codeBg: '#07090d',
      }
    : {
        bg: '#ffffff',
        card: '#f8fafc',
        userCard: '#fffbeb',
        border: '#e2e8f0',
        text: '#0f172a',
        muted: '#475569',
        accent: '#d97706',
        codeBg: '#0f172a',
      };

  const turnsHtml = messages
    .map((msg) => {
      const roleClass = msg.role === 'user' ? 'msg-user' : 'msg-assistant';
      return `<article class="msg ${roleClass}">
  <div class="msg-role">${escapeHtml(formatRoleLabel(msg.role))}</div>
  <div class="msg-body">${renderMarkdownToSafeHtml(msg.markdown)}</div>
</article>`;
    })
    .join('\n');

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(normalized.title)} — ThreadVault Export</title>
  <style>
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 28px 20px 60px;
      background: ${palette.bg};
      color: ${palette.text};
      font-family: Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      line-height: 1.62;
    }
    .print-bar {
      max-width: 820px;
      margin: 0 auto 20px;
      padding: 12px 16px;
      border-radius: 10px;
      background: ${palette.accent};
      color: #09090b;
      font-size: 13px;
      font-weight: 700;
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 12px;
    }
    .doc { max-width: 820px; margin: 0 auto; }
    h1 { margin: 0 0 8px; font-size: 26px; letter-spacing: -0.02em; }
    .meta {
      font-size: 12.5px;
      color: ${palette.muted};
      margin-bottom: 24px;
      padding-bottom: 14px;
      border-bottom: 1px solid ${palette.border};
    }
    .msg {
      padding: 16px 18px;
      border-radius: 12px;
      border: 1px solid ${palette.border};
      background: ${palette.card};
      margin-bottom: 14px;
      break-inside: avoid;
    }
    .msg-user { background: ${palette.userCard}; }
    .msg-role {
      font-size: 11px;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.08em;
      color: ${palette.accent};
      margin-bottom: 8px;
    }
    .msg-body p { margin: 0 0 10px; }
    .msg-body p:last-child { margin-bottom: 0; }
    .msg-body h2, .msg-body h3, .msg-body h4 { margin: 12px 0 6px; }
    .inline-code {
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 0.9em;
      padding: 1px 5px;
      border-radius: 4px;
      background: ${isDark ? 'rgba(255,255,255,0.08)' : 'rgba(15,23,42,0.08)'};
    }
    .code-wrap {
      margin: 12px 0;
      border-radius: 10px;
      overflow: hidden;
      background: ${palette.codeBg};
      color: #f8fafc;
    }
    .code-lang {
      padding: 5px 12px;
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 11px;
      color: #94a3b8;
      border-bottom: 1px solid rgba(255,255,255,0.1);
    }
    pre {
      margin: 0;
      padding: 12px;
      overflow-x: auto;
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 12.5px;
      line-height: 1.5;
    }
    @media print {
      .print-bar { display: none !important; }
      body { padding: 0; }
      .msg { break-inside: avoid; }
    }
  </style>
</head>
<body>
  <div class="print-bar">
    <span>ThreadVault Print-Ready PDF View</span>
    <span>Press Ctrl+P / ⌘P → Save as PDF</span>
  </div>
  <main class="doc">
    <h1>${escapeHtml(normalized.title)}</h1>
    <div class="meta">
      Source: ${escapeHtml(normalized.platform)} · Turns: ${messages.length} · Exported: ${escapeHtml(normalized.exportedAt.slice(0, 10))}
      ${normalized.url ? `<br>URL: ${escapeHtml(normalized.url)}` : ''}
    </div>
    ${turnsHtml}
  </main>
</body>
</html>`;
}
