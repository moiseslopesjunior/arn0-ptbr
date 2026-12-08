/*
 * Settings → Advanced section entries (clock, look, weather, sound, refresh, reset, Lab).
 * Wired into the flat Settings hub by settings.js.
 */
(function () {
    'use strict';

    function clockSummary() {
        var p = Prefs.get().appearance;
        var clock = p.clock === '12h' ? '12 horas' : '24 horas';
        return p.showDate === false ? clock + ' · sem data' : clock;
    }

    function appearanceSummary() {
        var p = Prefs.get().appearance;
        var font = Appearance.font(p.font);
        var tiles = p.tiles === 'compact' ? 'Compacto' : 'Confortável';
        var rows = (p.tiles === 'compact' && Number(p.homeRows) === 2) ? '2 linhas' : '1 linha';
        return (font ? font.label : 'Manrope') + ' · ' + tiles + ' · ' + rows;
    }

    function weatherSummary() {
        if (window.Weather && Weather.summary) return Weather.summary();
        return 'Desligado';
    }

    function soundSummary() {
        var p = Prefs.get().sound;
        if (!p.enabled) return 'Desligado';
        var presetNames = { soft: 'Suave', warm: 'Quente', bright: 'Brilhante' };
        var preset = (p.preset || 'soft');
        preset = presetNames[preset] || (preset.charAt(0).toUpperCase() + preset.slice(1));
        return 'Ligado · ' + preset;
    }

    function advancedEntries() {
        var entries = [
            {
                label: 'Atualizar lista de apps',
                kind: 'action',
                run: function () {
                    UI.busy(Home.reloadApps()).then(function () {
                        UI.toast('Lista de apps atualizada');
                    });
                }
            }
        ];
        if (window.LAUNCHER_CONFIG.devLogUrl) {
            entries.push({
                label: 'Exportar configurações',
                kind: 'action',
                run: function () {
                    DevLog.log('Settings export', Prefs.get());
                    UI.toast('Configurações enviadas ao log do Mac');
                }
            });
        }
        entries.push({ label: 'Laboratório', run: function () { UI.show('lab'); } });
        entries.push({
            label: 'Restaure todas as configurações',
            kind: 'danger',
            run: function () {
                UI.menu('Restaurar todas as configurações?', [
                    { label: 'Cancelar', kind: 'action', current: true },
                    {
                        label: 'Restaurar tudo',
                        kind: 'danger',
                        run: function () {
                            Prefs.reset();
                            location.reload();
                        }
                    }
                ], { detail: 'Restaura os padrões. Isto não pode ser desfeito.' });
            }
        });
        return entries;
    }

    function preferenceEntries() {
        return [
            { label: 'Relógio', value: clockSummary(), run: SettingsCore.openClock },
            { label: 'Clima', value: weatherSummary(), run: function () { UI.show('weather-settings'); } },
            { label: 'Aparência', value: appearanceSummary(), run: SettingsCore.openLook },
            {
                label: 'Som de navegação',
                value: soundSummary(),
                run: function () { UI.show('sound-settings'); }
            }
        ];
    }

    window.SettingsAdvanced = { entries: advancedEntries, preferenceEntries: preferenceEntries };
})();
