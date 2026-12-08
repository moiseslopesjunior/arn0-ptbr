import test from 'node:test';
import assert from 'node:assert/strict';
import { createLauncherSandbox } from './harness.mjs';

test('fresh prefs default livePool to small (8)', function () {
    var ctx = createLauncherSandbox();
    assert.equal(ctx.Prefs.get().wallpaper.livePool, 'small');
    assert.equal(ctx.LiveWallpaper.LIVE_POOLS.small.ahead, 8);
    assert.equal(ctx.LiveWallpaper.LIVE_POOLS.small.plan, 5);
    assert.equal(ctx.LiveWallpaper.LIVE_POOLS.small.pick, 3);
    assert.equal(ctx.LiveWallpaper.LIVE_POOLS.small.label, '8');
});

test('LIVE_POOLS expose numeric labels and stepped sizes', function () {
    var ctx = createLauncherSandbox();
    var pools = ctx.LiveWallpaper.LIVE_POOLS;
    assert.equal(pools.normal.label, '20');
    assert.equal(pools.large.label, '40');
    assert.ok(pools.small.ahead < pools.normal.ahead);
    assert.ok(pools.normal.ahead < pools.large.ahead);
    assert.ok(pools.small.plan < pools.normal.plan);
    assert.ok(pools.normal.plan < pools.large.plan);
});

test('pickBatch reflects the current pool for the solo provider', function () {
    var ctx = createLauncherSandbox({
        prefs: {
            wallpaper: {
                mode: 'live',
                liveProvider: 'immich',
                livePool: 'large',
                interval: '15m',
                random: true
            }
        }
    });
    assert.equal(typeof ctx.LiveWallpaper.pickBatch, 'function');
    assert.equal(ctx.LiveWallpaper.pickBatch(), 10);
    ctx.Prefs.get().wallpaper.livePool = 'small';
    ctx.Prefs.save();
    assert.equal(ctx.LiveWallpaper.pickBatch(), 3);
});

test('effective ahead and plan size follow the pool for solo sources', function () {
    var ctx = createLauncherSandbox({
        prefs: {
            wallpaper: {
                mode: 'live',
                liveProvider: 'immich',
                livePool: 'large',
                interval: '15m',
                random: false
            }
        }
    });
    assert.equal(ctx.LiveWallpaper.effectiveAhead(), 40);
    assert.equal(ctx.LiveWallpaper.planSize(), 15);
});

test('shuffle permutes the remaining provider order only', function () {
    var ctx = createLauncherSandbox({
        prefs: {
            wallpaper: {
                mode: 'live',
                liveProvider: 'immich',
                livePool: 'small',
                interval: '15m',
                random: false
            }
        }
    });
    // Configure both remaining sources so they are ready in the sandbox.
    ctx.LiveState.immichLink = 'https://photos.example/share/KEY';
    ctx.Wallpaper = { savedPool: function () {
        return [{ key: 'photos:p1', file: 'https://example.test/p1-long-enough.jpg' }];
    } };
    function keys(list) {
        return Array.prototype.slice.call(list).join(',');
    }
    assert.equal(keys(ctx.LiveWallpaper.orderedMixKeys()), 'immich,photos');
    ctx.Prefs.get().wallpaper.random = true;
    ctx.Prefs.save();
    ctx.LiveWallpaper.reshuffleMixOrder();
    var shuffled = keys(ctx.LiveWallpaper.orderedMixKeys()).split(',');
    assert.equal(shuffled.slice().sort().join(','), 'immich,photos');
    assert.equal(shuffled.length, 2);
});
