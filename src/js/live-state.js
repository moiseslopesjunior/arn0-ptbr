/*
 * Mutable state for the live wallpaper (provider pool, queue, cache bookkeeping). The providers
 * and the picker read and write it through window.LiveState; nothing else should hold a copy.
 */
(function () {
    'use strict';

    window.LiveState = {
        items: [],
        seen: [],
        lastShown: {},
        fetchedDay: '',
        cachedProvider: '',
        fetching: false,
        lastFailure: 0,
        retryDelay: 5 * 60 * 1000,
        lastError: '',
        generation: 0,
        listeners: [],
        notifyTimer: null,
        saveTimer: null,
        pendingSaveProvider: '',
        planUniqueExhausted: false,
        mixOrder: [],
        immichLink: '',
        stream: undefined,
        avoidSource: '',
        cacheNeedsRewrite: false,
        pickCatalog: {},
        pickTarget: {},
        thumbWarm: {},
        // Full-size addresses that would not load on the TV, for the rest of the session.
        failedFiles: {},
    };
})();
