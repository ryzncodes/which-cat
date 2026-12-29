# Which Cat?

[Play in a browser](https://which-cat.small-bird-cb99.workers.dev) · [Check the builds](https://github.com/ryzncodes/which-cat/actions)

“Make checkout easier” might mean dropping a field or showing delivery costs sooner. Which Cat? is a browser game for the moment a client and a product team need to agree on what to change.

## Try it in two minutes

- **Alone** — Choose **Try solo practice** for five photo puzzles. To see both sides of a live round, choose **Create room**, then **Open player tab** and join under another nickname.
- **Together** — Share the room link or scan the QR code. Choose one round and start. One player describes a secret photo in five words or fewer. The others pick from four related cats. Compare the misses. Which word would have helped?
- **With a real brief** — Return to the lobby, select **Real Brief** and enter a short request. Everyone writes independently. Cats label the proposals during the private vote. Agree on one testable change and **Copy recap** before returning to the lobby. A vote starts a conversation. It does not establish what end users need.

Rooms hold 2–12 players. **Same Brain** asks everyone to predict a shared choice. **Silent Brief** limits the clue to three symbols. **Cat Telephone** needs at least three players and shows how a clue changes as it travels.

## Run locally

Use Node.js 24 and npm. No account or API key is required.

```sh
npm ci
npm run cats -- --restore
npm run dev
```

Open [127.0.0.1:4387](http://127.0.0.1:4387). The restore step uses the network and writes the 28 reviewed photos to the ignored `public/cats/` directory. Run it **before** the build so Vite copies those files into `dist/`. After the first successful restore, this Node.js version runs offline. It serves only the local machine. Restarting clears rooms. Rebuild after UI changes.

## Why the cats matter

[CATAAS](https://cataas.com/) tags make it possible to choose four plausible answers. Two black cats in boxes can fit the same clue. Tag overlap creates the ambiguity that players talk about afterward.

- `npm run cats -- box` lists candidates from `/api/cats?tags=box`. Inspect photos and write descriptions before adding entries to [the catalog](server/cats.json).
- `npm run cats:sync` checks reviewed tags against that endpoint and restores missing files. Review the catalog diff before committing. It never approves arbitrary uploads.
- The public Worker requests `/cat/{id}?width=…` for the selected catalog IDs. Player text stays out of requests to CATAAS. The browser retries a failed photo once, then shows its description. This keeps a round playable but can change the difficulty.
- The repository contains metadata only. The photographs come from CATAAS and belong to their respective creators.

## How a room works

[React](src/main.tsx) displays a player-specific view. [The game engine](server/game.ts) owns turns, validates choices and generates a separate view per seat. In a clue round the target stays with the writer until reveal. Photo order varies by player. In Real Brief, proposal labels stay consistent so the group can discuss them. [The shared protocol](src/common.ts) defines actions, views and mode rules.

| Runtime | Connection | Room lifetime |
| --- | --- | --- |
| [Local Node server](server/main.ts) | Socket.IO on loopback | In memory |
| [Cloudflare Worker](edge/index.ts) | Same-origin WebSocket | [One SQLite-backed Durable Object per room](edge/room.ts) |

The Worker issues a signed eight-hour guest cookie. Each seat has a separate resume token that rotates on rejoin. If the host stays offline for 15 seconds, another connected player can take over. Idle rooms expire after two hours with a connected player, or 20 minutes with nobody connected.

**Use nicknames and non-sensitive examples.** Anyone with the invite can enter an open lobby. Real Brief hides author labels during voting, but people may recognize phrasing. This demo has no organization sign-in, moderator service or long-term project archive.

## Checks

```sh
npm test
npm run build
npm run build:edge
# With npm start running in another terminal
npm run test:live
npm run test:reconnect
```

CI runs these checks without downloading photos, using real users or deploying anything. Protocol tests exercise the state changes independently of image delivery.

To check the browser flow, install Playwright for Python and Chrome. From the repository root, with the local Node app running, use `AXE=1 python3 tests/rooms.py`. Set `SCREEN_DIR` to an existing directory to save screenshots and the automated accessibility report. Keyboard, touch and assistive technology still need manual review.

## Run the Worker locally

```sh
npm run build:edge
# On first setup only. Keep this file private.
node -e "require('node:fs').writeFileSync('.dev.vars','SIGNING_KEY='+require('node:crypto').randomBytes(48).toString('hex'),{flag:'wx',mode:0o600})"
npx wrangler dev --local --port 8799
```

The edge build excludes local photos and needs access to CATAAS. In another shell use the following commands against your own instance.

```sh
export GAME_URL=http://127.0.0.1:8799
node tests/gate.ts
npm run test:edge
python3 tests/staging.py
python3 tests/network.py
```

The cross-browser test needs Chrome and Playwright WebKit. The optional QR test (`python3 tests/qr.py`) uses Swift on macOS. To host your own copy, choose a unique Worker name and rate-limit namespaces in [wrangler.jsonc](wrangler.jsonc). Provision a separate high-entropy `SIGNING_KEY` as a Worker secret. Never include a production key in the repository or client build.
