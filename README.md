# Crumb Circuit

A 3D racing game with toy vehicles, plus its homepage. The files are static, and publishing only adds a list of files to keep offline.

## Put it on GitHub Pages

1. Copy the contents of this folder to the root of a repository and push it.
2. In the repository, open Settings, then Pages. Under "Build and deployment", set the source to "GitHub Actions". Each push to `main` is then tested and published by `.github/workflows/publish.yml`.
3. For your own domain, enter it on the same page and add the DNS record GitHub asks for.
4. Link previews and search engines need full addresses. If yours isn't `crumbcircuit.fiftypifs.dev`, change it in `index.html`, `play/index.html`, `robots.txt` and `sitemap.xml`. `404.html` expects the site to be at the root of its domain.

To try it on your own computer, run `python3 -m http.server` in this folder and open http://localhost:8000. Opening `index.html` straight from disk won't work, because browsers block the game's modules there.

## Installing and offline play

The site can be installed as an app from the homepage or the game's main menu. After the first visit, the game also works without a connection. World rankings still need one.

Publishing takes care of the offline copy: `tools/make-sw.mjs` lists the files in the current version, and the workflow runs it for you. The list in the repository's `sw.js` stays empty.

Players get an update the next time they open the game, or straight away from the "Update ready" button on the main menu. A race is never interrupted.

Offline copies are switched off on localhost, so they don't hide your edits. To try them there, run `node tools/make-sw.mjs`, add `?offline` to the address (for example http://localhost:8000/play/?offline), then undo the change to `sw.js` afterwards.

On iPhones and iPads, the installed game keeps its own best times and medals, separate from the browser's.

## Files

- `index.html` is the homepage, and `rooms.js` holds the room data for its track demo (run `node tools/make-rooms.mjs` after changing a room)
- `play/` is the game
  - `sim.js` runs the physics, rules and computer drivers
  - `plans.js` holds each room's layout and furniture, and `track.js` routes tracks across it
  - `decor.js` draws the furniture, walls and doorways around the track
  - `worlds.js` holds the room surfaces, props and vehicles, `cups.js` the Grand Prix tracks, `rules.js` the scoring for each mode
  - `config.js` holds your leaderboard address, and `world.js` talks to it
  - `quality.js` lowers the resolution on slow devices
  - `view.js` draws it: `ground.js`, `course.js`, `clutter.js`, `cars.js`, `effects.js` and `tricks.js` each draw one part, sharing `scratch.js`
  - `audio.js` makes the sound
  - `main.js` starts the game, and `loop.js` moves the race on and draws each frame
  - `game.js` holds what the other files share: settings, drivers, the race being run and small helpers
  - `menus.js` has the main menu, race setup and results, built from the pieces in `ui.js` and `map.js`
  - `race.js` starts and ends a race, and `hud.js` draws the scores and messages over it
  - `champ.js`, `gp.js` and `shared.js` run the championship, the Grand Prix and shared-screen rounds, and `players.js` handles who has joined
  - `controls.js` reads the keyboard, mouse, touch and controllers, and pauses the game
  - `vendor/` is Three.js 0.180.0 (MIT licence, included)
- `sw.js` keeps the offline copy, `pwa.js` handles installing and updates, and `manifest.webmanifest` describes the installed app
- `404.html` is the page for wrong addresses
- `tools/art/og.html` is the source of the share image, `img/og.jpg`
- `img/` has the icons, screenshots, gameplay film and box art, including a 5200 by 3000 full wrap for printing
- `fonts/` has Titan One and Figtree (SIL Open Font License)

## Tests

`node --test tests/*.test.mjs` checks the driving rules, scoring for each mode, track generation in every room, the resolution picker, the app manifest and the offline file list. It also fails if `rooms.js` or the leaderboard's copy of `cups.js` is out of date, or if a Grand Prix track changes without its rankings starting afresh. The leaderboard has its own tests: run `npm ci` and `npm test` in `leaderboard/`. Both sets run on every pull request and before publishing.

## Links into the game

- `play/#race-sink-TOAST-1` opens a race: room, code, then length (0 short, 1 long, 2 longest)
- `play/#gp` opens the Grand Prix list, and `play/#gp-bath` opens one of them
- `play/#players` opens the join screen

## World rankings

These are off until you set up the leaderboard Worker (a separate folder with its own README) and put its address in `play/config.js`. Until then, best times, medals and rankings live only in each player's browser and nothing is sent anywhere. Once it's on, a player's result is only sent if they press "Add my score".
