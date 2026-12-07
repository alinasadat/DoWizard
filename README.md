# Do Wizard

A gentle, game-like helper for ADHD brains. It has three charms:

| Charm | Page | Status |
|---|---|---|
| **TaskSpell**: AI splits big tasks into small steps | `taskspell.html` | Done (Part 1) |
| **Screen Seal**: a pause screen before distracting apps | `seal.html` | Done (Part 2) |
| **The Calendar Cat**: reminders for daily tasks | `cat.html` | Done (Part 3) |

It's plain HTML, CSS and JavaScript. There's no build step.

## Files

| File | What it is |
|---|---|
| `index.html` | Homepage with the three cards |
| `taskspell.html` | TaskSpell (from the earlier version, restyled to match the mood board) |
| `seal.html` | Screen Seal: setup page, plus the pause screen when opened with `?app=` |
| `cat.html` | The Calendar Cat: reminders, today's checklist, notification setup |
| `sw.js` | Service worker: shows reminders even when the app is closed |
| `config.js` | **The one setting you edit:** your Worker's address |
| `cat-icon.png`, `cat-badge.png` | The Calendar Cat's picture on reminder notifications |
| `logo.svg` | The wizard's-hat logo (homepage title and Screen Seal splash) |
| `manifest.webmanifest`, `icon.svg`, `icon.png` | Let people add Do Wizard to their home screen so it opens like an app (needed for notifications in Part 3) |
| `worker/` | Cloudflare Worker: TaskSpell's AI proxy and the reminder sender |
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

## Set up the Worker (AI and reminders)

GitHub Pages only serves files, so two things need a small free server, a Cloudflare Worker:
- **TaskSpell's AI:** without the Worker, each person pastes their own API key with the gear button instead.
- **The Calendar Cat's notifications:** these need the Worker, because something has to send each reminder at the right time.

You need a free [Cloudflare account](https://dash.cloudflare.com/sign-up) and [Node.js](https://nodejs.org). In a terminal:

```bash
cd worker
npx wrangler login

# 1. Storage for reminders: copy the id it prints into wrangler.toml (PASTE-YOUR-KV-ID-HERE)
npx wrangler kv namespace create DW

# 2. Push notification keys: it prints three commands; run each and paste the value shown
node make-vapid-keys.mjs

# 3. Your Anthropic key for TaskSpell (from console.anthropic.com)
npx wrangler secret put ANTHROPIC_API_KEY
```

Then:

4. In `worker/worker.js`, set `ALLOWED_ORIGINS` to your site, for example `https://YOUR-USERNAME.github.io` (no path).
5. Deploy with `npx wrangler deploy`. It prints an address like `https://dowizard-proxy.YOUR-NAME.workers.dev`.
6. Paste that address into `config.js` and push to GitHub.

Set a monthly spend limit in the Anthropic Console too. The Worker caps each AI request, but the limit is your safety net.

### Free-tier limits

Cloudflare's free plan comfortably covers you and some friends. Each reminder sent uses one storage write, and the free plan allows about 1,000 writes a day.

## How the Calendar Cat works

1. **Open the app from your home screen.** On iPhone, open your GitHub Pages address in Safari, then tap **Share → Add to Home Screen**. Always open Do Wizard from that icon, because iPhone only allows notifications for home-screen web apps (iOS 16.4 or later). On Android, Chrome works directly, and you can also install it.
2. Open **The Calendar Cat** and tap **Turn on reminders**, then **Send a test**.
3. Add reminders. For each one, pick the days and when it fires:
   - **Once** at a set time.
   - **Repeat** every 15 minutes to 4 hours, between two times.
   - **Random**: 1–10 surprise times between two times. A new set of times is picked each day.
4. Each notification asks *Have you completed "Homework" yet?* Tap it to open the Cat. Ticking a task under **Have you completed these yet?** stops its reminders for the rest of the day.

Behind the scenes:
- The page sends your reminders and time zone to the Worker.
- Every minute, the Worker checks what's due and sends an empty "wake up" push.
- The service worker (`sw.js`) asks the Worker for the reminder's text and shows it.

Reminders arrive within about a minute of their time. Your reminders are stored on your Worker, not anyone else's.

## How Screen Seal works

A website can't block other apps, so Screen Seal uses the phone's own automations to open its pause screen whenever a distracting app opens:

1. Open **Screen Seal**, add your apps and choose how many opens each gets a day.
2. Tap **Copy link** for an app. The link carries all of that app's settings, for example
   `seal.html?app=TikTok&max=6&open=tiktok%3A%2F%2F&os=ios`.
3. Follow the on-screen guide to paste the link into an automation:
   - **iPhone:** the Shortcuts app (two shortcuts plus one automation per app).
   - **Android:** Tasker or MacroDroid.
4. When the app opens, the pause screen appears:
   - **The screen:** "Is this important?", how many opens are left, and a breathing pause you choose (5 seconds by default) before **Open anyway** unlocks.
   - **At 0 opens left:** it shows **Blocked** until tomorrow.

Things to know:

- **It's a speed bump, not a lock.** Someone determined can still swipe back to the app. A true lock needs a native app and Apple's Screen Time permission.
- **Changed a limit?** Copy the link again and update that app's automation, because the limit lives in the link.
- **Where the count is stored:** opens are counted in the browser the automation opens (Safari on iPhone).
- **Breathing pause:** set it on the Screen Seal page (0–60 seconds). Like the daily limit, it's saved in each app's link, so copy the links again after changing it. Change the starter app list with `PRESETS` in `seal.html`. App links such as `tiktok://` can change when an app updates. If "Open anyway" stops working, check that app's link.

## Try it on your computer

```bash
python3 -m http.server 8000   # then open http://localhost:8000
```
