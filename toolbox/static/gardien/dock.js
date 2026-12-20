// Dock : quatre groupes séparés (créer et outils · dimension et recherche · partager · compte), et un menu « Plus »
// pour les réglages rares (son, effets sonores, thème, plein écran, nouvelle origine). Un bouton ajouté au dock n'en
// change pas la largeur : il entre dans ce menu, ou un bouton rare y entre à sa place (la forme des nouveaux nodes a
// pris celle de la nouvelle origine). Les boutons déplacés gardent leur id, donc leurs icônes et les gestionnaires de Nodz.
// Le nom de la dimension, coupé au-delà de 160 px, reste lisible entier au survol (title).

import { t } from './i18n.js';

const RARE = ['soundButton', 'sfxButton', 'darkButton', 'fullscreenButton', 'flagButton'];
const GROUPS_AFTER = ['originButton', 'gardien-context-button', 'notificationButton'];  // un séparateur après chacun

export function createDock() {
    const dock = document.getElementById('button-container');
    if (!dock) return;
    const sep = () => Object.assign(document.createElement('span'), { className: 'nz-sep', ariaHidden: 'true' });
    GROUPS_AFTER.forEach(id => document.getElementById(id)?.after(sep()));

    const more = Object.assign(document.createElement('button'), { type: 'button', className: 'menuBtn', id: 'moreButton', title: t('dock.more') });
    more.setAttribute('aria-label', t('dock.more'));
    more.setAttribute('aria-haspopup', 'true');
    more.setAttribute('aria-expanded', 'false');
    document.getElementById('profileButton')?.before(more);

    const menu = Object.assign(document.createElement('div'), { id: 'gardien-more', className: 'nz-panel', hidden: true });
    menu.setAttribute('role', 'menu');
    RARE.forEach(id => {
        const button = document.getElementById(id);
        if (!button) return;
        const row = Object.assign(document.createElement('div'), { className: 'gmo-row' });
        const label = Object.assign(document.createElement('span'), { textContent: button.getAttribute('aria-label') || button.title });
        // Toute la ligne est cliquable. Nodz réagit tantôt au clic, tantôt au mousedown (thème) : hors du bouton, la
        // ligne rejoue les deux sur lui.
        const off = event => button.contains(event.target);
        row.addEventListener('mousedown', event => { if (off(event)) return; event.preventDefault(); button.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, detail: 1 })); });
        row.addEventListener('click', event => { if (!off(event)) button.click(); });
        button.setAttribute('role', 'menuitem');
        row.append(button, label);
        menu.append(row);
    });
    document.body.append(menu);

    function toggle(open = menu.hidden, keyboard = false) {
        menu.hidden = !open;
        more.setAttribute('aria-expanded', String(open));
        if (!open) return;
        const r = more.getBoundingClientRect();
        menu.style.left = `${Math.round(Math.min(innerWidth - menu.offsetWidth - 8, Math.max(8, r.left + r.width / 2 - menu.offsetWidth / 2)))}px`;
        menu.style.bottom = `${Math.round(innerHeight - r.top + 10)}px`;
        if (keyboard) menu.querySelector('button')?.focus({ preventScroll: true });  // ouvert au clavier : le focus y entre
    }
    more.addEventListener('click', event => toggle(menu.hidden, event.detail === 0));
    document.addEventListener('mousedown', event => {
        if (!menu.hidden && !menu.contains(event.target) && !more.contains(event.target)) toggle(false);
    }, true);
    menu.addEventListener('keydown', event => {
        if (event.key === 'Escape') { event.stopPropagation(); toggle(false); more.focus(); }
    });

    // Place du dock en bas de l'écran : les panneaux du téléphone se posent au-dessus (gardien.css).
    const space = () => document.body.style.setProperty('--nz-dock-space', `${Math.round(innerHeight - dock.getBoundingClientRect().top)}px`);
    new ResizeObserver(space).observe(dock);
    addEventListener('resize', space);

    // Nom de la dimension : entier au survol, puisqu'il peut être coupé.
    const layer = document.getElementById('layerButton');
    if (layer) {
        const title = () => { const name = layer.textContent.replace('▾', '').trim(); if (layer.title !== name) layer.title = name; };
        title();
        new MutationObserver(title).observe(layer, { childList: true, characterData: true, subtree: true });
    }
}
