/*
 * Live wallpaper cache persistence: the provider's shown history, seen ring, queues and pick
 * catalogue are saved to localStorage (metadata only). Shared pool and queue state lives in
 * live-state.js; calls back into live-wallpaper.js go through LiveHooks.
 */
(function () {
    'use strict';

    var CACHE_KEY = LiveCore.CACHE_KEY;
    var PICK_CATALOG_MAX = LiveCore.PICK_CATALOG_MAX;
    var HISTORY_MAX = LiveCore.HISTORY_MAX;
    var SEEN_MAX = LiveCore.SEEN_MAX;
    var SOURCE_NAMES = LiveCore.SOURCE_NAMES;

    function markSeen() { return LiveHooks.markSeen.apply(null, arguments); }

    var parseImmichLink = LiveParsers.parseImmichLink;
    var normalize = LiveParsers.normalize;

    function entryMatchesSource() { return LiveHooks.entryMatchesSource.apply(null, arguments); }
    function loadOffsets() { return LiveHooks.loadOffsets.apply(null, arguments); }
    function provider() { return LiveHooks.provider.apply(null, arguments); }
    function rememberPick() { return LiveHooks.rememberPick.apply(null, arguments); }
    function resetPool() { return LiveHooks.resetPool.apply(null, arguments); }

    function loadCache() {
        LiveState.cacheNeedsRewrite = false;
        try {
            var raw = JSON.parse(localStorage.getItem(CACHE_KEY));
            if (!raw || !Array.isArray(raw.items)) return;
            if (raw.provider !== provider()) return;
            LiveState.fetchedDay = raw.fetchedDay || '';
            LiveState.cachedProvider = raw.provider;
            LiveState.lastShown = {};
            if (raw.lastShown && typeof raw.lastShown === 'object') {
                SOURCE_NAMES.forEach(function (name) {
                    if (typeof raw.lastShown[name] === 'string') LiveState.lastShown[name] = raw.lastShown[name];
                });
            }
            var beforeItems = raw.items.length;
            LiveState.items = raw.items.slice(-HISTORY_MAX).map(normalize).filter(function (w) {
                return entryMatchesSource(w, LiveState.cachedProvider);
            });
            if (LiveState.items.length !== Math.min(beforeItems, HISTORY_MAX)) LiveState.cacheNeedsRewrite = true;
            LiveState.seen = (Array.isArray(raw.seen) ? raw.seen : []).filter(function (e) {
                return e && e.key;
            }).slice(-SEEN_MAX).map(function (e) {
                return { key: String(e.key), file: e.file ? String(e.file) : '' };
            });
            // Seed seen from history if this is an upgraded cache without a seen ring.
            if (!LiveState.seen.length && LiveState.items.length) {
                LiveState.items.forEach(markSeen);
                LiveState.cacheNeedsRewrite = true;
            }
            loadOffsets(raw.offsets);
            if (raw.photosIndex != null) {
                var pi = Math.floor(Number(raw.photosIndex));
                if (pi >= 0 && isFinite(pi)) LiveState.stream.photosIndex = pi;
            }
            if (raw.immichIndex != null) {
                var ii = Math.floor(Number(raw.immichIndex));
                if (ii >= 0 && isFinite(ii)) LiveState.stream.immichIndex = ii;
            }
            if (raw.immichPage != null) {
                var ip = Math.floor(Number(raw.immichPage));
                if (ip >= 1 && isFinite(ip)) LiveState.stream.immichPage = ip;
            }
            if (raw.immichAlbum && raw.immichAlbum.id) {
                var s = parseImmichLink(LiveState.immichLink);
                if (s) {
                    LiveState.stream.immichAlbum = {
                        id: raw.immichAlbum.id,
                        name: raw.immichAlbum.name || '',
                        origin: s.origin,
                        query: s.query
                    };
                }
            }
            LiveQueue.restore(raw);
            if (Array.isArray(raw.picks)) {
                raw.picks.forEach(function (w) {
                    if (!w || !w.key || !w.file || !w.source) return;
                    if (!entryMatchesSource(w, w.source)) {
                        LiveState.cacheNeedsRewrite = true;
                        return;
                    }
                    rememberPick(normalize(w), w.source);
                });
            }
        } catch (e) {
            resetPool();
        }
    }

    function picksForCache() {
        return Object.keys(LiveState.pickCatalog).map(function (k) {
            return LiveState.pickCatalog[k];
        }).filter(function (w) {
            return w && w.key && w.file;
        }).slice(-PICK_CATALOG_MAX);
    }

    // `p` is the provider the items were fetched from, not the one currently selected.
    // Debounced by default — queue fills would otherwise JSON.stringify on every step.
    function flushSaveCache() {
        var p = LiveState.pendingSaveProvider || provider();
        LiveState.cachedProvider = p;
        var queue = LiveQueue.snapshot();
        try {
            localStorage.setItem(CACHE_KEY, JSON.stringify({
                provider: p,
                fetchedDay: LiveState.fetchedDay,
                items: LiveState.items,
                seen: LiveState.seen,
                lastShown: LiveState.lastShown || {},
                picks: picksForCache(),
                plan: queue.plan,
                queues: queue.queues,
                immichPage: LiveState.stream.immichPage || 1,
                immichIndex: LiveState.stream.immichIndex || 0,
                photosIndex: LiveState.stream.photosIndex || 0,
                immichAlbum: LiveState.stream.immichAlbum ? {
                    id: LiveState.stream.immichAlbum.id,
                    name: LiveState.stream.immichAlbum.name || ''
                } : null,
                offsets: {
                    immichIndex: LiveState.stream.immichIndex || 0,
                    sourceIndex: LiveState.stream.sourceIndex || 0
                },
                mixOrder: queue.mixOrder
            }));
        } catch (e) {
            DevLog.log('Live wallpaper: could not save cache');
        }
    }

    function saveCache(p, immediate) {
        LiveState.pendingSaveProvider = p || provider();
        if (immediate) {
            if (LiveState.saveTimer) {
                clearTimeout(LiveState.saveTimer);
                LiveState.saveTimer = null;
            }
            flushSaveCache();
            return;
        }
        if (LiveState.saveTimer) return;
        LiveState.saveTimer = setTimeout(function () {
            LiveState.saveTimer = null;
            flushSaveCache();
        }, 400);
    }

    window.LiveSources = window.LiveSources || {};
    window.LiveSources.cache = {
        loadCache: loadCache,
        flushSaveCache: flushSaveCache,
        saveCache: saveCache,
    };
})();
