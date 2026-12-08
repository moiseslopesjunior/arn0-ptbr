import test from 'node:test';
import assert from 'node:assert/strict';
import { createLauncherSandbox } from './harness.mjs';

// Photo providers: what the remaining source (Immich) and the saved-photos pool give the
// screensaver and Home as the full picture and as a preview.
const ctx = createLauncherSandbox();
const plain = (v) => JSON.parse(JSON.stringify(v));
const PHOTO = ctx.window.PhotoUtil;

test('Screensaver and Home try the full picture, then its fallbacks, and never the preview', function () {
    const urls = plain(PHOTO.photoUrls({
        file: 'full.jpg', fileFallback: 'fallback.jpg', fileFallbacks: ['second.jpg', 'full.jpg'], thumb: 'preview.jpg'
    }));
    assert.deepEqual(urls, ['full.jpg', 'fallback.jpg', 'second.jpg']);
    assert.ok(!urls.includes('preview.jpg'));
});

test('a photo that will not load is removed from the catalogue, plan and queues, for every provider', function () {
    const c = createLauncherSandbox();
    const H = c.window.LiveHistory;
    const S = c.window.LiveState;
    const bad = { key: 'immich:bad', file: 'https://photos.example/api/assets/bad/original?key=K', source: 'immich' };
    const good = { key: 'immich:ok', file: 'https://photos.example/api/assets/ok/original?key=K', source: 'immich' };
    S.pickCatalog[bad.key] = bad;
    S.pickCatalog[good.key] = good;
    S.stream = { plan: [bad, good], queues: { immich: { buf: [bad] }, photos: { buf: [good] } } };
    H.markFailed(bad);
    assert.equal(H.isFailed(bad), true);
    assert.equal(H.isFailed(good), false);
    assert.equal(S.pickCatalog[bad.key], undefined);
    assert.deepEqual(plain(S.stream.plan.map(function (w) { return w.key; })), ['immich:ok']);
    assert.deepEqual(plain(S.stream.queues.immich.buf), []);
    assert.deepEqual(plain(S.stream.queues.photos.buf.map(function (w) { return w.key; })), ['immich:ok']);
});

test('a failed photo is reported as already queued, so no provider adds it back', function () {
    const c = createLauncherSandbox();
    const H = c.window.LiveHistory;
    const bad = { key: 'immich:x', file: 'https://photos.example/api/assets/x/original?key=K', source: 'immich' };
    H.markFailed(bad);
    const queue = { buf: [] };
    assert.equal(c.window.LivePool.queueHas(queue, { key: 'immich:y', file: bad.file }), true);
    assert.equal(c.window.LivePool.queueHas(queue, { key: 'immich:z', file: 'https://photos.example/api/assets/z/original?key=K' }), false);
});

test('Lab: the photo checks are listed for the Lab screen', function () {
    const c = createLauncherSandbox();
    const labels = plain(c.window.LiveWallpaper.actions().map(function (a) { return a.label; }));
    assert.deepEqual(labels, ['Fotos: listar endereços que não carregam', 'Fotos: esquecê-los e tentar de novo']);
});

test('Immich: the picture is the fullsize derivative, the preview is the thumbnail, the original is last', function () {
    const c = createLauncherSandbox();
    const I = c.window.LiveSources.immich;
    const entry = plain(I.immichEntry({ id: 'a1', fileCreatedAt: '2025-01-02T10:00:00Z', exifInfo: { city: 'Tirana' } }, 'https://photos.example', 'key=K', 'Trip'));
    assert.equal(entry.key, 'immich:a1');
    assert.ok(entry.file.endsWith('/thumbnail?size=fullsize&key=K'), 'file is fullsize');
    assert.ok(entry.thumb.includes('size=thumbnail'), 'thumb is the small derivative');
    assert.ok(entry.fileFallbacks.some(function (u) { return u.includes('/original?'); }), 'original is a fallback');
    assert.equal(entry.fileFallbacks[entry.fileFallbacks.length - 1].includes('/original?'), true, 'original comes last');
});

test('Immich: caption subtitle includes available EXIF place, date and camera details', function () {
    const c = createLauncherSandbox();
    const I = c.window.LiveSources.immich;
    const entry = plain(I.immichEntry({
        id: 'a2',
        localDateTime: '2025-01-02T10:00:00',
        exifInfo: {
            city: 'Tirana', country: 'Albania', make: 'Canon', model: 'Canon EOS R6',
            lensModel: 'RF 50mm F1.8 STM', focalLength: 50, fNumber: 1.8,
            exposureTime: 0.004, iso: 400
        }
    }, 'https://photos.example', 'key=K', 'Trip'));
    assert.match(entry.title, /Tirana, Albania/);
    assert.match(entry.sub, /2025/);
    assert.match(entry.sub, /Canon EOS R6/);
    assert.match(entry.sub, /50 mm/);
    assert.match(entry.sub, /f\/1.8/);
    assert.match(entry.sub, /1\/250 s/);
    assert.match(entry.sub, /ISO 400/);
});
