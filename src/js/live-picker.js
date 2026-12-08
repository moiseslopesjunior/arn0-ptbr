/*
 * Live wallpaper picker helpers: the pick catalogue (which photos the Settings grid can show for the
 * current provider) and the picker's warm/load-more entry points. Shared pool and queue state lives in
 * live-state.js; calls back into live-wallpaper.js go through LiveHooks.
 */
(function () {
    'use strict';

    var SOURCE_NAMES = LiveCore.SOURCE_NAMES;
    var PICK_CATALOG_MAX = LiveCore.PICK_CATALOG_MAX;
    var normalize = LiveParsers.normalize;

    function backgroundFill() { return LiveHooks.backgroundFill.apply(null, arguments); }
    function fillSourceQueue() { return LiveFill.fillSourceQueue.apply(null, arguments); }
    function needsSetup() { return LiveHooks.needsSetup.apply(null, arguments); }
    function notify() { return LiveHooks.notify.apply(null, arguments); }
    function pickBatch() { return LiveHooks.pickBatch.apply(null, arguments); }
    function provider() { return LiveHooks.provider.apply(null, arguments); }
    function sourceQueue() { return LivePool.sourceQueue.apply(null, arguments); }
    function waitForPickCount() { return LiveHooks.waitForPickCount.apply(null, arguments); }

    function pickCountFor(name) {
        var n = 0;
        Object.keys(LiveState.pickCatalog).forEach(function (k) {
            var entry = LiveState.pickCatalog[k];
            if (entry.source !== name) return;
            n++;
        });
        return n;
    }

    function pickTargetStep(name) {
        return Math.min(pickBatch(), PICK_CATALOG_MAX);
    }

    function ensurePickTarget(name) {
        var min = pickTargetStep(name);
        if (!LiveState.pickTarget[name] || LiveState.pickTarget[name] < min) LiveState.pickTarget[name] = min;
        return LiveState.pickTarget[name];
    }

    function preloadThumb(entry) {
        if (!entry || !entry.key) return;
        var url = entry.thumb || entry.file;
        if (!url || LiveState.thumbWarm[entry.key]) return;
        // Cap concurrent warm handles — Immich pages can flood otherwise.
        if (Object.keys(LiveState.thumbWarm).length > 24) return;
        var img = new Image();
        img.decoding = 'async';
        img.src = url;
        LiveState.thumbWarm[entry.key] = img;
    }

    function preloadPickThumbs() {
        pickList().forEach(preloadThumb);
    }

    // Catalog only — do not decode thumbs here (boot / queue fill). Settings warm calls preloadPickThumbs.
    function rememberPick(entry, source) {
        if (!entry || !entry.key) return;
        var n = normalize(entry);
        if (source) n.source = source;
        else if (entry.source) n.source = entry.source;
        var prev = LiveState.pickCatalog[entry.key];
        if (prev) {
            if (!n.thumb && prev.thumb) n.thumb = prev.thumb;
            if (!n.source && prev.source) n.source = prev.source;
            if (!n.fileFallback && prev.fileFallback) n.fileFallback = prev.fileFallback;
            if ((!n.fileFallbacks || !n.fileFallbacks.length) && prev.fileFallbacks) {
                n.fileFallbacks = prev.fileFallbacks;
            }
        }
        LiveState.pickCatalog[entry.key] = n;
    }

    function seedPickCatalog() {
        SOURCE_NAMES.forEach(function (name) {
            sourceQueue(name).buf.forEach(function (w) { rememberPick(w, name); });
        });
        LiveState.stream.plan.forEach(function (w) { rememberPick(w, w.source); });
        LiveState.items.forEach(function (w) { rememberPick(w, w.source); });
    }

    // Active catalog for Home / SS. Solo focus hides other sources' history.
    function list() {
        var p = provider();
        return LiveState.items.filter(function (w) {
            return w && w.source === p;
        });
    }

    function find(key) {
        if (!key) return null;
        return LiveState.items.find(function (w) {
            return w.key === key;
        }) || null;
    }

    // Choose as static (single provider). Catalog lasts while queues drain.
    function pickList() {
        var p = provider();
        seedPickCatalog();
        var cap = ensurePickTarget(p);
        var out = [];
        Object.keys(LiveState.pickCatalog).forEach(function (k) {
            var w = LiveState.pickCatalog[k];
            if (!w || !w.file || w.source !== p) return;
            out.push(w);
        });
        out = out.slice(0, cap);
        return out;
    }

    // Fetch the first PICK_BATCH for the current provider, then keep filling
    // queues/plan/catalog in the background without holding the busy spinner.
    function warmForPicker() {
        var p = provider();
        if (needsSetup()) return Promise.resolve();
        var want = ensurePickTarget(p);
        preloadPickThumbs();
        function ready() {
            preloadPickThumbs();
            notify();
            backgroundFill();
        }
        if (pickCountFor(p) >= want) {
            ready();
            return Promise.resolve();
        }
        fillSourceQueue(p, want).catch(function (e) {
            DevLog.log('Live wallpaper: ' + p + ' pick warm failed: ' +
                (e && e.message ? e.message : e));
        });
        return waitForPickCount(p, want, 25000).then(ready);
    }

    // Best cached image for a source, used as its shortcut artwork (never fetches on its own).
    function providerPreview(name) {
        if (name === 'photos') {
            var pool = (window.Wallpaper && Wallpaper.savedPool && Wallpaper.savedPool()) || [];
            return pool.find(function (entry) { return entry && (entry.thumb || entry.file); }) || null;
        }
        var entries = Object.keys(LiveState.pickCatalog || {}).map(function (key) {
            return LiveState.pickCatalog[key];
        });
        function usable(entry) { return entry && (entry.thumb || entry.file); }
        var found = entries.find(function (entry) { return entry && entry.source === name && usable(entry); });
        if (found) return found;
        found = LiveState.items.find(function (entry) { return entry && entry.source === name && usable(entry); });
        if (found) return found;
        var q = sourceQueue(name);
        return q && q.buf.find(usable) || null;
    }

    // Another PICK_BATCH for the current provider (catalog first, then fetch).
    function loadMorePicks() {
        var p = provider();
        if (needsSetup()) return Promise.resolve(0);
        var before = pickList().length;
        ensurePickTarget(p);
        LiveState.pickTarget[p] = Math.min(PICK_CATALOG_MAX, LiveState.pickTarget[p] + pickTargetStep(p));
        var want = LiveState.pickTarget[p];
        function done() {
            preloadPickThumbs();
            notify();
            backgroundFill();
            return pickList().length - before;
        }
        if (pickCountFor(p) >= want) return Promise.resolve(done());
        fillSourceQueue(p, want).catch(function () {});
        return waitForPickCount(p, want, 25000).then(done);
    }

    function status() {
        if (needsSetup()) return 'Defina um link de compartilhamento do Immich';
        return LiveState.lastError;
    }

    window.LiveSources = window.LiveSources || {};
    window.LiveSources.picker = {
        pickCountFor: pickCountFor,
        preloadPickThumbs: preloadPickThumbs,
        rememberPick: rememberPick,
        seedPickCatalog: seedPickCatalog,
        list: list,
        find: find,
        providerPreview: providerPreview,
        pickList: pickList,
        warmForPicker: warmForPicker,
        loadMorePicks: loadMorePicks,
        status: status,
    };
})();
