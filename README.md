# Do Wizard

A gentle, game-like helper for ADHD brains. It has three charms:

| Charm | Page | Status |
|---|---|---|
| **TaskSpell**: AI splits big tasks into small steps | `taskspell.html` | Done (Part 1) |
| **Screen Seal**: a pause screen before distracting apps | `seal.html` | Part 2 |
| **The Calendar Cat**: reminders for daily tasks | `cat.html` | Part 3 |

It's plain HTML, CSS and JavaScript. There's no build step.

## Files

| File | What it is |
|---|---|
| `index.html` | Homepage with the three cards |
| `taskspell.html` | TaskSpell (from the earlier version, restyled to match the mood board) |
| `seal.html`, `cat.html` | Placeholders until Parts 2 and 3 |
| `manifest.webmanifest`, `icon.svg`, `icon.png` | Let people add Do Wizard to their home screen so it opens like an app (needed for notifications in Part 3) |
| `worker/` | Optional Cloudflare Worker that keeps your Anthropic API key secret (Part 3 adds reminders to it) |
| `.nojekyll` | Tells GitHub Pages to serve the files as they are |

## Fonts

The mood board uses **Instrument Serif** (titles), **Cinzel** (labels and buttons) and **Glacial Indifference** (body). The first two load from Google Fonts. Glacial Indifference isn't on Google Fonts, so the app uses **Questrial**, a free look-alike. To use the real font, download it, put the `.woff2` file in a `fonts/` folder, and add this to each page's `<style>`:

```css
@font-face{font-family:"Glacial Indifference";src:url(fonts/GlacialIndifference-Regular.woff2) format("woff2")}
body{font-family:"Glacial Indifference",Questrial,sans-serif}
```

## Publish on GitHub Pages

1. Create a **public** repository, for example `do-wizard`, and upload every file in this folder.
2. Go to **Settings → Pages**, choose **Deploy from a branch** with `main` and `/ (root)`, and save.
3. After a minute it's live at `https://YOUR-USERNAME.github.io/do-wizard/`.
4. On your phone, open that address and use **Share → Add to Home Screen** (iPhone) or **⋮ → Install app** (Android).

## Turn on TaskSpell's AI

Never put an API key inside the HTML, because anyone can read it there. Choose one option:

- **Each person uses their own key:** tap the gear in TaskSpell and paste a key from console.anthropic.com. It stays in that browser.
- **You pay, and nobody needs a key:** deploy `worker/`, then set `proxyUrl` in `const CONFIG=` inside `taskspell.html`:
  ```bash
  cd worker
  # edit ALLOWED_ORIGINS in worker.js to your GitHub Pages address first
  npx wrangler login
  npx wrangler secret put ANTHROPIC_API_KEY
  npx wrangler deploy
  ```
  Also set a monthly spend limit in the Anthropic Console.

## Try it on your computer

```bash
python3 -m http.server 8000   # then open http://localhost:8000
```
