# Crumb Circuit world rankings

A Cloudflare Worker with a D1 database. The game on GitHub Pages calls it to rank finished Grands Prix.

## Set it up

You need a Cloudflare account and Node 22 or later. In this folder:

```sh
npm install
npx wrangler login
npm run db:create        # makes the database and adds its id to wrangler.jsonc
npm run db:migrate       # makes the table; answer yes when asked
npm run deploy           # prints the Worker's address
openssl rand -base64 32 | npx wrangler secret put SIGNING_KEY
```

When you update an existing Worker, run `npm run db:migrate` before `npm run deploy`. The new code needs the new table.

If `db:create` asks to add the database to your configuration, say yes and keep the binding name `DB`.

Then connect the site:

1. In the site, open `play/config.js` and put the Worker's address in `SCORES_URL`. Push the site.
2. In `wrangler.jsonc`, change `ALLOWED_ORIGINS` from `*` to your site, such as `https://your-name.github.io` (no path, no final slash). Run `npm run deploy` again.

To be able to remove names, also set `npx wrangler secret put ADMIN_KEY`. Then:

```sh
curl -X DELETE -H "Authorization: Bearer YOUR_ADMIN_KEY" https://YOUR_WORKER/v1/names/SomeName
```

## Cheating

Races run in the player's browser, so results can be faked. The Worker makes that harder:

- It takes the places and times for each race, and works out the score, medal and rank itself.
- Each Grand Prix starts with a signed receipt, and at least as much real time must pass as the races claim to have taken.
- Times more than 30% quicker than the best computer driver are refused.
- Each finished Grand Prix counts once, and writes are limited to 20 a minute from one address.

Someone could still wait and then send made-up results. Preventing that would mean replaying every race on the server.

## What it stores

A nickname, driver, score, points, race time, medal and date, plus a one-way hash of a random id kept in the player's browser. It also keeps the random number of each receipt that has been used, with a one-way hash that recognises a repeat from the same player. Those stay when scores are removed. No email or IP address is stored. The IP address is only used by Cloudflare's rate limiter. Players can remove all their scores from the Grand Prix screen, as long as they use the same browser.

Names are limited to 12 characters and go through an English swear-word filter. It misses some words, especially in other languages.

## The API

| Request                      | What it does                              |
| ---------------------------- | ----------------------------------------- |
| `GET /v1/cups`               | The leader of each Grand Prix             |
| `GET /v1/cups/bath?limit=10` | One Grand Prix's rankings, up to 100      |
| `POST /v1/runs`              | Starts a Grand Prix and returns a receipt |
| `POST /v1/scores`            | Ranks a finished one                      |
| `DELETE /v1/me`              | Removes a player's own scores             |
| `DELETE /v1/names/:name`     | Removes a name (admin key)                |

## Changing the tracks

`src/cups.js` must match `play/cups.js` in the site. If you change a Grand Prix, copy the file here and deploy. That Grand Prix's rankings then start afresh, because old scores were set on different tracks.

## Development

`npm test` runs the tests against a throwaway local database. For `npm run dev`, first copy `.dev.vars.example` to `.dev.vars` and run `npm run db:migrate:local`.
