/*
 * Which live wallpaper sources are on, which can run now, what the Live picker shows for them, and the
 * functions that change the roster (switching provider). Shared state is in live-state.js; queue order
 * comes from live-queue.js. Only Immich (shared album) and Photos (saved wallpapers) remain.
 */
(function () {
    'use strict';

    var SOURCE_NAMES = LiveCore.SOURCE_NAMES;
    var PROVIDERS = LiveCore.PROVIDERS;
    var parseImmichLink = LiveParsers.parseImmichLink;
    var RETRY_MS = LiveCore.RETRY_MS;

    var deps = {};

    function configure(d) {
        deps = d;
    }

    function sourceQueue() { return LivePool.sourceQueue.apply(null, arguments); }
    function emptyQueues() { return deps.emptyQueues.apply(null, arguments); }
    function notify() { return LiveEvents.notify.apply(null, arguments); }

    function provider() {
        var p = window.Prefs && Prefs.get().wallpaper;
        var key = (p && p.liveProvider) || 'immich';
        return PROVIDERS.some(function (x) { return x.key === key; }) ? key : 'immich';
    }

    function providerMeta() {
        return PROVIDERS.find(function (x) { return x.key === provider(); }) || PROVIDERS[0];
    }

    function immichConfigured() {
        return !!parseImmichLink(LiveState.immichLink);
    }

    function providerConfigured() {
        var p = provider();
        if (p === 'immich') return immichConfigured();
        // Photos (saved wallpapers) need no external config.
        return true;
    }

    function needsSetup() {
        return providerMeta().needsKey && !providerConfigured();
    }

    // Free providers shipped in-app (no key / share link): the saved-photos pool.
    function freeSourceKeys() {
        return ['photos'];
    }

    function sourceConfigured(key) {
        if (key === 'photos') return !!(window.Wallpaper && Wallpaper.savedPool && Wallpaper.savedPool().length);
        if (key === 'immich') return immichConfigured();
        return freeSourceKeys().indexOf(key) >= 0;
    }

    // Sources the user can play (Settings picker) — no Mix roster anymore. Both remaining
    // sources are listed; configuration (share link / saved pool) is checked elsewhere.
    function enabledSourceKeys() {
        return SOURCE_NAMES.filter(mixSourceOn);
    }

    function providerLabelFor(key) {
        var meta = PROVIDERS.find(function (x) { return x.key === key; });
        return meta ? meta.label : key;
    }

    // Mix never applies (single/few sources, no Mix mode). Kept for callers that
    // branch on it so the app runs with Mix fully deactivated.
    function mixModeOn() {
        return false;
    }

    function deriveLiveProvider() {
        var on = enabledSourceKeys();
        if (on.length === 1) return on[0];
        var cur = provider();
        if (on.indexOf(cur) >= 0) return cur;
        return on[0] || 'immich';
    }

    // One-shot: old prefs had liveProvider=single. Point it at a valid source.
    function migrateLiveMultiSelect() {
        var p = window.Prefs && Prefs.get().wallpaper;
        if (!p || p.liveMultiSelect) return;
        var prov = p.liveProvider || 'immich';
        if (prov != null && prov !== 'mix' && SOURCE_NAMES.indexOf(prov) >= 0) {
            // Valid source already.
        } else if (prov === 'mix') {
            p.liveProvider = 'immich';
        }
        p.liveMultiSelect = true;
        Prefs.save();
    }

    function resetStream() {
        LiveState.stream = {
            sourceIndex: 0,
            immichPage: 1,
            immichAlbum: null,
            immichWrapped: false,
            queues: emptyQueues(),
            plan: [],
            filling: null
        };
    }

    // Screen saver / focus choice: only liveProvider changes.
    function selectLiveProvider(key) {
        var p = window.Prefs && Prefs.get().wallpaper;
        if (!p) return null;
        var choices = switchableProviders();
        if (choices.indexOf(key) < 0) return null;
        if (key === p.liveProvider) return key;
        p.liveProvider = key;
        p.liveKey = '';
        p.lastChange = Date.now();
        Prefs.save();
        switchProvider();
        return key;
    }

    // Settings single source picker (Mix removed).
    function setSoloProvider(key) {
        var p = window.Prefs && Prefs.get().wallpaper;
        if (!p || SOURCE_NAMES.indexOf(key) < 0) return provider();
        p.liveProvider = key;
        Prefs.save();
        return key;
    }

    // Mix was removed — a no-op kept for callers / tests of the old toggle.
    function setMixMode(on) {
        var p = window.Prefs && Prefs.get().wallpaper;
        if (!p) return false;
        if (on) p.liveProvider = 'immich';
        Prefs.save();
        return false;
    }

    // Toggle a source in the (former) Mix roster. Kept for callers; only immich/photos now.
    function mixSourceOn(key) {
        return SOURCE_NAMES.indexOf(key) >= 0;
    }

    function defaultMixEnabled() {
        // Immich on, photos on — only the two remaining sources.
        return { immich: true, photos: true };
    }

    function ensureMixEnabledMap(p) {
        var def = defaultMixEnabled();
        if (!p.mixEnabled || typeof p.mixEnabled !== 'object') {
            p.mixEnabled = def;
            return p.mixEnabled;
        }
        Object.keys(def).forEach(function (k) {
            if (p.mixEnabled[k] === undefined) p.mixEnabled[k] = def[k];
        });
        return p.mixEnabled;
    }

    function mixSourceLabels() {
        return enabledSourceKeys().map(function (k) {
            var meta = PROVIDERS.find(function (x) { return x.key === k; });
            return meta ? meta.label : k;
        });
    }

    /*
     * Screen saver ↑↓: every configured provider (no Mix anymore).
     */
    function switchableProviders() {
        return SOURCE_NAMES.filter(sourceConfigured);
    }

    function setMixSource(key, on) {
        var p = window.Prefs && Prefs.get().wallpaper;
        if (!p) return mixSourceOn(key);
        ensureMixEnabledMap(p);
        if (SOURCE_NAMES.indexOf(key) < 0) return mixSourceOn(key);
        p.mixEnabled[key] = !!on;
        Prefs.save();
        return !!on;
    }

    function setLiveKey(key) {
        if (!key || !window.Prefs) return;
        var w = Prefs.get().wallpaper;
        if (w.liveKey === key) return;
        w.liveKey = key;
        w.lastChange = Date.now();
        Prefs.save();
    }

    /* Coerce an invalid/removed liveProvider to a working source. */
    function syncLiveProvider() {
        var p = window.Prefs && Prefs.get().wallpaper;
        if (!p) return false;
        migrateLiveMultiSelect();
        var prev = p.liveProvider || 'immich';
        if (prev === 'mix') p.liveProvider = 'immich';
        if (SOURCE_NAMES.indexOf(p.liveProvider) < 0) {
            var on = enabledSourceKeys();
            p.liveProvider = on[0] || 'immich';
        }
        var next = p.liveProvider || 'immich';
        if (next !== prev) Prefs.save();
        return next !== prev;
    }

    /*
     * Provider focus change (settings / SS Up/Down). Drop shown history so Home/SS do not
     * keep the previous photo, then rebuild the plan for the new focus. Keep each source’s
     * queue and fetch cursors so returning to Immich continues where it left off.
     */
    function switchProvider() {
        var prev = '';
        if (LiveState.items.length && LiveState.items[LiveState.items.length - 1].source) {
            prev = LiveState.items[LiveState.items.length - 1].source;
        } else if (LiveState.cachedProvider) {
            prev = LiveState.cachedProvider;
        }
        var want = provider();
        LiveState.generation++;
        LiveState.fetching = false;
        LiveState.lastFailure = 0;
        LiveState.retryDelay = RETRY_MS;
        LiveState.lastError = '';
        LiveState.items = [];
        LiveState.fetchedDay = '';
        LiveState.cachedProvider = want;
        LiveState.avoidSource = (want && prev && prev !== want) ? prev : '';
        LiveState.stream.plan = [];
        LiveState.stream.filling = null;
        LiveState.planUniqueExhausted = false;
        // Cancel in-flight fills; keep buffered photos so resume stays warm.
        SOURCE_NAMES.forEach(function (name) {
            var q = sourceQueue(name);
            if (q) q.filling = null;
        });
        try {
            if (window.LiveSources && LiveSources.cache && LiveSources.cache.saveCache) {
                LiveSources.cache.saveCache(want, true);
            }
        } catch (e) { /* ignore */ }
        notify(true);
    }

    window.LiveRoster = {
        configure: configure,
        mixEnabledMap: function () { return (window.Prefs && Prefs.get().wallpaper) ? (Prefs.get().wallpaper.mixEnabled || {}) : {}; },
        mixSourceOn: mixSourceOn,
        defaultMixEnabled: defaultMixEnabled,
        ensureMixEnabledMap: ensureMixEnabledMap,
        enabledSourceKeys: enabledSourceKeys,
        freeSourceKeys: freeSourceKeys,
        sourceConfigured: sourceConfigured,
        providerConfigured: providerConfigured,
        immichConfigured: immichConfigured,
        provider: provider,
        providerMeta: providerMeta,
        providerLabelFor: providerLabelFor,
        mixSourceLabels: mixSourceLabels,
        switchableProviders: switchableProviders,
        mixModeOn: mixModeOn,
        needsSetup: needsSetup,
        deriveLiveProvider: deriveLiveProvider,
        migrateLiveMultiSelect: migrateLiveMultiSelect,
        setMixMode: setMixMode,
        setMixSource: setMixSource,
        selectLiveProvider: selectLiveProvider,
        setSoloProvider: setSoloProvider,
        syncLiveProvider: syncLiveProvider,
        switchProvider: switchProvider,
        setLiveKey: setLiveKey,
        resetStream: resetStream,
    };
})();
