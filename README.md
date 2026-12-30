# Crumb Circuit

A 3D racing game with toy vehicles, plus its homepage. The files are static, so there's no build step.

## Put it on GitHub Pages

1. Copy the contents of this folder to the root of a repository and push it.
2. In the repository, open Settings, then Pages. Under "Build and deployment", choose "Deploy from a branch", then `main` and `/ (root)`.
3. For your own domain, enter it on the same page and add the DNS record GitHub asks for.
4. In `index.html`, put your address in front of `img/og.jpg` (for example `https://example.com/img/og.jpg`) so shared links show a picture.

Keep the empty `.nojekyll` file, which tells GitHub to serve the files as they are.

To try it on your own computer, run `python3 -m http.server` in this folder and open http://localhost:8000. Opening `index.html` straight from disk won't work, because browsers block the game's modules there.

## Files

- `index.html` is the homepage, and `rooms.js` holds the room data for its track demo (run `node tools/make-rooms.mjs` after changing a room)
- `play/` is the game
  - `sim.js` runs the physics, rules and computer drivers
  - `plans.js` holds each room's layout and furniture, and `track.js` routes tracks across it
  - `decor.js` draws the furniture, walls and doorways around the track
  - `worlds.js` holds the room surfaces, props and vehicles, `cups.js` the Grand Prix tracks
  - `config.js` holds your leaderboard address, and `world.js` talks to it
  - `quality.js` lowers the resolution on slow devices
  - `view.js` draws it, `audio.js` makes the sound, `main.js` runs menus and controls
  - `vendor/` is Three.js 0.180.0 (MIT licence, included)
- `img/` has the screenshots, gameplay film and box art, including a 5200 by 3000 full wrap for printing
- `fonts/` has Titan One and Figtree (SIL Open Font License)

## Tests

`node --test tests/*.test.mjs` checks the driving rules and the resolution picker. The leaderboard has its own tests.

## Links into the game

- `play/#race-sink-TOAST-1` opens a race: room, code, then length (0 short, 1 long, 2 longest)
- `play/#gp` opens the Grand Prix list, and `play/#gp-bath` opens one of them
- `play/#players` opens the join screen

## World rankings

These are off until you set up the leaderboard Worker (a separate folder with its own README) and put its address in `play/config.js`. Until then, best times, medals and rankings live only in each player's browser and nothing is sent anywhere. Once it's on, a player's result is only sent if they press "Add my score".
