/*
 * Pure parsing helpers for the live wallpaper providers (no state, no network). Kept apart from
 * live-wallpaper.js so they can be unit-tested under node:test. Only Immich remains as a remote
 * source; Photos (saved wallpapers) need no parsing.
 */
(function () {
    'use strict';

    // Share link as pasted: https://host[/prefix]/s/SLUG or https://host[/prefix]/share/KEY.
    function parseImmichLink(link) {
        var m = String(link || '').trim().match(/^(https?:\/\/.+?)\/(s|share)\/([A-Za-z0-9_-]+)\/?$/);
        if (!m) return null;
        return { origin: m[1], query: (m[2] === 's' ? 'slug=' : 'key=') + encodeURIComponent(m[3]) };
    }

    // Cached rows may still prefer /original — rewrite to fullsize→preview→original.
    function scrubImmichUrls(entry) {
        if (!entry || !entry.file) return entry;
        var isImmich = entry.source === 'immich' ||
            String(entry.key || '').indexOf('immich:') === 0 ||
            /\/api\/assets\//.test(String(entry.file));
        if (!isImmich) return entry;
        var file = String(entry.file);
        if (file.indexOf('/original?') < 0) return entry;
        // /api/assets/{id}/original?key=… → …/thumbnail?size=fullsize&key=…
        var fullsize = file.replace(/\/original\?/, '/thumbnail?size=fullsize&');
        var preview = fullsize.replace('size=fullsize', 'size=preview');
        var thumb = fullsize.replace('size=fullsize', 'size=thumbnail');
        entry.file = fullsize;
        entry.fileFallback = preview;
        entry.fileFallbacks = [preview, file];
        if (!entry.thumb || String(entry.thumb).indexOf('/original') >= 0) entry.thumb = thumb;
        entry.source = entry.source || 'immich';
        return entry;
    }

    function normalize(entry) {
        scrubImmichUrls(entry);
        var out = PhotoUtil.entryFields(entry, entry.title != null ? entry.title : 'Plano de fundo ao vivo');
        out.trackUrl = entry.trackUrl || '';
        out.source = entry.source || '';
        out.remote = true;
        return out;
    }

    window.LiveParsers = {
        parseImmichLink: parseImmichLink,
        scrubImmichUrls: scrubImmichUrls,
        normalize: normalize
    };
})();
