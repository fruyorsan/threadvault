/**
 * ThreadVault — Active-Tab Page Extractor (Classic IIFE)
 * Injected on-demand via chrome.scripting.executeScript when the user clicks the extension icon.
 * Returns { platform, title, url, messages: [{ role, html, text }] }.
 */
(function () {
  'use strict';

  function cleanCloneHtml(el) {
    if (!el) return '';
    var clone = el.cloneNode(true);
    var noiseSelectors = [
      'script',
      'style',
      'noscript',
      'svg',
      'button',
      '[aria-label="Copy code"]',
      '[data-testid*="copy"]',
      '.sr-only',
    ];
    noiseSelectors.forEach(function (sel) {
      var nodes = clone.querySelectorAll(sel);
      for (var i = 0; i < nodes.length; i++) {
        nodes[i].remove();
      }
    });
    return clone.innerHTML || '';
  }

  function pushIfValid(list, role, el) {
    if (!el) return;
    var text = (el.innerText || el.textContent || '').trim();
    if (!text) return;
    list.push({
      role: role,
      html: cleanCloneHtml(el),
      text: text,
    });
  }

  function extractChatGPT() {
    var nodes = document.querySelectorAll('[data-message-author-role]');
    if (!nodes.length) return null;
    var messages = [];
    for (var i = 0; i < nodes.length; i++) {
      var node = nodes[i];
      var role = node.getAttribute('data-message-author-role') === 'user' ? 'user' : 'assistant';
      var content = node.querySelector('.markdown, .whitespace-pre-wrap') || node;
      pushIfValid(messages, role, content);
    }
    return messages.length ? { platform: 'ChatGPT', messages: messages } : null;
  }

  function extractClaude() {
    var selector = '[data-testid="user-message"], .font-claude-message, [data-is-streaming]';
    var nodes = document.querySelectorAll(selector);
    if (!nodes.length) return null;
    var messages = [];
    for (var i = 0; i < nodes.length; i++) {
      var node = nodes[i];
      var isUser = node.getAttribute('data-testid') === 'user-message';
      if (!isUser && node.hasAttribute('data-is-streaming')) {
        var innerClaude = node.querySelector('.font-claude-message');
        if (innerClaude) continue; // avoid duplicating container + child
      }
      pushIfValid(messages, isUser ? 'user' : 'assistant', node);
    }
    return messages.length ? { platform: 'Claude', messages: messages } : null;
  }

  function extractGemini() {
    var nodes = document.querySelectorAll('user-query, model-response');
    if (!nodes.length) {
      nodes = document.querySelectorAll('.query-text, .model-response-text');
    }
    if (!nodes.length) return null;
    var messages = [];
    for (var i = 0; i < nodes.length; i++) {
      var node = nodes[i];
      var tag = (node.tagName || '').toLowerCase();
      var isUser = tag === 'user-query' || node.classList.contains('query-text');
      var body = node.querySelector('.query-text, .model-response-text, message-content') || node;
      pushIfValid(messages, isUser ? 'user' : 'assistant', body);
    }
    return messages.length ? { platform: 'Gemini', messages: messages } : null;
  }

  function extractDeepSeek() {
    var nodes = document.querySelectorAll('.fbb737a4, .ds-markdown');
    if (!nodes.length) return null;
    var messages = [];
    for (var i = 0; i < nodes.length; i++) {
      var node = nodes[i];
      var isAssistant = node.classList.contains('ds-markdown');
      pushIfValid(messages, isAssistant ? 'assistant' : 'user', node);
    }
    return messages.length ? { platform: 'DeepSeek', messages: messages } : null;
  }

  function extractGrok() {
    var nodes = document.querySelectorAll('[data-testid="message-bubble"], .message-bubble');
    if (!nodes.length) return null;
    var messages = [];
    for (var i = 0; i < nodes.length; i++) {
      var node = nodes[i];
      var cls = (node.className || '').toString().toLowerCase();
      var isUser = cls.indexOf('user') !== -1 || i % 2 === 0;
      pushIfValid(messages, isUser ? 'user' : 'assistant', node);
    }
    return messages.length ? { platform: 'Grok', messages: messages } : null;
  }

  function extractPerplexity() {
    var answers = document.querySelectorAll('.prose');
    if (!answers.length) return null;
    var headings = document.querySelectorAll('h1, [data-testid="query-text"]');
    var messages = [];
    for (var i = 0; i < answers.length; i++) {
      if (headings[i]) {
        pushIfValid(messages, 'user', headings[i]);
      }
      pushIfValid(messages, 'assistant', answers[i]);
    }
    return messages.length ? { platform: 'Perplexity', messages: messages } : null;
  }

  function extractFallback() {
    var target = document.querySelector('article') || document.querySelector('main') || document.body;
    if (!target) return { platform: 'Web Page', messages: [] };
    var clone = target.cloneNode(true);
    ['script', 'style', 'noscript', 'nav', 'header', 'footer', 'aside', 'svg', 'button', 'iframe'].forEach(function (sel) {
      var nodes = clone.querySelectorAll(sel);
      for (var i = 0; i < nodes.length; i++) nodes[i].remove();
    });
    var text = (clone.innerText || clone.textContent || '').trim();
    if (!text) return { platform: 'Web Page', messages: [] };
    return {
      platform: 'Web Page',
      messages: [
        {
          role: 'document',
          html: clone.innerHTML || '',
          text: text,
        },
      ],
    };
  }

  var host = (window.location.hostname || '').toLowerCase();
  var result = null;

  if (host.indexOf('chatgpt.com') !== -1 || host.indexOf('openai.com') !== -1) {
    result = extractChatGPT();
  } else if (host.indexOf('claude.ai') !== -1) {
    result = extractClaude();
  } else if (host.indexOf('gemini.google.com') !== -1) {
    result = extractGemini();
  } else if (host.indexOf('deepseek.com') !== -1) {
    result = extractDeepSeek();
  } else if (host.indexOf('grok.com') !== -1) {
    result = extractGrok();
  } else if (host.indexOf('perplexity.ai') !== -1) {
    result = extractPerplexity();
  }

  if (!result) {
    result = extractFallback();
  }

  return {
    platform: result.platform,
    title: (document.title || 'Untitled Conversation').trim(),
    url: window.location.href || '',
    messages: result.messages,
  };
})();
