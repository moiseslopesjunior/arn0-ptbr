import test from 'node:test';
import assert from 'node:assert/strict';
import { createLauncherSandbox } from './harness.mjs';

test('new shelf preferences keep Consoles as the non-breaking default', function () {
    var ctx = createLauncherSandbox();
    var prefs = ctx.Prefs.get();
    assert.equal(prefs.shelfMode, 'consoles');
    assert.equal(prefs.quickRows, 1);
    assert.deepEqual(Array.from(prefs.quickPicks), []);
});

test('existing console preferences survive the new shelf settings', function () {
    var ctx = createLauncherSandbox({
        prefs: {
            inputs: [{ hdmi: 2, label: 'PlayStation', brand: 'playstation' }]
        }
    });
    var prefs = ctx.Prefs.get();
    assert.equal(prefs.shelfMode, 'consoles');
    assert.equal(prefs.inputs[0].hdmi, 2);
    assert.equal(prefs.inputs[0].label, 'PlayStation');
});

test('live provider shortcut artwork uses that provider cached pick', function () {
    var ctx = createLauncherSandbox();
    ctx.LiveState.pickCatalog['immich:today'] = {
        key: 'immich:today', source: 'immich', thumb: 'https://images.example/immich-thumb.jpg', file: 'https://images.example/immich.jpg'
    };
    ctx.LiveState.pickCatalog['immich:other'] = {
        key: 'immich:other', source: 'immich', thumb: 'https://images.example/immich-other.jpg', file: 'https://images.example/immich-other.jpg'
    };
    assert.equal(ctx.LiveWallpaper.providerPreview('immich').key, 'immich:today');
    assert.equal(ctx.LiveWallpaper.providerPreview('immich').thumb, 'https://images.example/immich-thumb.jpg');
});

test('quick shelf choices load and ignore unsupported shortcut kinds', function () {
    var ctx = createLauncherSandbox({
        prefs: {
            shelfMode: 'quick',
            quickRows: 2,
            quickPicks: [
                { type: 'app', id: 'netflix', label: 'Netflix' },
                { type: 'radio', id: 'custom:1', label: 'My stream' },
                { type: 'radio-list', id: 'yourlist', label: 'Your list' },
                { type: 'soma', id: 'groove-salad', label: 'SomaFM · Groove Salad' },
                { type: 'live-provider', provider: 'immich', label: 'Live · Immich' },
                { type: 'console', hdmi: 2, label: 'PlayStation' },
                { type: 'screensaver', label: 'Screen saver' },
                { type: 'samsung-home', label: 'Samsung Home' },
                { type: 'other', id: 'invalid' }
            ]
        }
    });
    var prefs = ctx.Prefs.get();
    assert.equal(prefs.shelfMode, 'quick');
    assert.equal(prefs.quickRows, 2);
    // 'soma' shortcuts are dropped: the SomaFM provider was removed.
    assert.deepEqual(Array.from(prefs.quickPicks, function (item) { return item.type; }),
        ['app', 'radio', 'radio-list', 'live-provider', 'console', 'screensaver', 'samsung-home']);
});
