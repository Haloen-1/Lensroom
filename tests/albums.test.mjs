import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { realpathSync } from 'node:fs';
import { validAlbums, albumPhotos } from '../app/albums-data.ts';
const { build } = createRequire(realpathSync('node_modules/drizzle-kit/package.json'))('esbuild');
const result = await build({ entryPoints: ['app/api/albums/route.ts'], bundle: true, write: false, platform: 'node', format: 'esm', plugins: [{ name: 'mock', setup(builder) {
  builder.onResolve({ filter: /\/(supabase|studio-auth)$/ }, args => ({ path: args.path, namespace: 'mock' }));
  builder.onLoad({ filter: /.*/, namespace: 'mock' }, () => ({ contents: `export const requireStudioSession = async () => globalThis.albumTest.authorized ? null : Response.json({}, {status:401}); export const supabaseRequest = (...args) => globalThis.albumTest.request(...args);` }));
} }] });
const api = await import('data:text/javascript;base64,' + Buffer.from(result.outputFiles[0].text).toString('base64'));
const album = { id: 'one', title: 'Taiwan', description: 'An island study', photoIds: [2, 1], coverId: 2 };
test('sub-series preserve old albums and validate unique names and parent membership', () => {
  assert.ok(validAlbums([album]));
  const series = [{ id: 'green', title: 'Green', photoIds: [1] }, { id: 'blue', title: 'Blue', photoIds: [1, 2] }];
  assert.ok(validAlbums([{ ...album, series }]));
  assert.equal(validAlbums([{ ...album, series: [{ ...series[0], photoIds: [99] }] }]), false);
  assert.equal(validAlbums([{ ...album, series: [series[0], { ...series[1], title: ' GREEN ' }] }]), false);
  assert.equal(validAlbums([{ ...album, series: [series[0], { ...series[1], id: 'green' }] }]), false);
  assert.equal(validAlbums([{ ...album, series: [{ ...series[0], title: '' }] }]), false);
  assert.equal(validAlbums([{ ...album, series: [{ ...series[0], photoIds: [1, 1] }] }]), false);
});
const mock = (request, authorized = true) => { globalThis.albumTest = { request, authorized }; };
const request = (albums = [album], version = null, origin = 'https://example.test') => new Request('https://example.test/api/albums', { method: 'PUT', headers: { origin }, body: JSON.stringify({ albums, version }) });
test('validates titles, unique IDs, memberships, and cover membership', () => {
  assert.ok(validAlbums([album])); assert.ok(validAlbums([]));
  for (const value of [[album, album], [{ ...album, title: ' ' }], [{ ...album, photoIds: [1, 1] }], [{ ...album, coverId: 3 }], [{ ...album, photoIds: ['2'] }]]) assert.equal(validAlbums(value), false);
});
test('preserves order and skips photos deleted from library', () => {
  assert.deepEqual(albumPhotos(album, [{ id: 1 }, { id: 2 }, { id: 3 }]).map(p => p.id), [2, 1]);
  assert.deepEqual(albumPhotos(album, [{ id: 1 }]).map(p => p.id), [1]);
});
test('public GET reads only albums and returns an empty first collection', async () => {
  mock(async path => { assert.match(path, /key=eq.albums_v1/); return Response.json([]); });
  assert.deepEqual(await (await api.GET()).json(), { albums: [], version: null });
});
test('writes require authentication and same origin', async () => {
  mock(() => { throw new Error('No storage access'); }, false);
  assert.equal((await api.PUT(request())).status, 401);
  assert.equal((await api.PUT(request([album], null, 'https://attacker.test'))).status, 403);
});
test('save persists only albums without modifying photos', async () => {
  let stored;
  mock(async (path, init) => { assert.match(path, /studio_settings/); assert.match(init.headers.prefer, /ignore-duplicates/); stored = JSON.parse(init.body); return Response.json([{ updated_at: stored.updated_at }]); });
  assert.equal((await api.PUT(request())).status, 200);
  assert.equal(stored.key, 'albums_v1'); assert.deepEqual(JSON.parse(stored.value), [album]);
});
test('stale versions and failed storage never claim success', async () => {
  mock(async path => { assert.match(path, /updated_at=eq/); return Response.json([]); });
  assert.equal((await api.PUT(request([album], '2026-11-24T00:00:00Z'))).status, 409);
  mock(async () => Response.json({}, { status: 500 }));
  assert.equal((await api.PUT(request())).status, 503);
  assert.equal((await api.GET()).status, 503);
});
test('invalid data fails before storage access', async () => {
  mock(() => { throw new Error('No storage access'); });
  assert.equal((await api.PUT(request([{ ...album, title: '' }]))).status, 400);
});
