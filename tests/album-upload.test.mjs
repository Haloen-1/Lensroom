import test from 'node:test';
import assert from 'node:assert/strict';
import { uploadAlbumPhoto } from '../app/album-upload.ts';

test('retry keeps uploaded bytes and cached photo, without duplicate successful uploads', async () => {
  const original = globalThis.fetch;
  const calls = []; let failMetadata = true;
  globalThis.fetch = async (url, init) => {
    calls.push(url);
    if (url === '/api/photos/upload-url') {
      assert.equal(JSON.parse(init.body).albumOnly, true);
      return Response.json({ signedUrl: 'https://upload.test/one', storagePath: 'album-only--one' });
    }
    if (url === 'https://upload.test/one') return new Response('', { status: 200 });
    if (failMetadata) { failMetadata = false; return Response.json({ error: 'Temporary failure' }, { status: 503 }); }
    return Response.json({ photo: { id: 42, title: 'one' } });
  };
  try {
    const item = { id: 'test', file: new File(['photo'], 'one.jpg', { type: 'image/jpeg' }), state: 'queued' };
    await assert.rejects(uploadAlbumPhoto(item, true), /Temporary failure/);
    assert.equal(item.uploaded, true);
    assert.equal((await uploadAlbumPhoto(item, true)).id, 42);
    assert.equal((await uploadAlbumPhoto(item, true)).id, 42);
    assert.equal(calls.filter(url => url === 'https://upload.test/one').length, 1);
    assert.equal(calls.filter(url => url === '/api/photos/upload-url').length, 1);
  } finally { globalThis.fetch = original; }
});

test('rejects non-image files before requesting any upload', async () => {
  await assert.rejects(uploadAlbumPhoto({ id: 'bad', file: new File(['x'], 'notes.txt', { type: 'text/plain' }), state: 'queued' }, true), /image/);
});
