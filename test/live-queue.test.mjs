import test from 'node:test';
import assert from 'node:assert/strict';
import { createLauncherSandbox } from './harness.mjs';

// Characterization tests: they pin down how the live queue behaves today, so the queue can be
// refactored with a check that nothing changed. Only Immich and Photos (saved wallpapers) remain.

function soloImmich(extra) {
    return createLauncherSandbox({
        prefs: {
            wallpaper: Object.assign({
                mode: 'live',
                liveProvider: 'immich',
                livePool: 'small',
                interval: '15m',
                random: true
            }, extra || {})
        }
    });
}

function remoteEntry(key) {
    return {
        key: 'immich:' + key,
        title: 'Title ' + key,
        file: 'https://photos.example/api/assets/' + key + '-long-enough-name/original?key=K',
        source: 'immich'
    };
}

test('fresh solo Immich queue is empty and reports its plan size', function () {
    var ctx = soloImmich();
    var L = ctx.LiveWallpaper;
    assert.equal(L.provider(), 'immich');
    assert.equal(L.planCount(), 0);
    assert.equal(L.upcoming().length, 0);
    assert.equal(L.pickList().length, 0);
    assert.equal(L.planSize(), ctx.LiveWallpaper.LIVE_POOLS.small.plan);
    assert.equal(L.pickBatch(), ctx.LiveWallpaper.LIVE_POOLS.small.pick);
});

test('effective look-ahead follows the pool size for solo sources', function () {
    var ctx = soloImmich();
    assert.equal(ctx.LiveWallpaper.effectiveAhead(), ctx.LiveWallpaper.LIVE_POOLS.small.ahead);
});

test('a shown pick is normalized and added to the picker catalogue', async function () {
    var ctx = soloImmich();
    var L = ctx.LiveWallpaper;
    var out = await L.showPick(remoteEntry('alpha'));
    assert.ok(out, 'showPick resolves to the entry');
    assert.equal(out.key, 'immich:alpha');
    assert.equal(out.remote, true);
    assert.deepEqual(Array.from(L.pickList()).map(function (w) { return w.key; }), ['immich:alpha']);
});

test('picking the same photo twice keeps one catalogue entry', function () {
    var ctx = soloImmich();
    var L = ctx.LiveWallpaper;
    L.showPick(remoteEntry('beta'));
    L.showPick(remoteEntry('beta'));
    assert.equal(L.pickList().length, 1);
});

test('entries without a key or a file are rejected', function () {
    var ctx = soloImmich();
    var L = ctx.LiveWallpaper;
    assert.equal(L.showPick({ file: 'https://photos.example/api/assets/x-long-enough/original?key=K' }), null);
    assert.equal(L.showPick({ key: 'immich:nofile' }), null);
    assert.equal(L.pickList().length, 0);
});

test('Mix is off; both remaining sources are listed', function () {
    var ctx = soloImmich();
    var L = ctx.LiveWallpaper;
    assert.equal(L.mixModeOn(), false);
    assert.deepEqual(Array.from(L.enabledSourceKeys()), ['immich', 'photos']);
    assert.equal(L.planCount(), 0);
});

test('reseeded source queues continue after that source last showed', function () {
    var ctx = soloImmich();
    var keys = ['immich:a', 'immich:b', 'immich:c'];
    keys.forEach(function (key) {
        ctx.LiveState.pickCatalog[key] = {
            key: key,
            file: 'https://photos.example/api/assets/' + key + '-long-enough/original?key=K',
            source: 'immich'
        };
    });
    ctx.LiveState.lastShown.immich = 'immich:b';
    ctx.LiveFill.reseedQueueFromCatalog('immich');
    assert.deepEqual(Array.from(ctx.LiveState.stream.queues.immich.buf).map(function (w) { return w.key; }), [
        'immich:c', 'immich:a', 'immich:b'
    ]);
});

test('status is empty when nothing is being fetched', function () {
    var ctx = soloImmich();
    // Configure the share link so Immich is not reported as needing setup.
    ctx.LiveState.immichLink = 'https://photos.example/share/KEY';
    assert.equal(ctx.LiveWallpaper.status(), '');
});

