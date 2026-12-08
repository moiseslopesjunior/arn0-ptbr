/*
 * Settings hub: one scrollable index with the original groups as section headers
 * (Home screen / Atmosphere / Samsung / Advanced), then detail pages.
 * Intermediate group pages are removed so OK opens the setting directly.
 */
(function () {
    'use strict';

    var $ = UI.$;
    var registerList = SettingsCore.registerList;
    var registerChipPage = SettingsCore.registerChipPage;
    var chipDetailHints = SettingsCore.chipDetailHints;
    var pinStorageLabel = SettingsBackground.pinStorageLabel;
    var clearSavedPins = SettingsBackground.clearSavedPins;
    var restoreBundledPhotos = SettingsBackground.restoreBundledPhotos;

    // Samsung's own home screen (Smart Hub). TV Settings uses Apps.openTvSettings()
    // (ApplicationControl → org.tizen.menu); plain launch of coba.setting shows nothing.
    var SAMSUNG_HOME = 'com.samsung.tv.csfs';

    var opening = false;
    function openSamsungHome() {
        if (opening) return;
        opening = true;
        DevLog.log('Open Samsung Home');
        UI.busy(Apps.launch(SAMSUNG_HOME)).catch(function (err) {
            DevLog.log('Samsung Home failed: ' + DevLog.errorText(err));
            UI.toast('Não foi possível abrir a Samsung Home: ' + DevLog.errorText(err));
        }).then(function () { opening = false; });
    }

    function openTvSettings() {
        if (opening) return;
        opening = true;
        DevLog.log('Open TV Settings');
        UI.busy(Apps.openTvSettings()).catch(function (err) {
            DevLog.log('TV Settings failed: ' + DevLog.errorText(err));
            UI.toast('Não foi possível abrir as Configurações da TV: ' + DevLog.errorText(err));
        }).then(function () { opening = false; });
    }

    // ---------- Hub (flat, same groups / same entries as before)

    function backgroundSummary() {
        var p = Prefs.get().wallpaper;
        if (p.mode === 'off') return 'Desligado';
        if (p.mode === 'photo') return 'Foto';
        if (p.mode === 'live') {
            if (window.LiveWallpaper && LiveWallpaper.providerLabel) {
                return 'Ao vivo · ' + LiveWallpaper.providerLabel();
            }
            return 'Ao vivo';
        }
        if (p.mode === 'rotate') return 'Foto';
        return p.mode || 'Desligado';
    }

    function screensaverSummary() {
        var p = Prefs.get().screensaver;
        if (!p.enabled) return 'Desligado';
        var delay = (Screensaver.DELAYS || []).filter(function (d) { return d.key === p.delay; })[0];
        if (!delay) {
            var custom = String(p.delay || '').match(/^custom:(\d+)$/);
            if (custom) {
                var ms = Number(custom[1]);
                var label = ms % (60 * 60 * 1000) === 0
                    ? (ms / (60 * 60 * 1000)) + (ms === 60 * 60 * 1000 ? ' hora' : ' horas')
                    : (ms % (60 * 1000) === 0
                        ? (ms / (60 * 1000)) + ' min'
                        : Math.round(ms / 1000) + ' s');
                delay = { label: label };
            }
        }
        return delay ? ('Ligado · ' + delay.label) : 'Ligado';
    }

    function musicSummary() {
        var p = Prefs.get().music;
        if (!p.enabled) return 'Desligado';
        if (p.source === 'radio') return 'Rádio';
        if (p.source === 'playlist') return p.playlistName || 'Playlist';
        return 'Navidrome';
    }

    function pinsSummary() {
        var pins = (Wallpaper.pinsList && Wallpaper.pinsList()) || [];
        if (!pins.length) return 'Nenhuma';
        return pinStorageLabel() || (pins.length + ' salvas');
    }

    function atmosphereEntries() {
        var entries = [
            { label: 'Plano de fundo', value: backgroundSummary(), run: function () { UI.show('bg'); } },
            {
                label: 'Protetor de tela',
                value: screensaverSummary(),
                run: function () { UI.show('screensaver-settings'); }
            },
            { label: 'Música', value: musicSummary(), run: function () { UI.show('music-settings'); } },
            { label: 'Limpar pins salvos', value: pinsSummary(), kind: 'action', run: clearSavedPins }
        ];
        var hidden = window.Wallpaper && Wallpaper.hiddenBundledCount
            ? Wallpaper.hiddenBundledCount() : 0;
        if (hidden) {
            entries.push({
                label: 'Restaurar fotos inclusas',
                value: String(hidden),
                kind: 'action',
                run: restoreBundledPhotos
            });
        }
        return entries;
    }

    function shelfLabel() {
        if (!window.Home) return 'Entradas';
        return { consoles: 'Entradas', quick: 'Escolhas rápidas', hidden: 'Ocultas' }[Home.shelfMode()] || 'Entradas';
    }

    function refreshHomeSettings() {
        if (SettingsCore.renderHub) SettingsCore.renderHub();
    }

    function setShelfModeMenu() {
        var current = window.Home ? Home.shelfMode() : 'consoles';
        function choose(mode) {
            Home.setShelfMode(mode);
            refreshHomeSettings();
        }
        UI.menu('Prateleira inferior', [
            { label: 'Entradas', kind: 'action', checked: current === 'consoles', run: function () { choose('consoles'); } },
            { label: 'Escolhas rápidas', kind: 'action', checked: current === 'quick', run: function () { choose('quick'); } },
            { label: 'Ocultas', kind: 'action', checked: current === 'hidden', run: function () { choose('hidden'); } }
        ]);
    }

    function quickCountLabel() {
        if (!window.Home) return '0';
        var count = Home.quickPicks().length;
        var cap = Home.quickCapacity ? Home.quickCapacity() : count;
        return count + '/' + cap;
    }

    function consoleCountLabel() {
        if (!window.Home) return '0';
        return String(Home.inputs().length);
    }

    function hubEntries() {
        // Apps and console tiles are still managed on Home; this chooses what the lower shelf shows.
        return [
            { label: 'Como o Arn0+ funciona', run: function () { UI.show('help'); } }
        ]
            .concat([{ section: 'Atmosfera' }])
            .concat(atmosphereEntries())
            .concat([{ section: 'Início' }])
            .concat([
                { label: 'Prateleira inferior', value: shelfLabel(), run: setShelfModeMenu },
                { label: 'Escolhas rápidas', value: quickCountLabel(), run: function () {
                    UI.show('quick-pick-manage');
                } },
                { label: 'Entradas', value: consoleCountLabel(), run: function () {
                    UI.show('console-manage');
                } },
                { label: 'Configurações da TV', run: openTvSettings },
                { label: 'Samsung Home', run: openSamsungHome }
            ])
            .concat([{ section: 'Preferências' }])
            .concat(SettingsAdvanced.preferenceEntries())
            .concat([{ section: 'Avançado' }])
            .concat(SettingsAdvanced.entries());
    }

    function hubHints() {
        var focus = document.querySelector('#settings .focused');
        var item = focus && focus._item;
        var ok = 'Abrir';
        if (item && (item.kind === 'action' || item.kind === 'danger')) ok = 'Executar';
        return [['OK / ▶', ok], ['◀', 'Voltar'], ['Back', 'Início']];
    }

    function bgOkLabel() {
        var focus = document.querySelector('#bg-settings .focused');
        var item = focus && focus._item;
        if (item && item.kind === 'pinLive') return 'Usar agora / Salvar';
        if (item && (item.kind === 'photoPin' || item.kind === 'photoBundled' ||
                item.kind === 'photoTemp')) {
            if (item.key === Prefs.get().wallpaper.photo) return 'Opções';
        }
        return 'Selecionar';
    }

    function musicOkLabel() {
        var focus = document.querySelector('#music-settings .focused');
        var item = focus && focus._item;
        if (!item) return 'Selecionar';
        if (item.kind === 'play') return 'Tocar';
        if (item.kind === 'pause') return 'Pausar';
        if (item.kind === 'next') return 'Próxima';
        if (item.kind === 'volume') return 'Volume';
        return 'Selecionar';
    }

    // ---------- Registration

    function init() {
        SettingsCore.renderHub = registerList('settings', hubEntries, hubHints);
        SettingsCore.renderAtmosphere = SettingsCore.renderHub;

        if (window.LiveWallpaper) {
            LiveWallpaper.onChange(SettingsBackground.onLiveChange);
        }

        registerChipPage('bg', {
            el: $('bg-settings'),
            body: $('bg-body'),
            onShow: function () {
                if (window.Wallpaper && Wallpaper.hydratePins) Wallpaper.hydratePins();
                SettingsBackground.render();
                var wp = Prefs.get().wallpaper;
                if (wp.mode === 'live') SettingsBackground.warm();
            },
            activate: SettingsBackground.activate,
            hints: chipDetailHints(bgOkLabel)
        });

        registerChipPage('appearance', {
            el: $('appearance'),
            body: $('appearance-body'),
            onShow: SettingsAppearance.render,
            activate: SettingsAppearance.activate,
            okLabel: 'Selecionar'
        });

        registerChipPage('sound-settings', {
            el: $('sound-settings'),
            body: $('sound-body'),
            onShow: SettingsSound.render,
            activate: SettingsSound.activate,
            okLabel: 'Selecionar / Visualizar'
        });

        registerChipPage('screensaver-settings', {
            el: $('screensaver-settings'),
            body: $('screensaver-body'),
            onShow: SettingsScreensaver.render,
            activate: SettingsScreensaver.activate,
            okLabel: 'Selecionar'
        });

        registerChipPage('weather-settings', {
            el: $('weather-settings'),
            body: $('weather-body'),
            onShow: SettingsWeather.render,
            activate: SettingsWeather.activate,
            okLabel: 'Selecionar'
        });

        registerChipPage('music-settings', {
            el: $('music-settings'),
            body: $('music-body'),
            onShow: SettingsMusic.show,
            activate: SettingsMusic.activate,
            hints: chipDetailHints(musicOkLabel)
        });

        if (window.SettingsMusicPickers && SettingsMusicPickers.register) {
            SettingsMusicPickers.register();
        }

        if (window.SettingsHelp && SettingsHelp.register) {
            SettingsHelp.register();
        }

        if (window.Music) {
            Music.onUpdate(function () {
                if (UI.isVisible && UI.isVisible('music-settings')) {
                    SettingsMusic.render();
                }
            });
        }

        SettingsRename.register();
    }


    window.Settings = { init: init, openSamsungHome: openSamsungHome };
})();
