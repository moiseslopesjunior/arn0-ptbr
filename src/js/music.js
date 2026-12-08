/*
 * Ambient playback while the launcher is foreground (including screensaver):
 * custom radio streams (Your list) and/or Subsonic/Navidrome.
 * Pauses on document.hidden when another app takes over. Starts only after a user gesture.
 * SomaFM and Radio Record were cut — only Subsonic, Your list and favourites remain.
 */
(function () {
    'use strict';

    var BATCH = 20;
    var REFILL_AT = 3;
    var VOLUMES = [
        { key: 'low', label: 'Baixo', value: 0.18 },
        { key: 'med', label: 'Médio', value: 0.35 },
        { key: 'high', label: 'Alto', value: 0.55 }
    ];

    var audio = null;
    var queue = [];
    var songHistory = [];
    var HISTORY_SAVE_MAX = 50;
    var current = null;
    var fetching = false;
    var lastError = '';
    var stationFailed = '';    // shown until audio plays or another station is chosen
    var autoSkipLeft = 0;      // Next may move past failing stations this many more times
    var connectTimer = null;   // gives up on a stream that never starts playing
    var CONNECT_MS = 5000;
    var toastSkip = false;
    var radioMirror = 0;       // index into urlsFor(current station)
    var radioPlayGen = 0;      // ignore stale Audio error after a src change
    var radioUrlNow = '';      // the stream URL currently set on the element
    var listeners = [];
    // Cached playlist entries for source === 'playlist' (shuffled, cursor walks through).
    var playlistCache = { id: null, songs: [], cursor: 0 };
    // Silent stall recovery (ice streams often die without firing `error`).
    var WATCH_MS = 5000;
    var STALL_MS = 14000;
    var watchTimer = null;
    var lastProgressAt = 0;
    var lastProgressTime = -1;
    var softRestartUsed = false;
    var healing = false;

    function prefs() {
        return Prefs.get().music;
    }

    function isRadio() {
        return prefs().source === 'radio';
    }

    // Home bar / screensaver: Radio needs no server; Random/Playlist need Subsonic.
    function ready() {
        return isRadio() || !!(window.Subsonic && Subsonic.configured());
    }

    // Your list: streams the user added. Each one is a station with id 'custom:<id>'.
    function customList() {
        var list = prefs().customList;
        return Array.isArray(list) ? list : [];
    }

    function customStations() {
        return customList().map(function (c) {
            return { id: 'custom:' + c.id, title: c.title, genre: 'Sua lista', url: c.url, custom: true, credit: 'Sua lista' };
        });
    }

    function customStation(id) {
        return customStations().find(function (s) { return s.id === id; }) || null;
    }

    // The station name comes from the address, e.g. https://host/x -> host
    function titleFromUrl(url) {
        var m = String(url).match(/^https?:\/\/([^/?#]+)/i);
        return m ? m[1] : url;
    }

    function addCustomUrl(url) {
        var u = String(url || '').trim();
        if (!/^https:\/\/\S+$/i.test(u)) return null;
        var p = prefs();
        var id = String(Date.now());
        while (customList().some(function (c) { return c.id === id; })) id = String(Number(id) + 1);
        var entry = { id: id, title: titleFromUrl(u), url: u };
        p.customList = customList().concat([entry]);
        Prefs.save();
        notify();
        return entry;
    }

    function removeCustomUrl(id) {
        var p = prefs();
        var key = 'custom:' + id;
        p.customList = customList().filter(function (c) { return c.id !== id; });
        if (p.radioId === key) p.radioId = '';
        Prefs.save();
        notify();
    }

    // Before Your list existed, one custom URL was kept in radioCustomUrl. Move it into the list once.
    function migrateCustomUrl() {
        var p = prefs();
        var legacy = String(p.radioCustomUrl || '').trim();
        if (!legacy) return;
        var entry = addCustomUrl(legacy);
        p.radioCustomUrl = '';
        if (entry && p.radioId === 'custom') p.radioId = 'custom:' + entry.id;
        Prefs.save();
    }

    // No curated stations remain (SomaFM/Radio Record were cut) — only custom streams and
    // favourites/playlists from Subsonic.
    function radioStations() {
        return [];
    }

    function findStation(id) {
        if (String(id || '').indexOf('custom:') === 0) {
            var cs = customStation(id);
            if (cs) return cs;
        }
        var hit = radioStations().find(function (s) { return s.id === id; });
        return hit || null;
    }

    // Ordered candidate URLs for a station (Your list entries have a single URL).
    function urlsFor(st) {
        if (!st) return [];
        if (st.custom) {
            return st.url ? [st.url] : [];
        }
        if (st.urls && st.urls.length) return st.urls.slice();
        return [];
    }

    function shuffleInPlace(list) {
        for (var i = list.length - 1; i > 0; i--) {
            var j = Math.floor(Math.random() * (i + 1));
            var t = list[i];
            list[i] = list[j];
            list[j] = t;
        }
        return list;
    }

    function clearQueue() {
        queue = [];
        songHistory = [];
        prefs().songHistory = [];
        playlistCache = { id: null, songs: [], cursor: 0, original: [] };
    }

    function sourceLabel() {
        var p = prefs();
        if (p.source === 'radio') {
            var st = findStation(p.radioId);
            return st ? st.title : 'Rádio';
        }
        if (p.source === 'playlist' && p.playlistName) return p.playlistName;
        if (p.source === 'playlist' && p.playlistId) return 'Playlist';
        return 'Aleatório';
    }

    // Network / server name for chrome lines: "Your list - Track", "Navidrome - Track".
    function providerLabel() {
        if (isRadio()) {
            var st = findStation(prefs().radioId);
            if (!st) return 'Rádio';
            if (st.custom) return 'Sua lista';
            if (st.credit) return st.credit;
            return 'Rádio';
        }
        return 'Navidrome';
    }

    function notify() {
        listeners.forEach(function (fn) {
            try { fn(); } catch (e) { /* ignore */ }
        });
    }

    function statusText() {
        if (!ready()) {
            return 'Escolha Rádio ou configure um servidor Subsonic';
        }
        if (stationFailed) return stationFailed;
        if (lastError) return lastError;
        if (current) {
            return current.title + (current.artist ? ' · ' + current.artist : '');
        }
        if (prefs().playing) return 'Carregando…';
        return prefs().enabled ? 'Pronto' : 'Desligado';
    }

    function wantPlaying() {
        var p = prefs();
        return !!(p.enabled && p.playing && !document.hidden);
    }

    function markProgress() {
        if (!audio) return;
        var t = audio.currentTime;
        if (t !== lastProgressTime) {
            lastProgressTime = t;
            stationFailed = '';
            lastProgressAt = Date.now();
            softRestartUsed = false;
        } else if (!lastProgressAt) {
            lastProgressAt = Date.now();
        }
    }

    function startWatch() {
        if (watchTimer) return;
        watchTimer = setInterval(watchTick, WATCH_MS);
    }

    function stopWatch() {
        if (watchTimer) {
            clearInterval(watchTimer);
            watchTimer = null;
        }
    }

    function resetProgressClock() {
        lastProgressTime = audio ? audio.currentTime : -1;
        lastProgressAt = Date.now();
        softRestartUsed = false;
    }

    // Soft-restart same URL once, then mirrors / next station via onAudioError.
    function healRadio(reason) {
        if (healing || !wantPlaying() || !isRadio()) return;
        healing = true;
        var st = findStation(prefs().radioId);
        var urls = urlsFor(st);
        var gen = radioPlayGen;
        DevLog.log('Music: radio heal (' + reason + ')' +
            (softRestartUsed ? ' → mirror/next' : ' → soft restart'));
        if (!softRestartUsed && urls.length) {
            softRestartUsed = true;
            lastProgressAt = Date.now();
            var url = urls[Math.min(radioMirror, urls.length - 1)];
            playRadioUrl(st, url, false, gen);
            healing = false;
            return;
        }
        healing = false;
        lastProgressAt = Date.now();
        softRestartUsed = false;
        onAudioError(radioUrlNow);
    }

    function watchTick() {
        if (!wantPlaying()) return;
        if (!isRadio()) {
            // Subsonic: unexpected pause while prefs say playing.
            if (audio && audio.paused && current && audio.src) {
                audio.play().catch(function () { /* next via user / error */ });
            }
            return;
        }
        if (!audio || !audio.src || !current) {
            healRadio('empty');
            return;
        }
        if (audio.paused) {
            DevLog.log('Music: watchdog resume (paused while playing)');
            audio.play().catch(function () { healRadio('play-fail'); });
            return;
        }
        markProgress();
        if (!lastProgressAt) {
            lastProgressAt = Date.now();
            return;
        }
        if (Date.now() - lastProgressAt < STALL_MS) return;
        healRadio('stall');
    }

    // After a long black / idle stretch: force a progress check now.
    function kick() {
        if (!wantPlaying()) return;
        startWatch();
        watchTick();
    }

    function onAudioError(failedUrl) {
        var gen = radioPlayGen;
        lastError = 'Falha no fluxo';
        DevLog.log('Music: stream error');
        if (!isRadio()) {
            if (!toastSkip) {
                toastSkip = true;
                UI.toast('Falha no fluxo de música — pulando');
            }
            next(true);
            return;
        }
        // Stale error from a previous src — ignore.
        if (gen !== radioPlayGen) return;
        // A failure for a URL we already moved past (an old play() or error event) — ignore.
        if (failedUrl !== radioUrlNow) {
            DevLog.log('Music: ignored stale stream failure');
            return;
        }
        // This URL has failed now. Its other error events (play() rejection, error) must not count again.
        radioUrlNow = '';
        var st = findStation(prefs().radioId);
        var urls = urlsFor(st);
        radioMirror++;
        var title = st ? (st.title || 'esta emissora') : 'esta emissora';
        var action = RadioPlan.afterFailure({ mirrorIndex: radioMirror, mirrorCount: urls.length, skipLeft: autoSkipLeft });
        if (action === 'mirror') {
            DevLog.log('Music: radio try mirror ' + radioMirror + '/' + urls.length + ' for ' + (st ? st.id : ''));
            resetProgressClock();
            playRadioUrl(st, urls[radioMirror], false, gen);
            return;
        }
        // All mirrors for this station failed.
        radioMirror = 0;
        if (action === 'skip') {
            autoSkipLeft--;
            stationFailed = 'Não foi possível tocar ' + title;
            UI.toast(stationFailed + ' — tentando a próxima');
            nextRadio(true);
            return;
        }
        stopRadio('Não foi possível tocar ' + title);
    }

    function clearConnect() {
        if (connectTimer) {
            clearTimeout(connectTimer);
            connectTimer = null;
        }
    }

    function stopRadio(message) {
        stopWatch();
        clearConnect();
        autoSkipLeft = 0;
        dropCurrentAudio();
        var p = prefs();
        p.playing = false;
        Prefs.save();
        stationFailed = message;
        UI.toast(message);
        notify();
    }

    function ensureAudio() {
        if (audio) return audio;
        audio = new Audio();
        // Download ahead of the playhead while playing (engine-managed progressive buffer).
        audio.preload = 'auto';
        audio.addEventListener('ended', function () {
            if (isRadio()) stopRadio('Fluxo terminou');
            else next(true);
        });
        audio.addEventListener('error', function () { onAudioError(audio.src); });
        audio.addEventListener('timeupdate', markProgress);
        audio.addEventListener('playing', function () {
            if (!audio || !audio.src) return;
            resetProgressClock();
            if (!isRadio()) return;
            clearConnect();
            autoSkipLeft = 0;
            lastError = '';
            startWatch();
        });
        audio.addEventListener('stalled', function () {
            if (wantPlaying() && isRadio()) DevLog.log('Music: stream stalled');
        });
        audio.addEventListener('waiting', function () {
            // Buffer underrun — do not reset the stall clock; watchdog will heal if stuck.
            if (wantPlaying() && isRadio()) DevLog.log('Music: stream waiting');
        });
        applyVolume();
        return audio;
    }

    function applyVolume() {
        if (!audio) return;
        var p = prefs();
        var v = VOLUMES.find(function (o) { return o.key === p.volume; });
        audio.volume = v ? v.value : 0.35;
    }

    function playlistShuffleOn() {
        return prefs().playlistShuffle !== false;
    }

    function playlistRepeatOn() {
        return prefs().playlistRepeat !== false;
    }

    function orderPlaylistSongs(songs) {
        var list = songs.slice();
        if (playlistShuffleOn()) shuffleInPlace(list);
        return list;
    }

    function ensurePlaylistCache() {
        var p = prefs();
        var id = p.playlistId ? String(p.playlistId) : '';
        if (!id) return Promise.reject(new Error('Nenhuma playlist selecionada'));
        if (playlistCache.id === id && playlistCache.songs.length) {
            return Promise.resolve(playlistCache);
        }
        return Subsonic.getPlaylist(id).then(function (pl) {
            if (!pl.songs.length) throw new Error('A playlist está vazia');
            playlistCache = {
                id: id,
                original: pl.songs.slice(),
                songs: orderPlaylistSongs(pl.songs),
                cursor: 0
            };
            if (pl.name && p.playlistName !== pl.name) {
                p.playlistName = pl.name;
                Prefs.save();
            }
            return playlistCache;
        });
    }

    function takeFromPlaylist(n) {
        return ensurePlaylistCache().then(function (cache) {
            var out = [];
            var i;
            for (i = 0; i < n; i++) {
                if (cache.cursor >= cache.songs.length) {
                    if (!playlistRepeatOn()) break;
                    cache.songs = orderPlaylistSongs(cache.original && cache.original.length
                        ? cache.original
                        : cache.songs);
                    cache.cursor = 0;
                }
                if (cache.cursor >= cache.songs.length) break;
                out.push(cache.songs[cache.cursor++]);
            }
            return out;
        });
    }

    // Rebuild playlist order after Shuffle toggles; Repeat only affects wrap-around.
    function setPlaylistShuffle(on) {
        var p = prefs();
        p.playlistShuffle = !!on;
        Prefs.save();
        if (p.source !== 'playlist' || !p.playlistId) {
            notify();
            return;
        }
        playlistCache = { id: null, songs: [], cursor: 0, original: [] };
        if (p.playing && p.enabled) {
            queue = [];
            nextTrack(true);
        }
        notify();
    }

    function setPlaylistRepeat(on) {
        prefs().playlistRepeat = !!on;
        Prefs.save();
        notify();
    }

    function refill() {
        if (fetching || isRadio() || !Subsonic.configured()) return Promise.resolve();
        fetching = true;
        var p = prefs();
        var fetch = (p.source === 'playlist' && p.playlistId)
            ? takeFromPlaylist(BATCH)
            : Subsonic.getRandomSongs(BATCH);
        return fetch.then(function (songs) {
            fetching = false;
            lastError = '';
            songs.forEach(function (s) { queue.push(s); });
            DevLog.log('Music: queued ' + songs.length + ' from ' + sourceLabel() +
                ' (' + queue.length + ' total)');
        }).catch(function (e) {
            fetching = false;
            lastError = (e && e.message) || 'Falha ao buscar';
            DevLog.log('Music: ' + lastError);
            UI.toast('Música: ' + lastError);
        });
    }

    function dropCurrentAudio() {
        radioPlayGen++;
        current = null;
        if (audio) {
            audio.pause();
            audio.removeAttribute('src');
            audio.load();
        }
    }

    function setSource(source, playlist) {
        var p = prefs();
        if (source === 'radio') {
            p.source = 'radio';
            if (String(p.radioId || '').indexOf('custom:') === 0 && customStation(p.radioId)) {
                // A saved stream of Your list stays selected.
            } else if (!p.radioId || !radioStations().some(function (s) { return s.id === p.radioId; })) {
                p.radioId = radioStations().length ? radioStations()[0].id : '';
            }
        } else if (source === 'playlist' && playlist && playlist.id != null) {
            p.source = 'playlist';
            p.playlistId = String(playlist.id);
            p.playlistName = playlist.name || 'Playlist';
        } else {
            p.source = 'random';
            p.playlistId = null;
            p.playlistName = null;
        }
        Prefs.save();
        clearQueue();
        lastError = '';
        radioMirror = 0;
        dropCurrentAudio();
        if (p.playing && p.enabled) {
            if (p.source === 'radio') {
                var st = findStation(p.radioId);
                if (st) playStation(st, false);
            }
            // Start the Navidrome queue directly — do not call next() (Favourites Next would
            // immediately step to the following favourite).
            else nextTrack(true);
        }
        notify();
    }

    // play: start this station now (the station menu's Play). Otherwise it is only selected.
    function setRadio(id, play) {
        stationFailed = '';
        autoSkipLeft = 0;
        var st = findStation(id);
        if (!st) {
            UI.toast('Fluxo não encontrado');
            return null;
        }
        var p = prefs();
        p.source = 'radio';
        p.radioId = st.id;
        if (play) {
            p.enabled = true;
            p.playing = true;
        }
        Prefs.save();
        clearQueue();
        lastError = '';
        radioMirror = 0;
        dropCurrentAudio();
        if (play) startWatch();
        if (p.playing && p.enabled) playStation(st, false);
        notify();
        return st;
    }

    function setRadioNav(mode) {
        var modes = ['favourites', 'list'];
        prefs().radioNav = modes.indexOf(mode) >= 0 ? mode : 'all';
        Prefs.save();
        notify();
    }

    function playRadioUrl(st, url, announce, gen) {
        if (!st || !url) return;
        if (gen != null && gen !== radioPlayGen) return;
        lastError = '';
        current = {
            id: st.id,
            title: st.title,
            artist: st.custom
                ? 'Fluxo personalizado'
                : (st.genre || ''),
            album: st.genre || '',
            radio: true
        };
        var a = ensureAudio();
        a.preload = 'auto';
        // Drop previous src so a soft-restart of the same URL actually reconnects.
        try {
            a.pause();
            a.removeAttribute('src');
            a.load();
        } catch (e) { /* ignore */ }
        radioUrlNow = url;
        a.src = url;
        applyVolume();
        resetProgressClock();
        startWatch();
        clearConnect();
        connectTimer = setTimeout(function () {
            connectTimer = null;
            if (gen != null && gen !== radioPlayGen) return;
            if (!isRadio() || !wantPlaying()) return;
            DevLog.log('Music: no audio after ' + (CONNECT_MS / 1000) + 's');
            onAudioError(url);
        }, CONNECT_MS);
        var playPromise = a.play();
        if (playPromise && playPromise.catch) {
            playPromise.catch(function (e) {
                if (gen != null && gen !== radioPlayGen) return;
                // AbortError is our own pause() or src change, not a stream failure.
                if (e && e.name === 'AbortError') return;
                var msg = (e && e.message) ? e.message : String(e || '');
                DevLog.log('Music: play() failed: ' + msg);
                // Gesture / autoplay block — do not burn through mirrors.
                if (e && (e.name === 'NotAllowedError' || /not allowed|user gesture|interact/i.test(msg))) {
                    lastError = 'Reprodução bloqueada';
                    prefs().playing = false;
                    Prefs.save();
                    stopWatch();
                    notify();
                    return;
                }
                // Network / decode — try next mirror or station.
                onAudioError(url);
            });
        }
        notify();
    }

    function playStation(st, announce) {
        if (!st) return;
        var urls = urlsFor(st);
        if (!urls.length) {
            lastError = st.custom ? 'Defina um URL de fluxo' : 'Nenhum URL de fluxo';
            UI.toast(lastError);
            prefs().playing = false;
            Prefs.save();
            stopWatch();
            notify();
            return;
        }
        radioPlayGen++;
        radioMirror = 0;
        playRadioUrl(st, urls[0], announce, radioPlayGen);
    }

    // What Next steps through: 'all' = custom streams, then favourites; 'favourites' = saved
    // favourites (custom streams + playlists), in saved order.
    function navItems() {
        var p = prefs();
        var favs = Array.isArray(p.favourites) ? p.favourites : [];
        // Playlist favourites need a configured Navidrome; drop them from the Next list otherwise.
        if (!(window.Subsonic && Subsonic.configured())) {
            favs = favs.filter(function (f) { return f.type !== 'playlist'; });
        }
        return RadioPlan.navList({
            mode: p.radioNav,
            stations: radioStations(),
            customs: customStations(),
            favourites: favs
        });
    }

    // Key used to find the current place in a Next list (radio id, or playlist:…).
    function currentNavKey() {
        var p = prefs();
        if (p.source === 'playlist' && p.playlistId) return 'playlist:' + String(p.playlistId);
        return p.radioId;
    }

    function nextRadio(auto, user, skips) {
        if (!auto) stationFailed = '';
        if (user) autoSkipLeft = RadioPlan.skipBudget(navItems().length, true);
        var p = prefs();
        if (!p.enabled) {
            p.enabled = true;
        }
        p.playing = true;
        Prefs.save();

        var list = navItems();
        if (!list.length) {
            lastError = p.radioNav === 'favourites' ? 'Nenhuma favorita ainda' : 'Nenhuma emissora';
            p.playing = false;
            Prefs.save();
            notify();
            return;
        }
        // Play keeps the selected item. Only Next (or skipping a channel with no streams) moves on.
        var item = list[(auto || user) ? RadioPlan.nextIndex(list, currentNavKey()) : RadioPlan.indexOf(list, currentNavKey())];
        if (item.playlist) {
            playNavItem(item);
            return;
        }
        if (item.station) {
            p.source = 'radio';
            p.radioId = item.station.id;
            Prefs.save();
            radioMirror = 0;
            resetProgressClock();
            playStation(item.station, !auto);
            return;
        }
    }

    function playSong(song, announce) {
        if (current && current !== song) {
            songHistory.push(current);
            if (songHistory.length > HISTORY_SAVE_MAX) songHistory.shift();
            prefs().songHistory = songHistory.slice();
            Prefs.save();
        }
        current = song;
        var a = ensureAudio();
        a.preload = 'auto';
        a.src = Subsonic.streamUrl(song.id);
        applyVolume();
        // Start immediately; the engine keeps buffering ahead while it plays.
        var playPromise = a.play();
        if (playPromise && playPromise.catch) {
            playPromise.catch(function (e) {
                lastError = 'Reprodução bloqueada';
                DevLog.log('Music: play() failed: ' + (e && e.message ? e.message : e));
                prefs().playing = false;
                Prefs.save();
                notify();
            });
        }
        notify();
        if (queue.length < REFILL_AT) refill();
    }

    // Advance the Navidrome song queue (Random / Playlist). Not used for Favourites Next.
    function nextTrack(auto) {
        if (!Subsonic.configured()) return;
        var p = prefs();
        if (!p.enabled) {
            p.enabled = true;
            Prefs.save();
        }
        p.playing = true;
        Prefs.save();
        if (!queue.length) {
            var wait = auto ? refill() : UI.busy(refill());
            wait.then(function () {
                if (queue.length) nextTrack(auto);
                else if (prefs().source === 'playlist' && !playlistRepeatOn()) {
                    pause();
                    UI.toast('Playlist terminada');
                } else {
                    notify();
                }
            });
            return;
        }
        playSong(queue.shift(), !auto);
    }

    function next(auto, user) {
        if (!ready()) return;
        // Favourites Next walks stations ↔ playlists only while Radio is playing.
        // Inside a playlist/random queue, Next (and track end) advances songs — not the radio list.
        if (isRadio()) {
            nextRadio(auto, user);
            return;
        }
        nextTrack(auto);
    }

    // Navidrome: back to the track played before this one; the current one goes back in the queue.
    function prevSong() {
        var p = prefs();
        if (!songHistory.length) {
            UI.toast('Nenhuma faixa anterior');
            return;
        }
        var song = songHistory.pop();
        prefs().songHistory = songHistory.slice();
        var cur = current;
        current = null;
        if (cur) queue.unshift(cur);
        p.enabled = true;
        p.playing = true;
        Prefs.save();
        playSong(song, true);
    }

    function play() {
        if (!ready()) {
            UI.toast('Escolha Rádio ou configure um servidor Subsonic');
            return;
        }
        if (!isRadio() && !Subsonic.configured()) {
            UI.toast('Defina servidor, usuário e senha nas Configurações de Música');
            return;
        }
        var p = prefs();
        p.enabled = true;
        p.playing = true;
        Prefs.save();
        toastSkip = false;
        lastError = '';
        startWatch();
        if (current && audio && audio.src && audio.paused && !audio.ended) {
            applyVolume();
            resetProgressClock();
            audio.play().catch(function () { next(false); });
            notify();
            return;
        }
        next(false);
    }

    function pause() {
        var p = prefs();
        p.playing = false;
        Prefs.save();
        stopWatch();
        clearConnect();
        if (audio) audio.pause();
        notify();
    }

    function toggle() {
        if (isPlaying()) pause();
        else play();
    }

    function barVisible() {
        var bar = document.getElementById('music-bar');
        return !!(bar && !bar.classList.contains('hidden'));
    }

    /*
     * Long title/artist: scroll a few times, then freeze (ellipsis). Infinite only while the
     * play/next controls are focused (see showFull) — idle infinite scroll was ~40% CPU here.
     */
    // A re-draw with the same text keeps the scroll; only new text (or force) starts it again.
    function fillMarquee(el, text, animate, opts) {
        if (!el) return;
        opts = opts || {};
        var loop = !!opts.loop;
        var force = !!opts.force;
        var key = (animate ? (loop ? 'loop|' : 'scroll|') : 'static|') + (text || '');
        if (!force && el.getAttribute('data-marquee') === key) return;
        el.classList.remove('scroll', 'marquee-loop');
        el.innerHTML = '';
        if (!text) {
            el.setAttribute('data-marquee', key);
            return;
        }
        if (!animate) {
            el.textContent = text;
            el.setAttribute('data-marquee', key);
            return;
        }
        var track = document.createElement('div');
        track.className = 'marquee-track';
        var span = document.createElement('span');
        span.textContent = text;
        track.appendChild(span);
        el.appendChild(track);
        // Two frames: first paint after un-hiding (screensaver) needs a real clientWidth.
        requestAnimationFrame(function () {
            requestAnimationFrame(function () {
                if (!el.contains(track)) return;
                if (track.scrollWidth <= el.clientWidth + 1) {
                    el.textContent = text;
                    el.setAttribute('data-marquee', key);
                    return;
                }
                var copy = span.cloneNode(true);
                copy.setAttribute('aria-hidden', 'true');
                track.appendChild(copy);
                if (!loop) {
                    function freeze() {
                        track.removeEventListener('animationend', freeze);
                        if (!el.contains(track)) return;
                        // Still focused on play/next — keep going instead of freezing.
                        var bar = document.getElementById('music-bar');
                        if (bar && bar.classList.contains('marquee-hold')) {
                            el.classList.add('marquee-loop');
                            return;
                        }
                        el.classList.remove('scroll');
                        el.textContent = text;
                    }
                    track.addEventListener('animationend', freeze);
                } else {
                    el.classList.add('marquee-loop');
                }
                el.classList.add('scroll');
                el.setAttribute('data-marquee', key);
            });
        });
    }

    // While prev/play/next is focused: keep title/artist scrolling so a long line can be read.
    // Only (re)starts when first entering the music controls — not when moving between them.
    function showFull() {
        var bar = document.getElementById('music-bar');
        if (!bar) return;
        var already = bar.classList.contains('marquee-hold');
        bar.classList.add('marquee-hold');
        if (!current || already) return;
        var title = document.getElementById('music-now-title');
        var artist = document.getElementById('music-now-artist');
        fillMarquee(title, current.title, true, { force: true, loop: true });
        fillMarquee(artist, current.artist || current.album || '', true, { force: true, loop: true });
    }

    // Left play/next — drop infinite scroll and restore the usual few-pass marquee.
    function releaseFull() {
        var bar = document.getElementById('music-bar');
        if (!bar || !bar.classList.contains('marquee-hold')) return;
        bar.classList.remove('marquee-hold');
        var title = document.getElementById('music-now-title');
        var artist = document.getElementById('music-now-artist');
        if (title) title.removeAttribute('data-marquee');
        if (artist) artist.removeAttribute('data-marquee');
        renderBar();
    }

    function renderBar() {
        var bar = document.getElementById('music-bar');
        var sep = document.getElementById('home-music-sep');
        var clock = document.querySelector('#home .clock');
        if (!bar) return;
        var show = ready();
        var weatherOn = !!(clock && clock.classList.contains('with-weather'));
        bar.classList.toggle('hidden', !show);
        if (sep) sep.classList.toggle('hidden', !(show && weatherOn));
        if (clock) clock.classList.toggle('with-music', show);
        if (!show) return;

        var title = document.getElementById('music-now-title');
        var artist = document.getElementById('music-now-artist');
        var playIcon = bar.querySelector('.music-icon-play');
        var pauseIcon = bar.querySelector('.music-icon-pause');
        var playing = isPlaying();
        // Scroll on track change / when a song is shown; stops after 3 loops.
        if (stationFailed) {
            fillMarquee(title, stationFailed, false);
            fillMarquee(artist, '', false);
        } else if (current) {
            fillMarquee(title, current.title, true);
            fillMarquee(artist, current.artist || current.album || '', true);
        } else if (lastError) {
            fillMarquee(title, lastError, false);
            fillMarquee(artist, 'Música', false);
        } else {
            fillMarquee(title, 'Nada tocando', false);
            fillMarquee(artist, isRadio() ? 'Rádio' : '', false);
        }
        if (playIcon) playIcon.classList.toggle('hidden', playing);
        if (pauseIcon) pauseIcon.classList.toggle('hidden', !playing);
    }

    function stop() {
        pause();
        current = null;
        if (audio) {
            audio.removeAttribute('src');
            audio.load();
        }
        notify();
    }

    function setEnabled(on) {
        var p = prefs();
        p.enabled = !!on;
        if (!on) {
            p.playing = false;
            stopWatch();
            if (audio) audio.pause();
        }
        Prefs.save();
        notify();
    }

    function setVolume(key) {
        prefs().volume = key;
        Prefs.save();
        applyVolume();
        notify();
    }

    function isPlaying() {
        return !!(audio && !audio.paused && !audio.ended && current);
    }

    // Lab checks for the radio: Your list, favourites and what Next will play.
    function labActions() {
        return [
            { label: 'Rádio: mostrar lista da Próxima', run: function () {
                var items = navItems();
                DevLog.log('Radio: Next (' + prefs().radioNav + ') has ' + items.length + ' stations; playing ' + prefs().radioId);
                items.slice(0, 12).forEach(function (it) { DevLog.log('  ' + it.key); });
            } },
            { label: 'Rádio: mostrar Sua lista', run: function () {
                DevLog.log('Radio: Your list has ' + customList().length + ' streams');
                customList().forEach(function (c) { DevLog.log('  ' + c.title + ' ' + c.url); });
            } },
            { label: 'Rádio: mostrar favoritas', run: function () {
                var favs = Array.isArray(prefs().favourites) ? prefs().favourites : [];
                DevLog.log('Radio: ' + favs.length + ' favourites');
                favs.forEach(function (f) { DevLog.log('  ' + f.type + ' ' + f.id + ' ' + (f.title || '')); });
            } }
        ];
    }

    function summary() {
        if (!ready()) return 'Rádio ou servidor';
        var p = prefs();
        var src = sourceLabel();
        if (!p.enabled) return 'Desligado · ' + src;
        if (isPlaying() && current) return current.title;
        return (p.playing ? 'Tocando' : 'Ligado · pausado') + ' · ' + src;
    }

    function onVisibility() {
        if (document.hidden) {
            if (audio && !audio.paused) audio.pause();
            return;
        }
        // Back in the launcher: resume only if the user left music in a playing state.
        if (prefs().enabled && prefs().playing && current && audio && audio.src) {
            resetProgressClock();
            startWatch();
            audio.play().catch(function () { kick(); });
        }
    }

    function init() {
        songHistory = Array.isArray(prefs().songHistory) ? prefs().songHistory.slice(-HISTORY_SAVE_MAX) : [];
        document.addEventListener('visibilitychange', onVisibility);
        migrateCustomUrl();
        applyVolume();
        // Resume the station that was playing when the app closed. If the TV refuses audio until a
        // key is pressed, playback stops and shows Play (see the play() error handler).
        if (prefs().playing && prefs().enabled) {
            setTimeout(function () {
                if (!(prefs().playing && prefs().enabled)) return;
                if (prefs().source === 'radio') {
                    var st = findStation(prefs().radioId);
                    if (st) playStation(st, false);
                } else next(true);
            }, 1500);
        }
        var prevBtn = document.getElementById('music-btn-prev');
        var playBtn = document.getElementById('music-btn-play');
        var nextBtn = document.getElementById('music-btn-next');
        if (prevBtn) prevBtn._item = { kind: 'music', action: 'prev' };
        if (playBtn) playBtn._item = { kind: 'music', action: 'toggle' };
        if (nextBtn) nextBtn._item = { kind: 'music', action: 'next' };
        listeners.push(renderBar);
        renderBar();
    }

    // Quick menu and remote: previous radio station, favourite the current one, next provider.
    function prev() {
        if (!ready()) return;
        if (!isRadio()) {
            prevSong();
            return;
        }
        var list = navItems();
        if (!list.length) return;
        var i = RadioPlan.indexOf(list, prefs().radioId);
        playNavItem(list[(i - 1 + list.length) % list.length]);
    }

    // Plays one entry of the Next list (custom station or Navidrome playlist).
    function playNavItem(item) {
        if (item.playlist) {
            var pp = prefs();
            pp.enabled = true;
            pp.playing = true;
            Prefs.save();
            setSource('playlist', { id: item.playlist.id, name: item.playlist.name });
            return;
        }
        if (item.station) {
            var p = prefs();
            // Same as Settings → Radio: leave Navidrome / playlist when a radio list is chosen.
            p.source = 'radio';
            p.radioId = item.station.id;
            p.enabled = true;
            p.playing = true;
            Prefs.save();
            radioMirror = 0;
            resetProgressClock();
            playStation(item.station, true);
            return;
        }
    }

    // The current station or playlist as a favourite entry, or null when it cannot be saved.
    function currentFavouriteEntry() {
        var p = prefs();
        if (p.source === 'playlist' && p.playlistId) {
            return {
                type: 'playlist',
                id: String(p.playlistId),
                title: p.playlistName || 'Playlist'
            };
        }
        if (!isRadio()) return null;
        var st = findStation(p.radioId);
        if (!st || !st.id) return null;
        var type = st.custom ? 'custom' : 'station';
        return { type: type, id: st.id, title: st.title, genre: st.genre || (st.custom ? 'Sua lista' : '') };
    }

    function favouriteIndex(list, entry) {
        var want = String(entry.id);
        return list.findIndex(function (x) { return x.type === entry.type && String(x.id) === want; });
    }

    function isCurrentFavourite() {
        var entry = currentFavouriteEntry();
        if (!entry) return false;
        return favouriteIndex(Array.isArray(prefs().favourites) ? prefs().favourites : [], entry) >= 0;
    }

    // Toggles the current station in favourites. Returns true when added, false when removed,
    // null when there is no station to save.
    function favouriteCurrent() {
        var entry = currentFavouriteEntry();
        if (!entry) return null;
        var p = prefs();
        var list = Array.isArray(p.favourites) ? p.favourites : [];
        var i = favouriteIndex(list, entry);
        if (i >= 0) list.splice(i, 1);
        else list.push(entry);
        p.favourites = list;
        Prefs.save();
        return i < 0;
    }

    var RADIO_PROVIDER_LABEL = { custom: 'Sua lista', favourites: 'Favoritas' };

    // Radio entries for the Settings-style lists: Your list, Favourites.
    // Only entries that have something to play are listed.
    function radioProviderList() {
        var out = [];
        if (customStations().length) out.push({ key: 'custom', label: RADIO_PROVIDER_LABEL.custom });
        if (favouriteEntries().length) out.push({ key: 'favourites', label: RADIO_PROVIDER_LABEL.favourites });
        return out;
    }

    // Saved favourites (your streams and playlists), in the order they were saved.
    function favouriteEntries() {
        var list = Array.isArray(prefs().favourites) ? prefs().favourites : [];
        return list.filter(function (f) { return f && (f.type === 'custom' || f.type === 'playlist' || f.type === 'station'); });
    }

    // The radio list choices, shared by Settings and the screen saver menu: All channels, then each
    // provider that has something to play. Each one has the nav mode the radio plan uses.
    function navForProvider(key) {
        return key === 'custom' ? 'list' : key;
    }

    function radioNavOptions() {
        return [{ nav: 'all', label: 'Todos os canais' }].concat(radioProviderList().map(function (x) {
            return { nav: navForProvider(x.key), label: x.label };
        }));
    }

    function currentRadioNav() {
        return prefs().radioNav || 'all';
    }

    // Sets the list Next and Previous use, switches Music to Radio (shared with Settings), and
    // starts the first entry of that list.
    function selectRadioNav(nav) {
        setRadioNav(nav);
        var p = prefs();
        if (p.source !== 'radio') {
            p.source = 'radio';
            Prefs.save();
            notify();
        }
        var list = navItems();
        if (!list.length) return false;
        playNavItem(list[0]);
        return true;
    }

    window.Music = {
        VOLUMES: VOLUMES,
        STATIONS: [],
        radioStations: radioStations,
        init: init,
        ready: ready,
        play: play,
        pause: pause,
        toggle: toggle,
        stop: stop,
        next: function () { next(false, true); },
        prev: prev,
        favouriteCurrent: favouriteCurrent,
        isCurrentFavourite: isCurrentFavourite,
        radioProviderList: radioProviderList,
        radioNavOptions: radioNavOptions,
        currentRadioNav: currentRadioNav,
        selectRadioNav: selectRadioNav,
        isRadio: isRadio,
        setEnabled: setEnabled,
        setVolume: setVolume,
        setSource: setSource,
        setPlaylistShuffle: setPlaylistShuffle,
        setPlaylistRepeat: setPlaylistRepeat,
        setRadio: setRadio,
        setRadioNav: setRadioNav,
        customList: customList,
        customStations: customStations,
        addCustomUrl: addCustomUrl,
        removeCustomUrl: removeCustomUrl,
        sourceLabel: sourceLabel,
        providerLabel: providerLabel,
        clearQueue: clearQueue,
        isPlaying: isPlaying,
        current: function () { return current; },
        statusText: statusText,
        summary: summary,
        actions: labActions,
        renderBar: renderBar,
        showFull: showFull,
        releaseFull: releaseFull,
        fillMarquee: fillMarquee,
        barVisible: barVisible,
        kick: kick,
        onUpdate: function (fn) { listeners.push(fn); }
    };
})();
