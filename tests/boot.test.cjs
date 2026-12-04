const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const test = require('node:test');

const html = readFileSync(join(__dirname, '../index.html'), 'utf8');
const importMap = html.match(/<script type="importmap">([^]*?)<\/script>/);
const preloads = [...html.matchAll(/<link rel="modulepreload" href="([^"]+)"\s*\/>/g)];
const entries = [...html.matchAll(/<script type="module" src="([^"]+)"><\/script>/g)];

test('city module preloads start after the import map and before stylesheets', () => {
  assert.ok(importMap);
  assert.ok(preloads.length > 0);
  const stylesheetIndex = html.indexOf('rel="stylesheet"');
  for (const preload of preloads) {
    assert.ok(importMap.index < preload.index);
    assert.ok(preload.index < stylesheetIndex);
  }
  assert.equal(entries.length, 1);
  assert.ok(importMap.index < entries[0].index);
  assert.ok(entries[0].index < stylesheetIndex, 'the module graph starts loading early too');
  assert.match(html, /<link rel="preconnect" href="https:\/\/cdn\.jsdelivr\.net" crossorigin\s*\/>/);
  const { imports } = JSON.parse(importMap[1]);
  assert.equal(imports.three, imports['three/webgpu'], 'Three.js aliases share one module instance');
  for (const url of Object.values(imports)) {
    assert.match(url, /\/mrdoob\/three\.js@[0-9a-f]{40}\//, 'three.js is pinned to a commit SHA, not a moving branch');
  }
});

test('native module entry and imports share canonical preloaded URLs on GitHub Pages', () => {
  const links = preloads.map((match) => match[1]);
  assert.equal(links.length, 55); // ?carma=1 pedestrian hits, Bałtyk disco, open land mask.
  assert.equal(new Set(links).size, links.length, 'each module is preloaded once');
  assert.equal(entries.length, 1);
  assert.equal(entries[0][1], './js/main.js');
  assert.ok(links.includes(entries[0][1]));
  assert.equal([...html.matchAll(/<script\b/g)].length, 2, 'only the import map and native entry are needed');
  const base = 'https://slop-poznan.dominikminta.com/';
  const urls = new Set(links.map((src) => new URL(src, base).href));
  for (const src of links) {
    assert.match(src, /^\.\/js\/[\w-]+\.js$/, 'preloads use the same unversioned paths as native imports');
    const source = readFileSync(join(__dirname, '..', src), 'utf8');
    for (const [, specifier] of source.matchAll(/(?:\bfrom\s*|\bimport\s*)['"](\.[^'"]+)['"]/g)) {
      const url = new URL(specifier, new URL(src, base));
      assert.ok(urls.has(url.href), `${src} imports an unpreloaded or mismatched URL: ${specifier}`);
    }
  }
});

test('loading screen has Poznań visual identity and required attributions including OpenStreetMap', () => {
  const loaderMatch = html.match(/<div\b[^>]*id="loading-overlay"[^>]*>([\s\S]*?)<\/div>\s*<!-- 3D WebGPU/);
  assert.ok(loaderMatch, 'loading overlay exists in index.html');
  const loaderHtml = loaderMatch[1];
  assert.ok(loaderHtml.includes('class="loader-credits"'), 'loader credits container exists in loader');
  const osmMatch = loaderHtml.match(/<a\b[^>]*href="https:\/\/www\.openstreetmap\.org\/copyright"[^>]*>([\s\S]*?)<\/a>/i);
  assert.ok(osmMatch, 'loader contains OpenStreetMap attribution link with https://www.openstreetmap.org/copyright');
  assert.ok(osmMatch[1].includes('OpenStreetMap'));
  assert.ok(loaderHtml.includes('autorzy'), 'Polish OpenStreetMap attribution wording included in loader credits');
  assert.ok(loaderHtml.includes('rel="noopener noreferrer"'), 'external links in loader specify rel="noopener noreferrer"');
  assert.ok(loaderHtml.includes('Dominik Minta'), 'Dominik Minta credited in loader');
  assert.ok(loaderHtml.includes('Mr.doob'), 'Mr.doob credited in loader');
  assert.ok(!loaderHtml.includes('three.js'), 'three.js removed from loader credits');
});

test('stylesheet link has a valid cache-busting query', () => {
  assert.match(html, /<link rel="stylesheet" href="\.\/css\/style\.css\?v=\d{8}-[\w-]+"\s*\/>/);
});
