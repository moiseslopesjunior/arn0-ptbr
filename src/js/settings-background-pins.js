/*
 * Settings → Background: pinned photos, saved Live pictures and the actions on a photo (use it, keep
 * it, hide a bundled one). Entry points are exposed on window.SettingsBackgroundPins; the page itself
 * is settings-background.js.
 */
(function () {
    'use strict';

    var $ = UI.$;
    var bgState = SettingsCore.bgState;

    function renderBackground() { return SettingsBackground.render.apply(null, arguments); }

    function pinStorageLabel() {
        if (!window.Wallpaper || !Wallpaper.pinsStorageSummary) return '';
        return Wallpaper.pinsStorageSummary();
    }

    // Cancel-first confirm for discard / remove / clear. opts: { detail, onBack }.
    function confirmDanger(title, confirmLabel, onConfirm, opts) {
        opts = opts || {};
        var rows = [
            { label: 'Cancelar', kind: 'action', current: true, run: opts.onBack },
            { label: confirmLabel, kind: 'danger', run: onConfirm }
        ];
        var menuOpts = {};
        if (opts.onBack) menuOpts.onBack = opts.onBack;
        if (opts.detail) menuOpts.detail = opts.detail;
        UI.menu(title, rows, menuOpts);
    }

    function isPinnedKey(key) {
        var list = (window.Wallpaper && Wallpaper.pinsList && Wallpaper.pinsList()) || [];
        return list.some(function (pin) { return pin.key === key; });
    }

    function afterPinChange(focusKey) {
        bgState.gridMode = '';
        bgState.photosKeys = {};
        if (typeof SettingsCore.renderAtmosphere === 'function') SettingsCore.renderAtmosphere();
        renderBackground();
        if (focusKey) focusBgThumb(focusKey);
        else UI.refresh();
    }

    function removeOnePin(key) {
        if (!window.Wallpaper || !Wallpaper.removePin) return;
        UI.busy(Wallpaper.removePin(key)).then(function (ok) {
            if (!ok) {
                UI.toast('Não foi possível remover');
                return;
            }
            var sum = pinStorageLabel();
            UI.toast(sum ? 'Removida · ' + sum : 'Removida');
            afterPinChange(Prefs.get().wallpaper.photo);
        }, function () {
            UI.toast('Não foi possível remover');
        });
    }

    function hideOneBundled(key) {
        if (!window.Wallpaper || !Wallpaper.hideBundled) return;
        if (!Wallpaper.hideBundled(key)) {
            UI.toast('Mantenha pelo menos uma foto');
            return;
        }
        UI.toast('Oculta de Foto / Rotação');
        afterPinChange(Prefs.get().wallpaper.photo);
        if (typeof SettingsCore.renderAtmosphere === 'function') SettingsCore.renderAtmosphere();
    }

    function restoreBundledPhotos() {
        if (!window.Wallpaper || !Wallpaper.restoreBundled) return;
        var n = Wallpaper.hiddenBundledCount ? Wallpaper.hiddenBundledCount() : 0;
        if (!n) {
            UI.toast('Nenhuma foto inclusa oculta');
            return;
        }
        // Restore is not destructive, but still Cancel-first like other confirms.
        UI.menu('Restaurar ' + n + ' foto inclusa' + (n === 1 ? '' : 's') + '?', [
            { label: 'Cancelar', kind: 'action', current: true },
            {
                label: 'Restaurar',
                kind: 'action',
                run: function () {
                    Wallpaper.restoreBundled();
                    UI.toast('Fotos inclusas restauradas');
                    afterPinChange(Prefs.get().wallpaper.photo);
                    if (typeof SettingsCore.renderAtmosphere === 'function') SettingsCore.renderAtmosphere();
                }
            }
        ]);
    }

    function confirmRemovePin(key, opts) {
        opts = opts || {};
        confirmDanger('Remover esta foto salva?', 'Remover', function () {
            removeOnePin(key);
        }, {
            onBack: opts.onBack,
            detail: opts.detail || 'Ela será excluída de Fotos.'
        });
    }

    function confirmHideBundled(key, opts) {
        opts = opts || {};
        confirmDanger('Ocultar esta foto inclusa?', 'Ocultar', function () {
            hideOneBundled(key);
        }, {
            onBack: opts.onBack,
            detail: opts.detail || 'Você pode restaurar as fotos inclusas ocultas depois.'
        });
    }

    function confirmDiscardTemp(entry, opts) {
        opts = opts || {};
        var key = entry && entry.key;
        confirmDanger('Descartar foto temporária?', 'Descartar', function () {
            if (Wallpaper.clearTempPhoto) Wallpaper.clearTempPhoto();
            var next = Prefs.get().wallpaper.photo;
            if (key && next === key) {
                var pins = (Wallpaper.pinsList && Wallpaper.pinsList()) || [];
                var ship = (Wallpaper.bundledVisible && Wallpaper.bundledVisible()) ||
                    Wallpaper.bundled();
                next = (pins[0] && pins[0].key) || (ship[0] && ship[0].key) || next;
                Prefs.get().wallpaper.photo = next;
                Prefs.save();
                Wallpaper.apply();
            }
            UI.toast('Descartada');
            afterPinChange(Prefs.get().wallpaper.photo);
        }, {
            onBack: opts.onBack,
            detail: opts.detail || 'Ela não será salva em Fotos.'
        });
    }

    function usePhotoKey(key) {
        var p = Prefs.get().wallpaper;
        bgState.keepLivePicker = false;
        // Switching to a pin or shipped still drops the temporary Live use.
        if (p.tempPhoto && p.tempPhoto.key !== key && Wallpaper.clearTempPhoto) {
            Wallpaper.clearTempPhoto();
        }
        p.photo = key;
        p.mode = 'photo';
        Prefs.save();
        Wallpaper.apply();
        afterPinChange(key);
    }

    function useLiveNow(entry) {
        if (!Wallpaper.useTemporary) {
            UI.toast('Não foi possível usar a foto');
            return;
        }
        UI.busy(Wallpaper.useTemporary(entry)).then(function (fit) {
            if (!fit || !fit.ok) {
                UI.toast((Wallpaper.homeFitMessage && Wallpaper.homeFitMessage(fit && fit.reason)) ||
                    'Não foi possível usar a foto');
                return;
            }
            bgState.keepLivePicker = true;
            UI.toast('Usando agora (não salva)');
            afterPinChange(entry.key);
        }, function () {
            UI.toast('Não foi possível usar a foto');
        });
    }

    function saveLivePermanent(entry) {
        UI.busy(Wallpaper.pinLive(entry)).then(function (ok) {
            bgState.keepLivePicker = true;
            var sum = pinStorageLabel();
            UI.toast(ok
                ? ('Salva permanentemente' + (sum ? ' · ' + sum : ''))
                : 'Salva (somente online)');
            afterPinChange(entry.key);
        }, function (err) {
            UI.toast((err && err.homeFit && Wallpaper.homeFitMessage &&
                Wallpaper.homeFitMessage(err.homeFit.reason)) ||
                (err && err.message) ||
                'Não foi possível salvar');
        });
    }

    function livePhotoMenu(entry) {
        if (!entry) {
            UI.toast('Não foi possível usar a foto');
            return;
        }
        if (isPinnedKey(entry.key)) {
            var reopen = function () { livePhotoMenu(entry); };
            UI.menu(entry.title || 'Foto salva', [
                {
                    label: 'Usar',
                    kind: 'action',
                    run: function () { usePhotoKey(entry.key); }
                },
                {
                    label: 'Remover salvamento',
                    kind: 'danger',
                    run: function () {
                        // ◀ returns here; Back cancels the whole menu stack.
                        confirmRemovePin(entry.key, { onBack: reopen });
                    }
                },
                { label: 'Cancelar', kind: 'action' }
            ]);
            return;
        }
        UI.menu(entry.title || 'Foto', [
            {
                label: 'Usar agora',
                kind: 'action',
                run: function () { useLiveNow(entry); }
            },
            {
                label: 'Salvar permanentemente',
                kind: 'action',
                run: function () { saveLivePermanent(entry); }
            },
            { label: 'Cancelar', kind: 'action' }
        ]);
    }

    function clearSavedPins() {
        var pins = (Wallpaper.pinsList && Wallpaper.pinsList()) || [];
        if (!pins.length) {
            UI.toast('Nenhum pin salvo');
            return;
        }
        var size = pinStorageLabel();
        confirmDanger('Limpar todos os pins salvos?', 'Limpar pins', function () {
            UI.busy(Wallpaper.clearPins()).then(function () {
                var p = Prefs.get().wallpaper;
                var visible = (Wallpaper.bundledVisible && Wallpaper.bundledVisible()) ||
                    Wallpaper.bundled();
                if (visible.length) {
                    p.photo = visible[0].key;
                    Prefs.save();
                    Wallpaper.apply();
                }
                bgState.gridMode = '';
                bgState.photosKeys = {};
                UI.toast('Pins salvos limpos');
                // Atmosphere list label + Background storage note both bake size at render.
                if (typeof SettingsCore.renderAtmosphere === 'function') SettingsCore.renderAtmosphere();
                if ($('bg-settings') && !$('bg-settings').classList.contains('hidden')) {
                    if (SettingsBackground.redraw) SettingsBackground.redraw();
                    else {
                        renderBackground();
                        UI.refresh();
                    }
                } else {
                    UI.refresh();
                }
            });
        }, {
            detail: size
                ? 'Exclui toda foto salva permanentemente (' + size + ').'
                : 'Exclui toda foto salva permanentemente.'
        });
    }

    function focusBgThumb(key) {
        var photos = $('bg-photos');
        if (!photos) {
            UI.refresh();
            return;
        }
        var nodes = UI.children(photos);
        var i;
        for (i = 0; i < nodes.length; i++) {
            if (nodes[i]._item && nodes[i]._item.key === key) {
                UI.focusOn(nodes[i]);
                return;
            }
        }
        UI.refresh();
    }

    window.SettingsBackgroundPins = {
        focusBgThumb: focusBgThumb,
        pinStorageLabel: pinStorageLabel,
        isPinnedKey: isPinnedKey,
        afterPinChange: afterPinChange,
        removeOnePin: removeOnePin,
        hideOneBundled: hideOneBundled,
        confirmDanger: confirmDanger,
        confirmRemovePin: confirmRemovePin,
        confirmHideBundled: confirmHideBundled,
        confirmDiscardTemp: confirmDiscardTemp,
        restoreBundledPhotos: restoreBundledPhotos,
        usePhotoKey: usePhotoKey,
        useLiveNow: useLiveNow,
        saveLivePermanent: saveLivePermanent,
        livePhotoMenu: livePhotoMenu,
        clearSavedPins: clearSavedPins,
    };
})();
