# Reddit Suite

One userscript that combines three Reddit tools:

- **Glide** — the clip in view plays **with sound** while you scroll (Reddit video and RedGifs), and a draggable **Fullscreen** button opens a player for the subreddit, search, profile, Home, Saved, Upvoted, or your custom feeds.
- **Auto HD** — selects the highest available quality in Reddit's player and replaces native GIF posts with the original full-size GIF.
- **Following Only** — on the Home feed, hides posts from communities you do not follow. Its toggle and refresh control shares the same floating dock as Fullscreen.

## Install

1. Install [Tampermonkey](https://www.tampermonkey.net/) (Chrome, Brave, Edge, Firefox).
2. In your browser's extension settings, allow Tampermonkey to run user scripts (Chrome/Edge: **Allow User Scripts** in the extension details; otherwise enable **Developer mode**).
3. Click **[Install Reddit Suite](https://raw.githubusercontent.com/berliandro/tempermonkey/main/reddit-suite.user.js)**, then **Install** in Tampermonkey.

Updates install themselves from this repository through `@updateURL` / `@downloadURL`.

> If you still have **Glide for Reddit**, **Reddit Auto HD**, or **Reddit Following Only** installed, disable them. Running two copies would add duplicate panels and fight over video playback.

## Use

- **Feed:** open reddit.com and scroll. Click once anywhere on the page to let the browser allow sound. If clips stay muted, allow **Sound** and **Autoplay** for `www.reddit.com` and `www.redgifs.com` in the site settings.
- **Fullscreen:** click the orange **Fullscreen** button (bottom-right by default; drag its dots to move the whole dock). Then click **Start** in the viewer. It starts from the posts already on the page, so it works even when Reddit's JSON listings are blocked.
  - `Space` pause, `←` / `→` previous / next, mouse wheel next / previous, `+` / `-` speed, `m` sound, `c` controls, `Esc` leaves fullscreen.
  - The top-left menu switches source; logged in you also get Home, Saved, Upvoted, and custom feeds.
- **Following Only:** click the filter chip to turn it off or on; the refresh icon reloads your followed communities. The list is read from your own Reddit session, cached for 6 hours, and nothing is hidden until the list is known. On narrow screens the dock stacks the chip above the Fullscreen button.

## What changed from the originals

- The three scripts now share one header, one install, and one update path.
- Glide also runs on `new.reddit.com`.
- Fullscreen now sends the posts already rendered on the page first, then falls back to the network loader and Popular. This avoids the old "Nothing to show here" result when Reddit's `.json` or server HTML is blocked.
- Auto HD re-checks after a play or quality reload, so the highest rendition is restored instead of silently staying at the default.
- If the browser blocks unmuted autoplay, Glide plays the clip muted and retries sound on the next click instead of leaving it paused.
- The Following Only chip is docked with the Fullscreen button and stacks on narrow screens.
- The Following Only panel is built with DOM calls instead of `innerHTML`, which is safe on pages that enforce Trusted Types.
- The fullscreen viewer is served from this repository's GitHub Pages instead of the original author's site.

## Files

- `reddit-suite.user.js` — the userscript.
- `docs/` — the fullscreen viewer served by GitHub Pages.
- `LICENSE` — MIT.

## Credits

- **Glide for Reddit** by [Bensindunk123](https://github.com/Bensindunk123/glide-for-reddit), MIT. Its fullscreen player is based on [Reddirama](https://github.com/Zaaphod42/reddirama) by Zaaphod42, MIT.
- **Reddit Auto HD** and **Reddit Following Only** by berliandro.

The full MIT text and copyright notices are in [LICENSE](LICENSE).
