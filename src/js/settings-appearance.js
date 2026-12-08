/*
 * Settings → Appearance page (clock style and look). Entry points are exposed on
 * window.SettingsAppearance and wired up by settings.js.
 */
(function () {
    'use strict';

    var $ = UI.$;
    var el = UI.el;
    var chip = SettingsCore.chip;
    var note = SettingsCore.note;

    // Same view, two entry points: Advanced → Clock; Advanced → Appearance (font / names).
    var appearanceSection = 'clock';

    function appearanceBlocks() {
        var clock = [
            {
                title: 'Relógio',
                key: 'clock',
                options: [['24h', '24 horas'], ['12h', '12 horas']]
            },
            {
                title: 'Data',
                key: 'showDate',
                note: 'Exibida sob o relógio na Home e no protetor de tela.',
                options: [[true, 'Mostrar'], [false, 'Ocultar']]
            },
            {
                title: 'Idioma da data',
                key: 'locale',
                note: 'Texto do dia da semana e do mês na linha da data.',
                options: Appearance.LOCALES.map(function (l) { return [l.key, l.label]; })
            }
        ];
        var look = [
            {
                title: 'Fonte',
                key: 'font',
                note: 'Tipografia da interface na Home e nas Configurações.',
                options: Appearance.FONTS.map(function (f) { return [f.key, f.label, f.family]; })
            },
            {
                title: 'Nomes dos apps',
                key: 'names',
                note: 'Rótulos sob os apps e as entradas na Home.',
                options: [['always', 'Sempre'], ['focused', 'Ao selecionar'], ['never', 'Nunca']]
            },
            {
                title: 'Foco',
                key: 'focus',
                note: 'Somente nos blocos da Home. Configurações e menus mantêm um destaque simples fixo.',
                options: [['both', 'Ambos'], ['scale', 'Escala'], ['ring', 'Anel']]
            },
            {
                title: 'Blocos',
                key: 'tiles',
                note: 'Confortável é maior. Compacto cabe mais na linha.',
                options: [['comfortable', 'Confortável'], ['compact', 'Compacto']]
            },
            {
                title: 'Linhas da Home',
                key: 'homeRows',
                note: 'Duas linhas exigem blocos Compactos (Confortável mantém uma linha).',
                options: [[1, 'Uma'], [2, 'Duas']]
            },
            {
                title: 'Estatísticas do sistema',
                key: 'showSystem',
                note: 'Uma única linha de texto simples no canto superior direito da Home: CPU, memória e armazenamento.',
                options: [[true, 'Mostrar'], [false, 'Ocultar']]
            }
        ];
        if (appearanceSection === 'look') return look;
        return clock;
    }

    function setAppearanceTitle() {
        var h = $('appearance') && $('appearance').querySelector('.page-head h1');
        if (h) h.textContent = appearanceSection === 'look' ? 'Aparência' : 'Relógio';
    }

    function openClock() {
        appearanceSection = 'clock';
        setAppearanceTitle();
        UI.show('appearance');
    }

    function openLook() {
        appearanceSection = 'look';
        setAppearanceTitle();
        UI.show('appearance');
    }

    function renderAppearance() {
        setAppearanceTitle();
        var p = Prefs.get().appearance;
        var body = $('appearance-body');
        body.innerHTML = '';
        appearanceBlocks().forEach(function (b) {
            var block = el('div', 'setting-block');
            block.appendChild(el('h2', '', b.title));
            var chips = el('div', 'chips');
            b.options.forEach(function (o) {
                var c = chip(o[1], p[b.key] === o[0], { key: b.key, value: o[0] });
                if (o[2]) c.style.fontFamily = o[2];
                chips.appendChild(c);
            });
            block.appendChild(chips);
            if (b.key === 'clock') {
                var tz = window.Weather && Weather.timeZone && Weather.timeZone();
                block.appendChild(note(
                    tz
                        ? ('O fuso horário segue o local do Clima (' + tz + ').')
                        : 'O fuso horário segue o local do Clima quando definido; caso contrário, o relógio da TV.'
                ));
            } else if (b.note) {
                block.appendChild(note(b.note));
            }
            body.appendChild(block);
        });
    }

    function activateAppearance(item) {
        var p = Prefs.get().appearance;
        p[item.key] = item.value;
        // Two rows is Compact-only; Comfortable always uses one row.
        if (item.key === 'tiles' && item.value === 'comfortable') p.homeRows = 1;
        if (item.key === 'homeRows' && Number(item.value) === 2) p.tiles = 'compact';
        Prefs.save();
        Appearance.apply();
        Home.updateClock();
        if (item.key === 'tiles' || item.key === 'homeRows') Home.render();
        if (item.key === 'showSystem' && Home.updateSystemStats) Home.updateSystemStats();
        SettingsCore.withFocusRestore($('appearance-body'), renderAppearance);
    }

    SettingsCore.openClock = openClock;
    SettingsCore.openLook = openLook;

    window.SettingsAppearance = { render: renderAppearance, activate: activateAppearance };
})();