function planEntry(key, source) {
    var file = source === 'photos'
        ? 'https://example.test/' + key + '-long-enough-name.jpg'
        : 'https://photos.example/api/assets/' + key + '-long-enough-name/original?key=K';
    return {
        key: source + ':' + key,
        title: 'Plan ' + key,
        file: file,
        source: source
    };
}

test('takeNext serves the planned photos in order', async function () {
    var ctx = soloImmich();
    var L = ctx.LiveWallpaper;
    ctx.LiveState.stream.plan = [planEntry('one', 'immich'), planEntry('two', 'immich')];
    var first = await L.takeNext();
    assert.equal(first.key, 'immich:one');
    assert.equal(ctx.LiveState.stream.plan.length, 1);
    var second = await L.takeNext();
    assert.equal(second.key, 'immich:two');
    assert.equal(ctx.LiveState.stream.plan.length, 0);
});

test('solo focus skips planned photos from other sources', async function () {
    var ctx = soloImmich();
    var L = ctx.LiveWallpaper;
    ctx.LiveState.stream.plan = [planEntry('photos-day', 'photos'), planEntry('immich-day', 'immich')];
    var got = await L.takeNext();
    assert.equal(got.key, 'immich:immich-day');
});

test('duplicate check matches on key or file, against plan and history', function () {
    var ctx = soloImmich();
    var queued = planEntry('dup-check', 'immich');
    ctx.LiveState.stream.plan = [queued];
    assert.equal(ctx.LivePool.isDuplicate(queued), true);
    assert.equal(ctx.LivePool.isDuplicate({ key: 'immich:other', file: queued.file }), true);
    assert.equal(ctx.LivePool.isDuplicate(planEntry('fresh', 'immich')), false);
    assert.equal(ctx.LivePool.isDuplicate(null), true);
});

test('takeFromQueue returns the first fresh entry for that source and removes it', function () {
    var ctx = soloImmich();
    var Q = ctx.LiveQueue;
    var a = { key: 'immich:q-a', title: 'A', file: 'https://photos.example/api/assets/QA-long-enough/original?key=K', source: 'immich' };
    var b = { key: 'immich:q-b', title: 'B', file: 'https://photos.example/api/assets/QB-long-enough/original?key=K', source: 'immich' };
    ctx.LivePool.sourceQueue('immich').buf = [a, b];
    var got = Q.takeFromQueue('immich', false);
    assert.equal(got.key, a.key);
    assert.equal(ctx.LivePool.sourceQueue('immich').buf.length, 1);
    assert.equal(Q.takeFromQueue('photos', false), null);
});

test('planPause yields briefly and resolves', async function () {
    var ctx = soloImmich();
    var started = Date.now();
    await ctx.LiveQueue.planPause();
    assert.ok(Date.now() - started < 1000);
});

test('next slot rotates through sources and skips the one to avoid', function () {
    var ctx = soloImmich();
    ctx.LiveState.avoidSource = '';
    ctx.LiveState.stream.sourceIndex = 1;
    assert.equal(ctx.LivePool.nextSlotStart(['a', 'b', 'c']), 1);
    ctx.LiveState.avoidSource = 'b';
    assert.equal(ctx.LivePool.nextSlotStart(['a', 'b', 'c']), 0);
    assert.equal(ctx.LivePool.nextSlotStart(['only']), 0);
});

test('withTimeout passes a quick result through and rejects a slow one', async function () {
    var ctx = soloImmich();
    var Q = ctx.LiveQueue;
    assert.equal(await Q.withTimeout(Promise.resolve('ok'), 1000), 'ok');
    await assert.rejects(Q.withTimeout(new Promise(function () {}), 20));
});

