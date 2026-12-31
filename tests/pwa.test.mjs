import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { build } from '../tools/make-sw.mjs';
const at = path => new URL('../' + path, import.meta.url),
  text = path => readFileSync(at(path), 'utf8'),
  sw = text('sw.js'),
  FILES = JSON.parse(sw.match(/\/\* files \*\/([^]*?)\/\* end \*\//)[1]);

test('sw.js lists the current files', async () => {
  assert.ok(sw === (await build()), 'sw.js is out of date. Run `node tools/make-sw.mjs`.');
});

test('everything the pages load is in the offline copy', () => {
  const missing = [];
  for (const page of ['index.html', 'play/index.html', '404.html']) {
    const base = new URL(page, 'http://x/');
    // Tags that load something, plus url(...) in the styles and paths in the import map.
    const html = text(page),
      found = [
        ...html.matchAll(/<(?:script|img|video)[^>]*?\s(?:src|poster)="([^"$]+)"/g),
        ...html.matchAll(/<link[^>]*?rel="(?:icon|apple-touch-icon|manifest)"[^>]*?href="([^"]+)"/g),
        ...html.matchAll(/url\(["']?([^"')]+)/g),
        ...html.matchAll(/"three[^"]*": "([^"]+)"/g),
      ].map(m => new URL(m[1], base).pathname.slice(1));
    assert.ok(found.length > 2, page);
    missing.push(...found.filter(path => !(path in FILES)));
  }
  assert.deepEqual(missing, ['img/gameplay.mp4']); // the film is left out on purpose
});

test('the manifest points at real images of the stated size', () => {
  const m = JSON.parse(text('manifest.webmanifest'));
  for (const i of [...m.icons, ...m.screenshots, ...m.shortcuts.flatMap(s => s.icons)]) {
    assert.ok(existsSync(at(i.src)), i.src);
    if (i.type !== 'image/png') continue;
    const png = readFileSync(at(i.src));
    assert.equal(`${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`, i.sizes, i.src);
  }
  for (const size of ['192x192', '512x512']) assert.ok(m.icons.some(i => i.sizes === size && !i.purpose));
  assert.ok(m.icons.some(i => i.purpose === 'maskable'));
});
