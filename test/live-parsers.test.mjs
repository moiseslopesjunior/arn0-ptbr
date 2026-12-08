import test from 'node:test';
import assert from 'node:assert/strict';
import { createLauncherSandbox } from './harness.mjs';

const P = createLauncherSandbox().window.LiveParsers;
const plain = (v) => JSON.parse(JSON.stringify(v));

test('Immich share links parse to origin + query for both forms', function () {
    assert.deepEqual(plain(P.parseImmichLink('https://photos.example.com/s/AbC_1-2')),
        { origin: 'https://photos.example.com', query: 'slug=AbC_1-2' });
    assert.deepEqual(plain(P.parseImmichLink('https://host/immich/share/KEY123/')),
        { origin: 'https://host/immich', query: 'key=KEY123' });
    assert.equal(P.parseImmichLink('not a link'), null);
    assert.equal(P.parseImmichLink(''), null);
});

test('Immich /original URLs are rewritten to a fullsize thumbnail with fallbacks', function () {
    const entry = P.scrubImmichUrls({
        key: 'immich:1', source: 'immich',
        file: 'https://photos.test/api/assets/abc/original?key=K'
    });
    assert.equal(entry.file, 'https://photos.test/api/assets/abc/thumbnail?size=fullsize&key=K');
    assert.equal(entry.fileFallback, 'https://photos.test/api/assets/abc/thumbnail?size=preview&key=K');
    assert.equal(entry.thumb, 'https://photos.test/api/assets/abc/thumbnail?size=thumbnail&key=K');
});

test('normalize keeps the Immich source and flags the entry as remote', function () {
    const entry = plain(P.normalize({
        key: 'immich:2', source: 'immich', title: 'Beach',
        file: 'https://photos.test/api/assets/abc/thumbnail?size=fullsize&key=K'
    }));
    assert.equal(entry.source, 'immich');
    assert.equal(entry.remote, true);
    assert.equal(entry.title, 'Beach');
});
