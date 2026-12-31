import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { build } from '../tools/make-sw.mjs';
const at = path => new URL('../' + path, import.meta.url),
  text = path => readFileSync(at(path), 'utf8'),
  FILES = JSON.parse((await build()).match(/\/\* files \*\/([^]*?)\/\* end \*\//)[1]);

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

test('the game preloads exactly the modules it imports', () => {
  const page = text('play/index.html'),
    base = 'http://x/play/index.html',
    { imports } = JSON.parse(page.match(/<script type="importmap">([^]*?)<\/script>/)[1]),
    found = new Set(),
    visit = url => {
      if (found.has(url)) return;
      found.add(url);
      for (const [, name] of text(new URL(url).pathname.slice(1)).matchAll(/\bfrom\s*["']([^"'\s]+)["']/g))
        visit(new URL(imports[name] || name, imports[name] ? base : url).href);
    };
  visit(new URL('main.js', base).href);
  const listed = [...page.matchAll(/<link rel="modulepreload" href="([^"]+)"/g)].map(m => new URL(m[1], base).href);
  assert.deepEqual(listed.sort(), [...found].sort());
});
