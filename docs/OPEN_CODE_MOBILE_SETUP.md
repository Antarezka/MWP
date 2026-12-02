# OpenCode Mobile Toolchain and MWP Workspace

This guide is for the OpenCode server used by the Beppe/OpenCode Mobile client. The phone app is a client; MCP servers and plugins are loaded by the OpenCode server.

## Canonical workspace

- Canonical remote: https://github.com/Antarezka/MWP
- Active implementation branch: `audio/web-audio-migration`
- Canonical local checkout name: `MWP`
- Previous, stale local copy: `mwp-local` (archive/reference only; do not implement here)

Run `scripts/sync-mwp-workspace-termux.sh` from Termux to preserve the old `~/MWP` directory as `~/mwp-local` and clone the current remote branch into a fresh `~/MWP`. The script never deletes either directory and aborts instead of overwriting an existing `mwp-local`.

Do not merge this work into `rpg` while the Web Audio migration is still being validated. Do not modify the separate source/reference repository.

## PixelLab MCP (project-level)

Use the Beppe mobile app's project MCP connections for the new `MWP` checkout:

- Server name: `pixellab`
- Type: remote HTTP
- URL: `https://api.pixellab.ai/mcp`
- Header: `Authorization: Bearer <PIXELLAB_ACCOUNT_TOKEN>`

Get the token from the PixelLab account page and enter it directly into the MCP connection UI. Never paste it into an AI chat, commit it to Git, or put it in a checked-in JSON file. PixelLab MCP requires an active subscription.

The intended asset workflow in this project is non-combat pixel art: character concepts, consistent 8-direction character views, idle/walk/run loops, non-combat character states, environmental effects, ambient magical particles, UI assets, tiles and backgrounds. Keep reference style, silhouette, palette, scale and transparent canvas consistent. Export sprite sheets or individual frames and review every direction before integration.

The documented 8-direction order is South, South-West, West, North-West, North, North-East, East, South-East. Confirm that the game runtime's directional index order matches before importing a sheet.

For phone-first use, prefer PixelLab's mobile Character Creator and Simple Web Creator. Its in-browser Pixelorama editor is documented as desktop-browser only.

## Graphify

Graphify supports an OpenCode project install. It requires Python 3.11.5–3.14 and recommends `uv`. On Termux, first check whether the installed Python and native dependencies work on Android ARM64; this exact Termux combination has not been device-tested by this repository.

Once Python and uv are available:

```sh
uv tool install graphifyy
cd ~/MWP
graphify install --project --platform opencode
graphify . --no-viz
```

After pulling newer source changes, refresh the graph with:

```sh
graphify update .
```

Keep `graphify-out/` as generated local analysis data unless there is a specific reason to version it. Graphify is for codebase navigation and impact tracing, not a replacement for tests or review.

## Lazy Se

The assumed "Lazy" component is `opencode-lazy-se` (Lazy Skill Engine). Its current documentation requires OpenCode server v2.3.0+ and Node.js 20+. The previously reported Termux server version was v2.0.31, so do not add or load this plugin until the server has been upgraded and `opencode --version` confirms v2.3.0 or later.

After the server upgrade:

```sh
opencode plugin add opencode-lazy-se
```

Use it for on-demand discovery/loading of project skills, so long instructions are not injected into every session. Keep plugin configuration in the OpenCode server config; do not add the plugin to this repository until the server version is compatible.

## Working rules

1. Work only in the fresh `~/MWP` checkout on `audio/web-audio-migration`.
2. Treat `~/mwp-local` as the preserved stale copy. Do not copy its contents over the new checkout.
3. Before editing, check `git status -sb` and `git rev-parse --short HEAD`.
4. Use Graphify for broad architecture/impact questions only after its graph exists; use focused reads for small questions.
5. Use PixelLab for the non-combat asset categories above, then review dimensions, direction order, transparency, palette and sprite-sheet layout before integrating.
6. Never commit access tokens, API keys, local environment files or generated private credentials.
