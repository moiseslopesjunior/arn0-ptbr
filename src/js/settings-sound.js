/*
 * Settings → Sound page (navigation sound and volume). Entry points are exposed on
 * window.SettingsSound and wired up by settings.js.
 */
(function () {
    'use strict';

    var $ = UI.$;
    var el = UI.el;
    var chip = SettingsCore.chip;
    var note = SettingsCore.note;

    function renderSound() {
        var p = Prefs.get().sound;
        var body = $('sound-body');
        body.innerHTML = '';

        var enabledBlock = el('div', 'setting-block');
        enabledBlock.appendChild(el('h2', '', 'Som'));
        var enabledChips = el('div', 'chips');
        enabledChips.appendChild(chip('Ligado', p.enabled, { kind: 'enabled', value: true }));
        enabledChips.appendChild(chip('Desligado', !p.enabled, { kind: 'enabled', value: false }));
        enabledBlock.appendChild(enabledChips);
        enabledBlock.appendChild(note('Cliques ao mover o foco ou abrir menus.'));
        body.appendChild(enabledBlock);

        var presetBlock = el('div', 'setting-block');
        presetBlock.appendChild(el('h2', '', 'Estilo'));
        var presetChips = el('div', 'chips');
        Sound.presetOptions().forEach(function (preset) {
            presetChips.appendChild(chip(preset.label, p.preset === preset.key,
                { kind: 'preset', value: preset.key }));
        });
        presetBlock.appendChild(presetChips);
        presetBlock.appendChild(note('Tom dos cliques de navegação.'));
        body.appendChild(presetBlock);

        var volumeBlock = el('div', 'setting-block');
        volumeBlock.appendChild(el('h2', '', 'Volume'));
        var volumeChips = el('div', 'chips');
        Sound.volumeOptions().forEach(function (vol) {
            volumeChips.appendChild(chip(vol.label, (p.volume || 'normal') === vol.key,
                { kind: 'volume', value: vol.key }));
        });
        volumeBlock.appendChild(volumeChips);
        volumeBlock.appendChild(note('Volume apenas dos sons da interface — não o da TV ou da Música.'));
        body.appendChild(volumeBlock);

        var previewBlock = el('div', 'setting-block');
        previewBlock.appendChild(el('h2', '', 'Experimentar'));
        var previewChips = el('div', 'chips');
        previewChips.appendChild(chip('Preview do som selecionado', false, { kind: 'preview' }));
        previewBlock.appendChild(previewChips);
        previewBlock.appendChild(note('Reproduz o estilo atual no volume atual.'));
        body.appendChild(previewBlock);
    }

    function redrawSound() {
        SettingsCore.withFocusRestore($('sound-body'), renderSound);
    }

    function activateSound(item) {
        var p = Prefs.get().sound;
        if (item.kind === 'enabled') {
            p.enabled = item.value;
            Prefs.save();
            redrawSound();
            if (p.enabled) Sound.preview();
            return;
        }
        if (item.kind === 'preset') {
            p.preset = item.value;
            Prefs.save();
            redrawSound();
            Sound.preview();
            return;
        }
        if (item.kind === 'volume') {
            p.volume = item.value;
            Prefs.save();
            redrawSound();
            Sound.preview();
            return;
        }
        if (item.kind === 'preview') Sound.preview();
    }

    window.SettingsSound = { render: renderSound, activate: activateSound };
})();
