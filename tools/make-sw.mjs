// Fills in the file list in sw.js. .github/workflows/publish.yml runs this each time the site is published, so there's no
// need to commit the result. The film, print art and store screenshots are left out, because they're large and not needed offline.
import { createHash } from 'node:crypto';
import { readFile, readdir, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

const root = new URL('..', import.meta.url),
  read = path => readFile(new URL(path, root)),
  inFolder = async (dir, type) =>
    (await readdir(new URL(dir, root))).filter(name => type.test(name)).map(name => dir + name);

export async function build() {
  const paths = [
    'index.html',
    '404.html',
    'manifest.webmanifest',
    'pwa.js',
    'rooms.js',
    'play/index.html',
    ...(await inFolder('play/', /\.js$/)),
    ...(await inFolder('play/vendor/', /\.js$/)),
    ...(await inFolder('fonts/', /\.woff2$/)),
    ...(await inFolder('img/', /\.(webp|svg|png)$/)),
  ].sort();
  const files = {};
  for (const path of paths)
    files[path.replace(/(^|\/)index\.html$/, '$1')] =
      'sha256-' +
      createHash('sha256')
        .update(await read(path))
        .digest('base64');
  return (await read('sw.js'))
    .toString()
    .replace(/\/\* files \*\/[^]*?\/\* end \*\//, () => `/* files */ ${JSON.stringify(files, null, 2)} /* end */`);
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) await writeFile(new URL('sw.js', root), await build());
