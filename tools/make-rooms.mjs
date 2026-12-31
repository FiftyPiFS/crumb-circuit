// Rebuilds rooms.js from play/worlds.js. Run `node tools/make-rooms.mjs` from the site folder after changing a room.
import { readFile, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

const FIELDS = [
  'id',
  'name',
  'vehicle',
  'kind',
  'cell',
  'width',
  'wobble',
  'space',
  'split',
  'basins',
  'shore',
  'suction',
  'hazards',
  'patches',
  'blocks',
  'props',
  'ui',
  'A',
  'B',
  'floats',
];
const root = new URL('..', import.meta.url);
const pick = world => ({
  ...Object.fromEntries(FIELDS.filter(key => world[key] !== undefined).map(key => [key, world[key]])),
  mover: { r: world.mover.r, h: world.mover.h },
  trick: { name: world.trick.name, does: world.trick.does },
});

export async function build() {
  const source = (await readFile(new URL('play/worlds.js', root), 'utf8')).replace(
    /import \* as THREE from ['"]three\/webgpu['"];/,
    'const THREE = {};',
  );
  const { WORLDS, HOUSE } = await import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`);
  return `// Room data for the homepage's track demo. Made by tools/make-rooms.mjs from play/worlds.js.
const ROOMS = ${JSON.stringify(WORLDS.map(pick))};
const HOUSE = ${JSON.stringify({ ...pick(HOUSE), rooms: HOUSE.rooms.map(pick) })};
`;
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) await writeFile(new URL('rooms.js', root), await build());
