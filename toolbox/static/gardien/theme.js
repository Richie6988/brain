// Thèmes de l'univers : Nuit (le noir d'origine), Ardoise (gris-bleu sombre : une teinte posée par la classe du body,
// Nodz reste en mode sombre) et Clair (le mode clair de Nodz, ses images et ses couleurs de node, avec le chrome
// redessiné par les jetons de tokens.css). Le bouton du thème passe de l'un à l'autre dans cet ordre.
// Le choix est gardé par navigateur ; sans choix gardé, la préférence du compte (clair ou sombre) est reprise.
// L'état réel du mode clair de Nodz se lit sur le body (nz-light) : sa variable `dark` est rejouée au chargement.

import { t } from './i18n.js';
const KEY = 'gardien-theme';
const ORDER = ['night', 'slate', 'light'];
const NEXT_LABEL = { night: 'theme.slate', slate: 'theme.light', light: 'theme.night' };

export function createTheme() {
    const button = document.getElementById('darkButton');
    if (!button) return;
    let theme = null;
    try {
        theme = ORDER.includes(localStorage.getItem(KEY)) ? localStorage.getItem(KEY) : null;
    } catch { /* stockage indisponible */ }
    const chosen = theme !== null;  // choix gardé dans ce navigateur, sinon la préférence du compte
    let passing = false;  // le basculement du mode clair, laissé au gestionnaire de Nodz

    function apply() {
        document.body.classList.toggle('gardien-slate', theme === 'slate');
        const light = document.body.classList.contains('nz-light');
        if (light !== (theme === 'light')) {
            dark = !light;  // Nodz bascule d'après sa variable : on lui rend l'état réel
            passing = true;
            button.dispatchEvent(new MouseEvent('mousedown'));
            passing = false;
        }
        dark = theme !== 'light';  // la relecture du compte au chargement peut laisser `dark` désaccordé
        button.style.transform = '';  // Nodz fait pivoter toute la tuile : seul le dessin tourne, d'un tiers par thème
        button.style.setProperty('--turn', `${ORDER.indexOf(theme) * 120}deg`);
    }

    // Avant le gestionnaire de Nodz (capture). Au chargement, Nodz rejoue la préférence du compte par un mousedown
    // sans geste, sa variable `dark` posée à l'inverse : elle vaut true quand le compte préfère le clair.
    document.addEventListener('mousedown', event => {
        if (event.target !== button || passing) return;
        event.stopImmediatePropagation();
        if (event.isTrusted || event.detail > 0) {  // un geste, ou le libellé du menu Plus qui le rejoue
            theme = ORDER[(ORDER.indexOf(theme) + 1) % ORDER.length];
            try {
                localStorage.setItem(KEY, theme);
            } catch { /* stockage indisponible */ }
        } else if (!chosen) theme = dark ? 'light' : 'night';
        apply();
    }, true);
    document.addEventListener('mouseover', event => {
        if (event.target !== button) return;
        event.stopImmediatePropagation();
        window.createTooltip?.('darkButton', t(NEXT_LABEL[theme]));
    }, true);
    theme ??= 'night';
    apply();
}
