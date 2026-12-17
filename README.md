# Hevy Excavation

Your training history as a dig site. Scroll down through time, chip fossils out of the rock, and read the obituaries of every exercise you gave up on.

An independent companion for [Hevy](https://www.hevyapp.com). Not made, run or endorsed by Hevy.

## Run it

Needs Node 22.23.4 or newer.

```sh
npm install
npm run dev
```

Open the address it prints. The demo site works straight away.

### Dig your own history

Visitors press **Dig my site** and approve the connection at Hevy. To make that work on your copy:

1. Create an OAuth app at https://developers.hevy.com/apps (needs Hevy Pro).
   - Redirect URI: `http://localhost:4322/oauth/callback`, with the port `npm run dev` prints.
   - Scopes: `read-workout`, `read-exercise` and `read-profile` (for kg or lbs).
2. Copy `.env.example` to `.env` and fill in the client ID and secret.
3. Restart `npm run dev`.

A new app works for 10 Hevy accounts. Hevy reviews it before it opens to everyone.

There is no database. The access token lives for an hour in an encrypted, HTTP-only cookie, the refresh token is never kept, and the history goes straight to the visitor's browser. `.env` is ignored by git.

## How history becomes geology

| In the rock | In the training |
|---|---|
| Layer | A month, or a quarter for histories over four years. Thicker means more sets, or more fossils |
| Colour | The muscle group that got more attention than usual |
| Fossil | An exercise not done for over 90 days, or four times its usual gap if that is longer |
| Gem | A PR: best estimated 1RM, or best reps without weight. Up to three per layer |
| Pale cracked band | 21 or more days without a workout |
| Black ash | A mass extinction: four or more established exercises lost within four weeks |
| Rare find | A one-off extreme: heaviest set, most reps, longest workout, longest streak, biggest comeback and so on |
| Lazarus species | An exercise that came back after being gone long enough to count as dead |

Rare finds are not marked anywhere. The **Rare finds** button lists a clue for each, hidden ones glint now and then, and the rock around them sounds hollow. Finding them all wakes one more in the bedrock.

The rules live in `src/lib/geology` and have no dependency on the 3D scene in `src/scene`.

## Commands

| Command | Does |
|---|---|
| `npm run dev` | Local server |
| `npm test` | Tests for the geology rules and the Hevy client |
| `npm run check` | Type checks |
| `npm run build` | Production build for Cloudflare |
| `npm run deploy` | Builds and uploads to Cloudflare |

A deployed copy needs its own redirect URI in the OAuth app (`https://<address>/oauth/callback`), and the client ID and secret as Worker secrets: `npx wrangler secret bulk .env --config deploy/wrangler.jsonc`.
