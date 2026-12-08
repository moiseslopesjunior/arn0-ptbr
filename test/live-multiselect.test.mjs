import test from 'node:test';
import assert from 'node:assert/strict';
import { createLauncherSandbox } from './harness.mjs';

function wall(ctx) {
    return ctx.Prefs.get().wallpaper;
}

test('legacy single Bing + all mixEnabled migrates to Immich (only remaining source)', function () {
    var ctx = createLauncherSandbox({
        prefs: {
            wallpaper: {
                mode: 'live',
                liveProvider: 'bing',
                mixEnabled: {
                    bing: true, nasa: true, wikimedia: true, unsplash: true, immich: true
                },
                livePool: 'small',
                interval: '15m',
                random: true
            }
        }
    });
    assert.equal(wall(ctx).liveMultiSelect, true);
    assert.equal(ctx.LiveWallpaper.provider(), 'immich');
    assert.equal(ctx.LiveWallpaper.mixModeOn(), false);
});

test('Mix provider is no longer a valid choice — provider falls back to Immich', function () {
    var ctx = createLauncherSandbox({
        prefs: {
            wallpaper: {
                mode: 'live',
                liveProvider: 'mix',
                liveMultiSelect: true,
                livePool: 'small',
                interval: '15m',
                random: true
            }
        }
    });
    assert.equal(ctx.LiveWallpaper.mixModeOn(), false);
    assert.equal(ctx.LiveWallpaper.provider(), 'immich');
    // setMixMode is a no-op now (Mix removed).
    assert.equal(ctx.LiveWallpaper.setMixMode(true), false);
    assert.equal(ctx.LiveWallpaper.provider(), 'immich');
});

test('switching provider from Immich to Photos and back keeps a valid provider', function () {
    var ctx = createLauncherSandbox({
        prefs: {
            wallpaper: {
                mode: 'live',
                liveProvider: 'immich',
                liveMultiSelect: true,
                livePool: 'small',
                interval: '15m',
                random: true
            }
        }
    });
    assert.equal(ctx.LiveWallpaper.setSoloProvider('photos'), 'photos');
    assert.equal(ctx.LiveWallpaper.provider(), 'photos');
    assert.equal(ctx.LiveWallpaper.setSoloProvider('immich'), 'immich');
    assert.equal(ctx.LiveWallpaper.provider(), 'immich');
    // Unknown provider is refused.
    assert.equal(ctx.LiveWallpaper.setSoloProvider('nasa'), 'immich');
});

test('removed providers are not listed in PROVIDERS or switchable', function () {
    var ctx = createLauncherSandbox();
    var list = Array.prototype.slice.call(ctx.LiveWallpaper.PROVIDERS);
    var keyList = list.map(function (p) { return p.key; }).join(',');
    assert.ok(keyList.indexOf('immich') >= 0);
    assert.ok(keyList.indexOf('photos') >= 0);
    assert.ok(keyList.indexOf('bing') < 0);
    assert.ok(keyList.indexOf('nasa') < 0);
    assert.ok(keyList.indexOf('wikimedia') < 0);
    assert.ok(keyList.indexOf('wallhaven') < 0);
    assert.ok(keyList.indexOf('unsplash') < 0);
    assert.ok(keyList.indexOf('mix') < 0);
    var sw = Array.prototype.slice.call(ctx.LiveWallpaper.switchableProviders());
    assert.ok(sw.indexOf('mix') < 0);
});

test('SS selectLiveProvider changes focus; unknown sources are refused', function () {
    var ctx = createLauncherSandbox({
        prefs: {
            wallpaper: {
                mode: 'live',
                liveProvider: 'immich',
                liveMultiSelect: true,
                livePool: 'small',
                interval: '15m',
                random: true
            }
        }
    });
    // Configure both remaining sources so they are switchable in the sandbox.
    ctx.LiveState.immichLink = 'https://photos.example/share/KEY';
    ctx.Wallpaper = { savedPool: function () {
        return [{ key: 'photos:p1', file: 'https://example.test/p1-long-enough.jpg' }];
    } };
    assert.equal(ctx.LiveWallpaper.selectLiveProvider('photos'), 'photos');
    assert.equal(ctx.LiveWallpaper.provider(), 'photos');
    assert.equal(ctx.LiveWallpaper.selectLiveProvider('bing'), null);
    assert.equal(ctx.LiveWallpaper.provider(), 'photos');
});

test('sync keeps a valid provider and never resurrects Mix or removed sources', function () {
    var ctx = createLauncherSandbox({
        prefs: {
            wallpaper: {
                mode: 'live',
                liveProvider: 'nasa',
                liveMultiSelect: true,
                livePool: 'small',
                interval: '15m',
                random: true
            }
        }
    });
    // Boot already coerced the removed provider to the default (Immich).
    assert.equal(wall(ctx).liveProvider, 'immich');
    assert.equal(ctx.LiveWallpaper.provider(), 'immich');
    // A second sync sees a valid provider and changes nothing.
    assert.equal(ctx.LiveWallpaper.syncLiveProvider(), false);
});

test('selectLiveProvider keeps source queues and cursors (resume)', function () {
    var ctx = createLauncherSandbox({
        prefs: {
            wallpaper: {
                mode: 'live',
                liveProvider: 'immich',
                liveMultiSelect: true,
                livePool: 'small',
                interval: '15m',
                random: true
            }
        }
    });
    var S = ctx.LiveState;
    var immichQ = {
        key: 'immich:warm',
        title: 'Warm Immich',
        file: 'https://photos.example/api/assets/immich-warm-long-enough.jpg',
        source: 'immich'
    };
    S.stream.queues.immich.buf = [immichQ];
    S.stream.immichPage = 3;
    S.stream.plan = [immichQ];
    S.pickCatalog[immichQ.key] = immichQ;
    ctx.LiveState.immichLink = 'https://photos.example/share/KEY';
    ctx.Wallpaper = { savedPool: function () {
        return [{ key: 'photos:p1', file: 'https://example.test/p1-long-enough.jpg' }];
    } };

    assert.equal(ctx.LiveWallpaper.selectLiveProvider('photos'), 'photos');
    assert.equal(S.stream.queues.immich.buf.length, 1);
    assert.equal(S.stream.immichPage, 3);
    assert.ok(S.pickCatalog[immichQ.key]);
    // Solo focus keeps only that source’s planned rows (none planned for photos).
    assert.deepEqual(Array.prototype.slice.call(S.stream.plan), []);

    assert.equal(ctx.LiveWallpaper.selectLiveProvider('immich'), 'immich');
    assert.equal(S.stream.queues.immich.buf.length, 1);
    assert.equal(S.stream.immichPage, 3);
});
