/*
 * Helpers shared by the live wallpaper providers and the live wallpaper state (live-wallpaper.js):
 * request wrappers, date keys and the fixed TV display size. Nothing here reads or writes the
 * provider state.
 */
(function () {
    'use strict';

    var TIMEOUT_MS = Http.TIMEOUT_MS;
    var httpError = Http.httpError;
    var xhrGet = Http.xhrGet;
    var xhrPostJson = Http.xhrPostJson;

    function dayKey(d) {
        return d.getFullYear() + '-' +
            ('0' + (d.getMonth() + 1)).slice(-2) + '-' +
            ('0' + d.getDate()).slice(-2);
    }

    function todayKey() { return dayKey(new Date()); }

    function daysAgoKey(n) {
        var d = new Date();
        d.setDate(d.getDate() - n);
        return dayKey(d);
    }

    function keys(list) {
        return list.map(function (w) { return w.key; }).join(',');
    }

    // Browser preview: same-origin proxy in scripts/serve.mjs (Chrome CORS blocks the APIs).
    function preview() { return !!window.__TIZEN_MOCK__; }

    // Fixed TV wallpaper size — avoid UHD downloads that stall decode on the SoC.
    var DISPLAY_W = 1920;
    var DISPLAY_H = 1080;
    var DISPLAY_ATLEAST = DISPLAY_W + 'x' + DISPLAY_H;

    var IMMICH_XHR_MS = 40 * 1000;

    var LIVE_POOLS = {
        small: { label: '8', ahead: 8, plan: 5, pick: 3 },
        normal: { label: '20', ahead: 20, plan: 10, pick: 5 },
        large: { label: '40', ahead: 40, plan: 15, pick: 10 }
    };

    var PROVIDERS = [
        { key: 'immich', label: 'Álbum Immich', needsKey: true },
        { key: 'photos', label: 'Fotos', needsKey: false }
    ];

    function cfg() {
        var c = (window.LAUNCHER_CONFIG && window.LAUNCHER_CONFIG.liveWallpaper) || {};
        return {
            immichLink: c.immichLink || ''
        };
    }

    function shuffleOn() {
        return !!(window.Prefs && Prefs.get().wallpaper.random);
    }

    window.LiveHooks = {};

    var CACHE_KEY = 'arn0.liveWallpaper.v11';
    var SOURCE_NAMES = ['immich', 'photos'];
    var PICK_CATALOG_MAX = (typeof tizen !== 'undefined') ? 80 : 120;
    var IMMICH_STORE = 'arn0.immich.v1';

    var HISTORY_MAX = 120;
    var SEEN_MAX = 400;

    var IMMICH_PAGE = 100;

    var SOURCE_MS = 12 * 1000;
    var SOURCE_MS_WARM = 2500;
    var IMMICH_SOURCE_MS = 45 * 1000;
    var IMMICH_SOURCE_MS_WARM = 8000;

    var RETRY_MS = 5 * 60 * 1000;

    window.LiveCore = {
        cfg: cfg,
        shuffleOn: shuffleOn,
        RETRY_MS: RETRY_MS,
        PROVIDERS: PROVIDERS,
        SOURCE_MS: SOURCE_MS,
        SOURCE_MS_WARM: SOURCE_MS_WARM,
        IMMICH_SOURCE_MS: IMMICH_SOURCE_MS,
        IMMICH_SOURCE_MS_WARM: IMMICH_SOURCE_MS_WARM,
        IMMICH_PAGE: IMMICH_PAGE,
        LIVE_POOLS: LIVE_POOLS,
        HISTORY_MAX: HISTORY_MAX,
        SEEN_MAX: SEEN_MAX,
        CACHE_KEY: CACHE_KEY,
        SOURCE_NAMES: SOURCE_NAMES,
        PICK_CATALOG_MAX: PICK_CATALOG_MAX,
        IMMICH_STORE: IMMICH_STORE,
        IMMICH_XHR_MS: IMMICH_XHR_MS,
        TIMEOUT_MS: TIMEOUT_MS,
        DISPLAY_W: DISPLAY_W,
        DISPLAY_H: DISPLAY_H,
        DISPLAY_ATLEAST: DISPLAY_ATLEAST,
        dayKey: dayKey,
        todayKey: todayKey,
        daysAgoKey: daysAgoKey,
        keys: keys,
        httpError: httpError,
        xhrGet: xhrGet,
        xhrPostJson: xhrPostJson,
        preview: preview
    };
})();
