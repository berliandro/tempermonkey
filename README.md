# Tempermonkey scripts — by berliandro

Personal userscripts for Edge/Chrome + Tampermonkey. Two suites, one install each, auto-updates from this repo.

| Suite | Install | What it does |
|---|---|---|
| **Reddit Suite** v2.1.0 | [reddit-suite.user.js](https://raw.githubusercontent.com/berliandro/tempermonkey/main/reddit/reddit-suite/reddit-suite.user.js) | Glide autoplay-with-sound + Auto HD quality/GIFs + Following Only feed filter, one docked control |
| **YouTube Suite** v1.0.0 | [youtube-suite.user.js](https://raw.githubusercontent.com/berliandro/tempermonkey/main/youtube/youtube-suite/youtube-suite.user.js) | Play forever (no pause prompt) + Stay Active + Super Fast Chat performance on live chat |

## Install

1. Install [Tampermonkey](https://www.tampermonkey.net/) (Chrome, Brave, Edge, Firefox).
2. Allow user scripts in the extension details (Chrome/Edge: **Allow User Scripts**, otherwise enable **Developer mode**).
3. Open the install link above, then **Install** in Tampermonkey. Updates install themselves via `@updateURL`.

> Upgrading Reddit Suite from the old root URL? Reinstall once from the link above — the update path moved (same version 2.1.0). Disable the old standalone Glide/Auto HD/Following Only scripts if you still have them.

## Layout

- `reddit/reddit-suite/` — stable latest `reddit-suite.user.js` (auto-update target) + `v2.1.0/` release snapshot.
- `docs/` — Reddit fullscreen viewer, served by GitHub Pages (Pages only allows `/` or `/docs` as publish source, so `docs/` stays at the root; the public viewer URL is unchanged).
- `youtube/youtube-suite/` — stable latest `youtube-suite.user.js` (auto-update target), `v1.0.0/` release snapshot.
- Version folders (`v<version>/`) are frozen release snapshots. The files next to them always serve the latest version for `@updateURL`.

## Reddit Suite

- **Glide** — the clip in view plays with sound (Reddit video and embedded clips); draggable Fullscreen button opens the hosted player (`docs/`).
- **Auto HD** — highest available quality + original full-size GIFs.
- **Following Only** — home feed limited to communities you follow; its chip shares the Fullscreen dock.
- Viewer: https://berliandro.github.io/tempermonkey/

## YouTube Suite

- **Never pause** — the 'Video paused. Continue watching?' prompt is prevented (YouTube Music included), with an auto-confirm safety net.
- **Stay Active** — faked visibility + activity pulse for background play.
- **Super Fast Chat** — live-chat performance pack (ticker, stamping, participant list, memory fixes) on `/live_chat` pages.
- Each module is toggleable: `localStorage.setItem('ytsuite.<feature>','0')` then reload (`preventAutoPause`, `dialogAutoConfirm`, `stayActive`, `superFastChat`).

## Credits

- Reddit Suite merges Glide for Reddit by Bensindunk123 (MIT; player based on Reddirama by Zaaphod42, MIT) with Reddit Auto HD and Following Only by berliandro.
- YouTube Suite merges scripts by q1k, AngusWR, and CY Fung (Super Fast Chat + Disable AutoPause + support libs, MIT). Full notices are in each script header.
- See [LICENSE](LICENSE).
