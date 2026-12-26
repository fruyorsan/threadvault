# ThreadVault — Chrome Web Store Yayınlama Rehberi

Bu dosya, Chrome Web Store Developer Console'a doğrudan kopyalayıp yapıştıracağın SEO uyumlu mağaza metinlerini ve izin gerekçelerini içerir.

---

## Hızlı Yayınlama Adımları (Türkçe)

1. `https://chrome.google.com/webstore/devconsole` adresine gir.
2. **New Item** diyerek `c:\Users\xwqfu\Desktop\yty\threadvault\dist\ThreadVault-v1.0.0-chrome.zip` dosyasını yükle.
3. Aşağıdaki İngilizce mağaza metinlerini, kategori ve izin gerekçelerini yapıştır.
4. `landing/privacy.html` dosyasını ücretsiz GitHub Pages veya Cloudflare Pages'e koyup linkini **Privacy Policy URL** alanına gir.
5. **Submit for Review** butonuna bas (ortalama onay süresi: 1–3 iş günü).

> **Yerel Test:** `chrome://extensions` → Developer mode aç → **Load unpacked** → `c:\Users\xwqfu\Desktop\yty\threadvault\extension` klasörünü seç.

---

## Store Listing (English — Copy/Paste)

- **Name:** `ThreadVault — AI Chat Exporter & Code Clipper`
- **Category:** `Productivity`
- **Language:** `English`
- **Short Description (127/132 chars):**
  `Export ChatGPT, Claude, Gemini, DeepSeek, Grok & Perplexity chats to clean Markdown, Obsidian YAML, Code Bundles, JSON & PDF.`

### Detailed Description

Save every valuable AI conversation cleanly, locally, and privately — directly from your browser toolbar.

ThreadVault works with **ChatGPT, Claude, Gemini, DeepSeek, Grok, and Perplexity** (plus a universal fallback for any web article). No tracking, no cloud servers, and no accounts required.

**Free Forever Core**
- One-click **Copy Markdown** with intact headings, lists, links, tables, and fenced code blocks
- **Download `.md`** files named automatically from the conversation title
- Instant conversation stats (turns, word count, and code blocks)

**Pro Lifetime ($9 one-time via Polar.sh — no subscription)**
- **Styled Light & Dark Print-Ready PDF** export with clean typography and code framing
- **Obsidian / Notion Markdown** with YAML frontmatter (`title`, `source`, `url`, `tags`) and callout blocks
- **Selective Turn Picker** — check only the messages you want to keep before exporting
- **Code Blocks Bundle (`.md`)** — extract every snippet from long debugging threads into one file
- **Structured JSON Archive** (`threadvault.v1` schema)
- Valid for up to **3 browser activations** with 7-day offline grace

**Privacy First**
Everything is parsed locally in your browser only when you click the extension icon. Conversation content is never sent to any external server.

---

## Permission Justifications (Single Purpose & Privacy Tab)

- **Single Purpose Description:**
  `Export the visible AI chat conversation or article on the active tab into clean Markdown, Obsidian notes, code bundles, JSON, or printable PDF locally in the browser.`
- **`activeTab`:**
  `Used solely when the user clicks the ThreadVault icon to read the current conversation tab for local export.`
- **`scripting`:**
  `Injects the lightweight local extractor (src/page-extractor.js) on demand when the user opens the popup, avoiding broad permanent host permissions.`
- **`storage`:**
  `Stores the user's optional Pro license key and offline validation timestamp locally via chrome.storage.local.`
- **`host_permissions` (`https://api.polar.sh/*`):**
  `Communicates directly with Polar.sh's public Customer Portal API only when the user activates, validates, or deactivates a Pro license key.`

## Data Usage Declarations
- Does ThreadVault collect or sell user data? **No.**
- Does ThreadVault transmit chat contents off-device? **No (100% local extraction).**
- Remote code used? **No (all scripts are bundled inside the extension package).**
