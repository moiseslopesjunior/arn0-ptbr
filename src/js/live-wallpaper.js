/*
 * Live wallpapers: Immich shared album (and the saved-photos pool, Photos).
 *
 * Metadata only in localStorage (url, title, credit, date key) — never image bytes.
 *
 * First photo shows as soon as a source returns; an upcoming playlist fills in the
 * background. Image bytes still load only when a photo's turn arrives. History, plan,
 * offsets, queues, and a seen-key ring persist in localStorage.
 *
 * Immich share link: Settings → Background (saved on the TV). liveWallpaper.immichLink
 * in config.local.js is used as a fallback when nothing has been saved. Stored separately
 * so Advanced → Export does not dump it.
 *
 * Browser preview (`npm run preview`) routes API calls through /api/live/* so Chrome
 * CORS does not block fetches; on the TV the real endpoints are used directly (as before).
 */
(function () {
    'use strict';

    var notify = LiveEvents.notify;

    var cfg = LiveCore.cfg;
    var shuffleOn = LiveCore.shuffleOn;
    LiveHooks.notify = notify;
    LiveHooks.shuffleOn = shuffleOn;

    var resetPool = LiveQueue.resetPool;
    var emptyQueues = LiveQueue.emptyQueues;
    var clearCache = LiveQueue.clearCache;
    var rebuildPlan = LiveQueue.rebuildPlan;
    var loadOffsets = LiveQueue.loadOffsets;
    var nextOffset = LiveFill.nextOffset;
    var upcoming = LiveQueue.upcoming;
    var planCount = LiveQueue.planCount;
    var ensureOnDemand = LiveQueue.ensureOnDemand;
    var backgroundFill = LiveQueue.backgroundFill;
    var warmSources = LiveFill.warmSources;
    var padFromKnown = LiveFill.padFromKnown;
    var waitForPickCount = LiveFill.waitForPickCount;

    var markSeen = LiveHistory.markSeen;
    var forgetSeenEntries = LiveHistory.forgetSeenEntries;
    var remember = LiveHistory.remember;
    var entryMatchesSource = LiveHistory.entryMatchesSource;
    var trim = LiveHistory.trim;
    LiveHooks.emptyQueues = emptyQueues;
    LiveHooks.notify = notify;

    var selectLiveProvider = LiveRoster.selectLiveProvider;
    var setSoloProvider = LiveRoster.setSoloProvider;
    var syncLiveProvider = LiveRoster.syncLiveProvider;
    var switchProvider = LiveRoster.switchProvider;
    var resetStream = LiveRoster.resetStream;
    var PROVIDERS = LiveCore.PROVIDERS;
    var mixSourceOn = LiveRoster.mixSourceOn;
    var immichConfigured = LiveRoster.immichConfigured;
    var provider = LiveRoster.provider;
    var providerMeta = LiveRoster.providerMeta;
    var providerLabelFor = LiveRoster.providerLabelFor;
    var mixSourceLabels = LiveRoster.mixSourceLabels;
    var switchableProviders = LiveRoster.switchableProviders;
    var mixModeOn = LiveRoster.mixModeOn;
    var needsSetup = LiveRoster.needsSetup;
    var deriveLiveProvider = LiveRoster.deriveLiveProvider;
    var migrateLiveMultiSelect = LiveRoster.migrateLiveMultiSelect;
    LiveHooks.cfg = cfg;

    var readImmichLink = LiveStores.readImmichLink;
    var setImmichLink = LiveStores.setImmichLink;
    var clearImmichLink = LiveStores.clearImmichLink;
    LiveHooks.backgroundFill = backgroundFill;
    LiveHooks.cfg = cfg;
    LiveHooks.ensureOnDemand = ensureOnDemand;
    LiveHooks.needsSetup = needsSetup;
    LiveHooks.provider = provider;
    LiveHooks.providerMeta = providerMeta;
    LiveHooks.resetPool = resetPool;

    var ensureDaily = LiveQueue.ensureDaily;
    LiveHooks.notify = notify;
    LiveHooks.provider = provider;
    LiveHooks.providerMeta = providerMeta;
    LiveHooks.remember = remember;

    var showEntry = LiveQueue.showEntry;
    var takeNext = LiveQueue.takeNext;
    LiveHooks.provider = provider;
    LiveHooks.warmSources = warmSources;

    LiveHooks.markSeen = markSeen;

    LiveHooks.forgetSeenEntries = forgetSeenEntries;
    LiveHooks.notify = notify;
    LiveHooks.padFromKnown = padFromKnown;
    LiveHooks.provider = provider;

    LiveHooks.nextOffset = nextOffset;

    LiveHooks.provider = provider;

    var sourceAhead = LivePool.sourceAhead;
    var planSize = LivePool.planSize;
    var pickBatch = LivePool.pickBatch;
    var effectiveAhead = LivePool.effectiveAhead;
    var LIVE_POOLS = LiveCore.LIVE_POOLS;
    LiveHooks.entryMatchesSource = entryMatchesSource;

    LiveHooks.provider = provider;

    var reshuffleMixOrder = LivePool.reshuffleMixOrder;
    var orderedMixKeys = LivePool.orderedMixKeys;
    var readyMixKeys = LivePool.readyMixKeys;
    var preloadPickThumbs = LiveSources.picker.preloadPickThumbs;
    var rememberPick = LiveSources.picker.rememberPick;
    var list = LiveSources.picker.list;
    var find = LiveSources.picker.find;
    var pickList = LiveSources.picker.pickList;
    var providerPreview = LiveSources.picker.providerPreview;
    var warmForPicker = LiveSources.picker.warmForPicker;
    var loadMorePicks = LiveSources.picker.loadMorePicks;
    var status = LiveSources.picker.status;

    var loadCache = LiveSources.cache.loadCache;
    var flushSaveCache = LiveSources.cache.flushSaveCache;
    var saveCache = LiveSources.cache.saveCache;
    // Hooks for live-source-*.js and live-cache.js.
    LiveHooks.backgroundFill = backgroundFill;
    LiveHooks.cfg = cfg;
    LiveHooks.loadOffsets = loadOffsets;
    LiveHooks.markSeen = markSeen;
    LiveHooks.needsSetup = needsSetup;
    LiveHooks.notify = notify;
    LiveHooks.pickBatch = pickBatch;
    LiveHooks.provider = provider;
    LiveHooks.rememberPick = rememberPick;
    LiveHooks.resetPool = resetPool;
    LiveHooks.saveCache = saveCache;
    LiveHooks.sourceAhead = sourceAhead;
    LiveHooks.waitForPickCount = waitForPickCount;
    LiveRoster.configure({
        emptyQueues: emptyQueues
    });

    // Planned upcoming + display history + long seen ring (dedup across days/restarts).
    // Prefs.wallpaper.livePool → how many entries each source queue / plan aims for.

    // Day/page cursors advance in order; span is only a soft upper bound for docs/wrap.

    // Ring of { key, file } recently used — larger than history so days do not loop the same set.
    // Bumped whenever the pool is reset, so in-flight fetches for an old source are discarded.
    // Plan fill (no reuse) hit the unique pool ceiling — do not retry until a slot is consumed.

    // Coalesce UI refresh storms from queue/plan fills (Home/Settings listeners).

    resetStream();

    // True when loadCache dropped mis-tagged / oversize entries — rewrite later, not on the boot path.

    // Lasting catalog for Choose as static — queues are drained into the plan, so the
    // picker must not rely on buf.length alone. Also accumulates days past the API window.
    // Per-source how many catalog entries the picker should fetch/show (starts at pickBatch()).
    // Keep Image() handles so the HTTP cache stays warm for the Settings grid.

    /* ---------- Immich (shared album link) ---------- */

    var normalize = LiveParsers.normalize;

    /* ---------- On-demand (one photo at a time) ---------- */

    /* ---------- Daily refresh ---------- */

    LiveState.immichLink = readImmichLink();
    migrateLiveMultiSelect();
    syncLiveProvider();
    loadCache();
    trim();
    // Picks already restored in loadCache; seed from queues/items only when the picker opens.
    // Defer scrub rewrite so boot is not blocked on a large localStorage stringify.
    if (LiveState.cacheNeedsRewrite && LiveState.items.length) {
        setTimeout(function () { saveCache(LiveState.cachedProvider || provider(), true); }, 2500);
    }
    // Flush debounced cache if the page is leaving (TV app hide / preview refresh).
    window.addEventListener('pagehide', function () {
        if (LiveState.saveTimer) {
            clearTimeout(LiveState.saveTimer);
            LiveState.saveTimer = null;
            flushSaveCache();
        }
    });

    // Lab checks for photos: the addresses that would not load, and clearing them to try again.
    function photoActions() {
        return [
            { label: 'Fotos: listar endereços que não carregam', run: function () {
                var keys = Object.keys(LiveState.failedFiles);
                DevLog.log('Photos: ' + keys.length + ' addresses will not load');
                keys.forEach(function (k) { DevLog.log('  ' + k); });
            } },
            { label: 'Fotos: esquecê-los e tentar de novo', run: function () {
                var n = Object.keys(LiveState.failedFiles).length;
                LiveState.failedFiles = {};
                DevLog.log('Photos: forgot ' + n + ' addresses');
            } }
        ];
    }

    window.LiveWallpaper = {
        PROVIDERS: PROVIDERS,
        actions: photoActions,
        list: list,
        pickList: pickList,
        providerPreview: providerPreview,
        warmProviderPreview: function (key) {
            if (!key || !LiveRoster.sourceConfigured(key)) {
                return Promise.resolve(null);
            }
            var existing = providerPreview(key);
            if (existing) return Promise.resolve(existing);
            return LiveFill.fillSourceQueue(key, 2).then(function () {
                notify();
                return providerPreview(key);
            }, function (e) {
                DevLog.log('Quick pick: ' + key + ' warm failed — ' + (e && e.message || e));
                return null;
            });
        },
        warmForPicker: warmForPicker,
        loadMorePicks: loadMorePicks,
        pickBatch: pickBatch,
        planSize: planSize,
        effectiveAhead: effectiveAhead,
        LIVE_POOLS: LIVE_POOLS,
        preloadPickThumbs: preloadPickThumbs,
        find: find,
        ensureDaily: ensureDaily,
        clearCache: clearCache,
        switchProvider: switchProvider,
        rebuildPlan: rebuildPlan,
        fetchedDay: function () { return LiveState.fetchedDay; },
        provider: provider,
        providerLabel: function () { return providerMeta().label; },
        takeNext: takeNext,
        showPick: function (entry) {
            if (!entry || !entry.key || !entry.file) return null;
            return showEntry(normalize(entry));
        },
        upcoming: upcoming,
        planCount: planCount,
        mixSources: mixSourceLabels,
        freeSourceKeys: LiveRoster.freeSourceKeys,
        readyMixKeys: readyMixKeys,
        orderedMixKeys: orderedMixKeys,
        reshuffleMixOrder: reshuffleMixOrder,
        switchableProviders: switchableProviders,
        selectLiveProvider: selectLiveProvider,
        providerLabelFor: providerLabelFor,
        enabledSourceKeys: LiveRoster.enabledSourceKeys,
        mixSourceOn: mixSourceOn,
        setMixSource: LiveRoster.setMixSource,
        setMixMode: LiveRoster.setMixMode,
        setSoloProvider: setSoloProvider,
        mixModeOn: mixModeOn,
        deriveLiveProvider: deriveLiveProvider,
        syncLiveProvider: syncLiveProvider,
        status: status,
        needsSetup: needsSetup,
        onChange: function (fn) { LiveState.listeners.push(fn); },
        immichConfigured: immichConfigured,
        setImmichLink: setImmichLink,
        clearImmichLink: clearImmichLink,
        immichSummary: function () {
            return immichConfigured() ? 'Link de compartilhamento definido' : 'Definir link de compartilhamento';
        }
    };
})();
