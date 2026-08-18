# open-yt

A self-hosted YouTube frontend for [yt-dlp](https://github.com/yt-dlp/yt-dlp). Subscribe to
channels and playlists, and open-yt downloads them in the background and serves them through a UI
that behaves like YouTube — recommendations, search, channel pages, playlists, watch history — with
everything stored on your own disk.

No YouTube Data API key is needed. All metadata, search and media come from yt-dlp.

## What it does

- **Add YouTubers through the UI.** Paste a channel URL, an `@handle`, or a playlist link. Per
  source you choose the **quality**, how many **days videos are kept** before deletion, and how far
  **back** to download.
- **Watches like YouTube.** A weighted home feed, `Continue watching` / `Recently added` /
  `Because you watch …` shelves, a custom player with keyboard shortcuts, chapters, subtitles and
  SponsorBlock segments drawn on the timeline.
- **Search your library or YouTube.** The search bar queries the local library first (SQLite FTS5);
  a second tab runs a live yt-dlp search over YouTube's channels, playlists and videos so you can
  subscribe to something new without leaving the page.
- **Multiple users.** One shared library on disk; each user gets their own watch history,
  recommendations, likes and playlists. Admins manage sources, retention and accounts.
- **Retention that respects what you saved.** When a video passes its retention window the media
  file is deleted but the entry stays, greyed out with a re-download button. Anything liked, saved
  to a playlist, or partly watched is never reclaimed.

## Quick start

```bash
git clone https://github.com/amdlift/open-yt.git
cd open-yt
docker compose up -d
```

Open <http://localhost:3000> and create the first account — it becomes the administrator. Then go to
**Admin → Sources → Add source** and paste a channel URL.

Or run the published image directly:

```bash
docker run -d --name open-yt \
  -p 3000:3000 \
  -v ./data:/data \
  ghcr.io/amdlift/open-yt:latest
```

### Install it on your phone

open-yt is a PWA, so it installs to the home screen and runs without browser chrome — bottom
navigation, a collapsing search bar and touch-sized player controls. Android offers "Install app"
from the Chrome menu; on iOS use Share → Add to Home Screen.

Installation needs a **secure context**, so serve it over HTTPS (see below). Over plain http the
mobile layout still works, but the service worker cannot register and Android will not offer to
install it. The service worker caches only the app shell — the interface launches instantly and
shows a proper offline screen rather than a browser error — never pages, API responses or video, so
nothing account-specific is stored on the device.

### Behind a reverse proxy

Nothing to configure, as long as the proxy forwards `X-Forwarded-Proto` and `X-Forwarded-Host` —
nginx, Caddy and Traefik all do by default. open-yt reads those to work out how it is being reached,
so the same image serves `http://nas.local:3000` and `https://yt.example.com` unchanged.

## Configuration

Everything else is configured in the UI under **Admin → Settings**: default quality, retention and
backfill for new sources, how often sources are checked, concurrent downloads, a bandwidth cap,
subtitle languages, SponsorBlock categories, and whether sign-ups are open.

Environment variables, all optional:

| Variable          | Default                 | Purpose                                                    |
| ----------------- | ----------------------- | ---------------------------------------------------------- |
| `TZ`              | `UTC`                   | Timezone for schedules and dates                           |
| `PORT`            | `3000`                  | Listen port inside the container                           |
| `PUID` / `PGID`   | `1000`                  | User the server runs as, and who owns `/data`              |
| `ORIGIN`          | _auto-detected_         | Pin the public URL instead of deriving it from the request |
| `PROTOCOL_HEADER` | `x-forwarded-proto`     | Header carrying the original scheme                        |
| `HOST_HEADER`     | `x-forwarded-host`      | Header carrying the original host                          |
| `OPENYT_DATA_DIR` | `/data`                 | Database and media location                                |
| `YTDLP_BIN`       | `/usr/local/bin/yt-dlp` | Path to the yt-dlp binary                                  |

On first start the container takes ownership of `/data` so a freshly created bind mount is
writable, then drops to `PUID:PGID`. Set those if the media should belong to a specific host user
(common on a NAS); an existing directory that is already owned by `PUID` is left alone.

Volume layout:

```
/data/open-yt.db                                    SQLite database (WAL)
/data/media/<channel>/<video-id>/media.mp4          downloaded media, thumbnail, subtitles
/data/media/_sources/<channel>/avatar.jpg           cached channel art
/data/cookies.txt                                   optional, see below
```

### Age-restricted videos and bot checks

If yt-dlp starts failing on some videos, export a `cookies.txt` from a logged-in browser session,
place it at `data/cookies.txt`, and enable **Use cookies.txt** in settings.

### HTTP 403, or downloads that look low quality

The image ships the **nightly** yt-dlp build on purpose. YouTube's adaptive 720p/1080p formats
return HTTP 403 on stable builds up to 2026.07.04, which leaves only a muxed 360p stream — so a
video configured as 1080p silently arrives at 360p.

Settings exposes a **yt-dlp player clients** field, empty by default, which restricts which YouTube
clients yt-dlp may use. Leave it empty: restricting it costs resolution (the `android` client only
ever offers 360p). It exists as an escape hatch for the next time YouTube breaks something, and
should be cleared again afterwards.

The resolution shown on a video is measured from the downloaded file with `ffprobe`, not the quality
that was requested, so it tells you what you actually have. **Admin → Sources → Re-download low
quality** finds anything below its source's setting and queues it again.

## How it works

A single container runs the SvelteKit server, the download worker and the scheduler.

- **`src/lib/server/ytdlp.ts`** — every yt-dlp invocation. Resolves sources, pages channel
  listings, searches YouTube, and downloads with a format selector that prefers h264+aac so the
  result plays in any browser without transcoding.
- **`src/lib/server/queue.ts`** — a SQLite-backed job queue with a worker pool. Jobs are claimed
  transactionally, retried with exponential backoff, and anything left running by a restart is
  re-queued on boot.
- **`src/lib/server/scheduler.ts`** — re-syncs sources on an interval and runs the retention sweep
  daily.
- **`src/lib/server/retention.ts`** — decides what to delete; see `evaluateRetention` for the exact
  rules and exemptions.
- **`src/lib/server/recommend.ts`** — the home feed ranking (channel affinity, recency, unwatched,
  and a daily-seeded jitter so the order is stable within a day).

Playback is a plain `<video>` element served with HTTP range requests — no transcoding, so CPU use
stays near zero while watching.

Images are never loaded from Google at render time: channel art is cached into the volume, and
thumbnails for things not yet downloaded are proxied through `/api/image` with a host allowlist.

## Development

```bash
npm install
npm run dev          # http://localhost:5173
```

yt-dlp and ffmpeg must be on `PATH` for downloads to work locally. To build and run the container
from this checkout instead of pulling the published image:

```bash
docker compose -f compose.dev.yaml up --build
```

That file keeps the build context and `PORT` / `TZ` / `YTDLP_VERSION` overrides, and tags the result
`open-yt:dev` so it never shadows `ghcr.io/amdlift/open-yt`.

```bash
npm test             # unit tests
npm run check        # svelte-check + tsc
npm run lint         # prettier
npm run db:generate  # regenerate migrations after editing the schema
```

Migrations in `drizzle/` are applied automatically at boot.

## Releases

Pushing to `main` publishes `ghcr.io/amdlift/open-yt:latest` and a `sha-<short>` tag. Pushing a
`v*` tag publishes the matching semver tags. Images are built for `linux/amd64` and `linux/arm64`.

## Legal

open-yt is a frontend for yt-dlp and downloads content you point it at. Downloading from YouTube
may conflict with their Terms of Service, and redistributing other people's content generally
infringes copyright. Use it for content you have the right to keep a copy of.
