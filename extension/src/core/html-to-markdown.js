/**
 * ThreadVault — Zero-dependency, DOM-free HTML to Markdown converter
 * Works identically in browser popups and Node.js unit tests.
 */

const NAMED_ENTITIES = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  ndash: '–',
  mdash: '—',
  hellip: '…',
  copy: '©',
  reg: '®',
  trade: '™',
};

export function decodeHtmlEntities(input) {
  if (!input || typeof input !== 'string') return '';
  return input
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => {
      const code = parseInt(hex, 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : _;
    })
    .replace(/&#(\d+);/g, (_, dec) => {
      const code = parseInt(dec, 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : _;
    })
    .replace(/&([a-zA-Z]+);/g, (match, name) => {
      const lower = name.toLowerCase();
      return Object.prototype.hasOwnProperty.call(NAMED_ENTITIES, lower)
        ? NAMED_ENTITIES[lower]
        : match;
    });
}

function stripTags(html) {
  return decodeHtmlEntities(String(html || '').replace(/<[^>]+>/g, ''));
}

function extractLanguageFromAttrs(attrs = '') {
  const match = attrs.match(/(?:language|lang)-([a-zA-Z0-9_+#.-]+)/i);
  return match ? match[1].toLowerCase() : '';
}

function convertTable(tableHtml) {
  const rows = [];
  const rowMatches = tableHtml.match(/<tr\b[^>]*>[\s\S]*?<\/tr>/gi) || [];
  for (const rowHtml of rowMatches) {
    const cells = [];
    const cellRegex = /<(th|td)\b[^>]*>([\s\S]*?)<\/\1>/gi;
    let cellMatch;
    while ((cellMatch = cellRegex.exec(rowHtml)) !== null) {
      const text = stripTags(cellMatch[2]).replace(/\s+/g, ' ').trim().replace(/\|/g, '\\|');
      cells.push(text);
    }
    if (cells.length > 0) rows.push(cells);
  }
  if (rows.length === 0) return '';

  const colCount = Math.max(...rows.map((r) => r.length));
  const padded = rows.map((r) => {
    const copy = r.slice();
    while (copy.length < colCount) copy.push('');
    return copy;
  });

  const header = `| ${padded[0].join(' | ')} |`;
  const sep = `| ${padded[0].map(() => '---').join(' | ')} |`;
  const body = padded.slice(1).map((r) => `| ${r.join(' | ')} |`);
  return `\n\n${[header, sep, ...body].join('\n')}\n\n`;
}

function convertList(listHtml, ordered) {
  const items = [];
  const liRegex = /<li\b[^>]*>([\s\S]*?)<\/li>/gi;
  let match;
  let index = 1;
  while ((match = liRegex.exec(listHtml)) !== null) {
    const inner = convertInlineAndBlocks(match[1]).trim().replace(/\n+/g, '\n  ');
    if (inner) {
      items.push(ordered ? `${index}. ${inner}` : `- ${inner}`);
      index += 1;
    }
  }
  return items.length ? `\n\n${items.join('\n')}\n\n` : '';
}

function convertInlineAndBlocks(raw) {
  let s = raw;

  // Headings
  s = s.replace(/<h([1-6])\b[^>]*>([\s\S]*?)<\/h\1>/gi, (_, level, content) => {
    const hashes = '#'.repeat(Number(level));
    const text = convertInlineAndBlocks(content).replace(/\s+/g, ' ').trim();
    return text ? `\n\n${hashes} ${text}\n\n` : '';
  });

  // Blockquotes
  s = s.replace(/<blockquote\b[^>]*>([\s\S]*?)<\/blockquote>/gi, (_, content) => {
    const inner = convertInlineAndBlocks(content).trim();
    if (!inner) return '';
    const quoted = inner
      .split('\n')
      .map((line) => `> ${line}`)
      .join('\n');
    return `\n\n${quoted}\n\n`;
  });

  // Horizontal rules & breaks
  s = s.replace(/<hr\b[^>]*\/?>/gi, '\n\n---\n\n');
  s = s.replace(/<br\b[^>]*\/?>/gi, '\n');

  // Inline formatting
  s = s.replace(/<(strong|b)\b[^>]*>([\s\S]*?)<\/\1>/gi, (_, _tag, content) => {
    const text = content.trim();
    return text ? `**${text}**` : '';
  });
  s = s.replace(/<(em|i)\b[^>]*>([\s\S]*?)<\/\1>/gi, (_, _tag, content) => {
    const text = content.trim();
    return text ? `*${text}*` : '';
  });
  s = s.replace(/<(del|s)\b[^>]*>([\s\S]*?)<\/\1>/gi, (_, _tag, content) => {
    const text = content.trim();
    return text ? `~~${text}~~` : '';
  });

  // Links
  s = s.replace(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi, (_, attrs, content) => {
    const hrefMatch = attrs.match(/href\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
    const href = hrefMatch ? decodeHtmlEntities(hrefMatch[1] || hrefMatch[2] || hrefMatch[3] || '') : '';
    const label = stripTags(content).replace(/\s+/g, ' ').trim();
    if (!href || href.startsWith('javascript:')) return label;
    return `[${label || href}](${href})`;
  });

  // Images
  s = s.replace(/<img\b([^>]*)\/?>/gi, (_, attrs) => {
    const altMatch = attrs.match(/alt\s*=\s*(?:"([^"]*)"|'([^']*)')/i);
    const srcMatch = attrs.match(/src\s*=\s*(?:"([^"]*)"|'([^']*)')/i);
    const src = srcMatch ? decodeHtmlEntities(srcMatch[1] || srcMatch[2] || '') : '';
    const alt = altMatch ? decodeHtmlEntities(altMatch[1] || altMatch[2] || '') : 'image';
    return src ? `![${alt}](${src})` : '';
  });

  // Paragraphs & divs
  s = s.replace(/<\/(p|div|section|article|header|footer)>/gi, '\n\n');
  s = s.replace(/<(p|div|section|article|header|footer)\b[^>]*>/gi, '');

  // Strip remaining tags
  s = s.replace(/<[^>]+>/g, '');

  return decodeHtmlEntities(s);
}

export function htmlToMarkdown(html) {
  if (!html || typeof html !== 'string') return '';

  let s = html;

  // Strip noisy non-content elements
  s = s.replace(/<(script|style|button|svg|nav|noscript|iframe)\b[^>]*>[\s\S]*?<\/\1>/gi, '');
  s = s.replace(/<!--[\s\S]*?-->/g, '');

  // Protect fenced code blocks (<pre><code>...</code></pre> or <pre>...</pre>)
  const placeholders = [];
  const stash = (value) => {
    const token = `\u0000TV_CODE_${placeholders.length}\u0000`;
    placeholders.push(value);
    return token;
  };

  s = s.replace(/<pre\b([^>]*)>\s*<code\b([^>]*)>([\s\S]*?)<\/code>\s*<\/pre>/gi, (_, preAttrs, codeAttrs, body) => {
    const lang = extractLanguageFromAttrs(codeAttrs) || extractLanguageFromAttrs(preAttrs);
    const code = decodeHtmlEntities(body.replace(/<br\b[^>]*\/?>/gi, '\n').replace(/<[^>]+>/g, '')).replace(/\n$/, '');
    const fence = code.includes('```') ? '````' : '```';
    return `\n\n${stash(`${fence}${lang}\n${code}\n${fence}`)}\n\n`;
  });

  s = s.replace(/<pre\b([^>]*)>([\s\S]*?)<\/pre>/gi, (_, preAttrs, body) => {
    const lang = extractLanguageFromAttrs(preAttrs);
    const code = decodeHtmlEntities(body.replace(/<br\b[^>]*\/?>/gi, '\n').replace(/<[^>]+>/g, '')).replace(/\n$/, '');
    const fence = code.includes('```') ? '````' : '```';
    return `\n\n${stash(`${fence}${lang}\n${code}\n${fence}`)}\n\n`;
  });

  // Protect inline <code>
  s = s.replace(/<code\b[^>]*>([\s\S]*?)<\/code>/gi, (_, body) => {
    const text = decodeHtmlEntities(body.replace(/<[^>]+>/g, ''));
    if (!text) return '';
    const tick = text.includes('`') ? '``' : '`';
    return stash(`${tick}${text}${tick}`);
  });

  // Tables
  s = s.replace(/<table\b[^>]*>[\s\S]*?<\/table>/gi, (tableHtml) => convertTable(tableHtml));

  // Lists (inner-to-outer handles simple nesting)
  s = s.replace(/<ol\b[^>]*>([\s\S]*?)<\/ol>/gi, (_, inner) => convertList(inner, true));
  s = s.replace(/<ul\b[^>]*>([\s\S]*?)<\/ul>/gi, (_, inner) => convertList(inner, false));

  // Inline + block conversion
  s = convertInlineAndBlocks(s);

  // Restore protected code blocks & inline code
  s = s.replace(/\u0000TV_CODE_(\d+)\u0000/g, (_, idx) => placeholders[Number(idx)] ?? '');

  // Clean up whitespace while keeping intentional line breaks
  return s
    .replace(/\r\n/g, '\n')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function extractCodeBlocks(markdown) {
  if (!markdown || typeof markdown !== 'string') return [];
  const blocks = [];
  const regex = /(```+|~~~+)([a-zA-Z0-9_+#.-]*)\n([\s\S]*?)\n\1/g;
  let match;
  let index = 1;
  while ((match = regex.exec(markdown)) !== null) {
    blocks.push({
      index,
      language: (match[2] || 'text').toLowerCase(),
      code: match[3],
    });
    index += 1;
  }
  return blocks;
}
