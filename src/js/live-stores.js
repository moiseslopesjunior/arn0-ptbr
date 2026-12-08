/*
 * Saved settings for the live wallpaper sources: the Immich share link. Each store is read and
 * written through localStorage and mirrored into the shared state in live-state.js; the modules
 * it depends on are called directly.
 */
(function () {
    'use strict';

    var IMMICH_STORE = LiveCore.IMMICH_STORE;

    function cfg() { return LiveCore.cfg.apply(null, arguments); }

    function readImmichLink() {
        try {
            var raw = JSON.parse(localStorage.getItem(IMMICH_STORE));
            if (raw && typeof raw.link === 'string') return raw.link;
        } catch (e) { /* ignore */ }
        return cfg().immichLink || '';
    }

    function resetImmichState() {
        if (!LiveState.stream) return;
        LiveState.stream.immichPage = 1;
        LiveState.stream.immichIndex = 0;
        LiveState.stream.immichBatch = null;
        LiveState.stream.immichAlbum = null;
        LiveState.stream.immichWrapped = false;
        if (LiveState.stream.queues && LiveState.stream.queues.immich) {
            LiveState.stream.queues.immich.buf = [];
            LiveState.stream.queues.immich.filling = null;
        }
    }

    function setImmichLink(link) {
        LiveState.immichLink = String(link || '').trim();
        resetImmichState();
        try {
            localStorage.setItem(IMMICH_STORE, JSON.stringify({ link: LiveState.immichLink }));
        } catch (e) {
            DevLog.log('Live wallpaper: could not save Immich link');
        }
    }

    function clearImmichLink() {
        try { localStorage.removeItem(IMMICH_STORE); } catch (e) { /* ignore */ }
        resetImmichState();
        LiveState.immichLink = readImmichLink();
    }

    window.LiveStores = {
        readImmichLink: readImmichLink,
        resetImmichState: resetImmichState,
        setImmichLink: setImmichLink,
        clearImmichLink: clearImmichLink,
    };
})();