test('reseed refills an empty source queue from the picker catalogue, in key order', function () {
    var ctx = soloImmich();
    var Q = ctx.LiveQueue;
    var b = { key: 'immich:cat-b', title: 'B', file: 'https://photos.example/api/assets/B-long-enough/original?key=K', source: 'immich' };
    var a = { key: 'immich:cat-a', title: 'A', file: 'https://photos.example/api/assets/A-long-enough/original?key=K', source: 'immich' };
    ctx.LiveState.pickCatalog = { 'immich:cat-b': b, 'immich:cat-a': a };
    Q.reseedQueueFromCatalog('immich');
    assert.deepEqual(Array.from(ctx.LivePool.sourceQueue('immich').buf).map(function (w) { return w.key; }), ['immich:cat-a', 'immich:cat-b']);
});

test('waitForFresh resolves at once when the queue already has enough fresh photos', async function () {
    var ctx = soloImmich();
    var Q = ctx.LiveQueue;
    ctx.LivePool.sourceQueue('immich').buf = [
        { key: 'immich:wf-1', title: 'W1', file: 'https://photos.example/api/assets/W1-long-enough/original?key=K', source: 'immich' },
        { key: 'immich:wf-2', title: 'W2', file: 'https://photos.example/api/assets/W2-long-enough/original?key=K', source: 'immich' }
    ];
    var started = Date.now();
    await Q.waitForFresh('immich', 2, false);
    assert.ok(Date.now() - started < 1000);
});

test('queue snapshot carries the plan and every source queue', function () {
    var ctx = soloImmich();
    var Q = ctx.LiveQueue;
    var planned = planEntry('snap', 'immich');
    ctx.LiveState.stream.plan = [planned];
    var snap = Q.snapshot();
    assert.equal(snap.plan.length, 1);
    assert.equal(snap.plan[0].key, planned.key);
    ['immich', 'photos'].forEach(function (name) {
        assert.ok(Array.isArray(snap.queues[name].buf), name);
    });
    assert.ok(Array.isArray(snap.mixOrder));
});

test('restore loads saved source queues and never restores the plan', function () {
    var ctx = soloImmich();
    var Q = ctx.LiveQueue;
    var saved = { key: 'immich:rs-1', title: 'R1', file: 'https://photos.example/api/assets/R1-long-enough/original?key=K', source: 'immich' };
    ctx.LiveState.stream.plan = [planEntry('stale', 'immich')];
    Q.restore({
        queues: { immich: { buf: [saved] } },
        plan: [planEntry('old-plan', 'immich')],
        mixOrder: ['immich', 'not-a-source']
    });
    assert.equal(ctx.LivePool.sourceQueue('immich').buf.length, 1);
    assert.equal(ctx.LivePool.sourceQueue('immich').buf[0].key, 'immich:rs-1');
    assert.equal(ctx.LiveState.stream.plan.length, 0);
    assert.deepEqual(Array.from(ctx.LiveState.mixOrder), ['immich']);
});

test('daily refresh does nothing while a fetch is already running', async function () {
    var ctx = soloImmich();
    ctx.LiveState.fetching = true;
    assert.equal(await ctx.LiveQueue.ensureDaily(), false);
    ctx.LiveState.fetching = false;
});

test('Immich link store sets and clears the shared state', function () {
    var ctx = soloImmich();
    var S = ctx.LiveStores;
    S.setImmichLink('https://photos.example/share/K1');
    assert.equal(ctx.LiveState.immichLink, 'https://photos.example/share/K1');
    S.clearImmichLink();
    assert.equal(ctx.LiveState.immichLink, '');
});

test('seen list records a photo once, and forgetting removes it', function () {
    var ctx = soloImmich();
    var H = ctx.LiveHistory;
    var e = { key: 'immich:seen-1', title: 'S1', file: 'https://photos.example/api/assets/S1-long-enough/original?key=K', source: 'immich' };
    ctx.LiveState.seen = [];
    H.markSeen(e);
    H.markSeen(e);
    assert.equal(ctx.LiveState.seen.filter(function (x) { return x.key === e.key; }).length, 1);
    H.forgetSeenEntries([e]);
    assert.equal(ctx.LiveState.seen.filter(function (x) { return x.key === e.key; }).length, 0);
});
