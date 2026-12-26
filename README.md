# ThreadVault — AI Chat Exporter & Code Clipper

Export **ChatGPT, Claude, Gemini, DeepSeek, Grok & Perplexity** conversations (or any web article) into clean **Markdown, Obsidian YAML notes, Code Bundles, structured JSON, and print-ready Light/Dark PDF**.

100% local processing in your browser — zero telemetry, zero cloud servers, no account required.

- **Website & Privacy Policy:** https://fruyorsan.github.io/threadvault/ · [Privacy Policy](https://fruyorsan.github.io/threadvault/privacy.html)
- **Download Latest Release:** [GitHub Releases (`v1.0.0`)](https://github.com/fruyorsan/threadvault/releases/latest)
- **Pro Lifetime License ($9 one-time):** [Get via Polar.sh](https://buy.polar.sh/polar_cl_cv8vjMg8fogPXC9svEz5lovLdqzgODl6XDRfQ3HqBE3)

---

## Install (Free)

### Chrome, Edge, Brave, Arc, Opera
1. Download `ThreadVault-v1.0.0-chrome.zip` from [Releases](https://github.com/fruyorsan/threadvault/releases/latest) and unzip it.
2. Open `chrome://extensions` (or `edge://extensions` / `brave://extensions`).
3. Enable **Developer mode** and click **Load unpacked**.
4. Select the unzipped folder containing `manifest.json`.

### Firefox
1. Download `ThreadVault-v1.0.0-firefox.zip` from [Releases](https://github.com/fruyorsan/threadvault/releases/latest).
2. Open `about:debugging#/runtime/this-firefox`.
3. Click **Load Temporary Add-on…** and select `ThreadVault-v1.0.0-firefox.zip`.

*(Official free store submissions for Firefox Add-ons and Microsoft Edge Add-ons use these exact packages.)*

---

## Free vs Pro Lifetime ($9 one-time)

| Feature | Free ($0) | Pro Lifetime ($9) |
| :--- | :---: | :---: |
| ChatGPT, Claude, Gemini, DeepSeek, Grok, Perplexity + fallback | Yes | Yes |
| Unlimited Copy Markdown & Download `.md` | Yes | Yes |
| Conversation stats (turns, words, code blocks) | Yes | Yes |
| Styled Light & Dark Print-Ready PDF export | — | Yes |
| Obsidian / Notion YAML frontmatter + callouts | — | Yes |
| Selective Turn Picker before export | — | Yes |
| Code Blocks Bundle (`.md`) & JSON Archive | — | Yes |
| 3 browser activations via Polar.sh (+ 7-day offline grace) | — | Yes |

## Development

```bash
npm run icons   # Regenerate 16/32/48/128 PNG icons
npm run build   # Build Chrome/Edge ZIP, Firefox AMO ZIP, and sync docs/
npm test        # Run unit & integrity test suite
```
