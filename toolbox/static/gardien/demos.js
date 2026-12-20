// Univers de démonstration (toolbox/demos.py) : « Découvrir Nodz », qui apprend les gestes en les décrivant là où on
// les essaie, et des points de départ par usage (roman, projet, cours, monde de jeu). Rangés dans la galerie de
// modèles, en section à part ; proposés à l'accueil quand l'univers est encore vide. Un clic pose l'univers dans de
// nouvelles dimensions reliées par des portails, puis la page se recharge dedans (compteurs de nodes et liste des
// dimensions de Nodz à jour).

import { api } from './api.js';
import { h } from './frames.js';
import { lang, t } from './i18n.js';
import { drawing } from './schemas.js';

const SEEN = 'nodz-welcome-seen';

// Aperçu centré sur son cadre, avec ses dimensions (ce que drawing attend).
function measured({ nodes, links }) {
    const xs = nodes.map(n => n.x), ys = nodes.map(n => n.y);
    const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2;
    return { nodes: nodes.map(n => ({ ...n, x: n.x - cx, y: n.y - cy })), links,
        width: Math.max(...xs) - Math.min(...xs), height: Math.max(...ys) - Math.min(...ys) };
}

export function createDemos({ bridge, guide, say, onImport }) {
    let demos = null, busy = false;
    const fetchList = async () => {
        const data = await api.request('GET', `toolbox/demos?${new URLSearchParams({ lang: lang() })}`);
        demos = data.demos;
        return data;
    };

    // Pose l'univers puis recharge la page dedans, sans le panneau de connexion ni le guide par-dessus.
    async function plant(demo) {
        if (busy) return;
        busy = true;
        try {
            const { layer } = await api.request('POST', 'toolbox/demos', { key: demo.key, lang: lang() });
            try {
                sessionStorage.setItem('nodz-resume', '1');
                sessionStorage.setItem('nodz-demo', '1');
                // Découvrir finit dans l'hyperspace : side.js le propose en arrivant dans sa dernière dimension.
                if (demo.key === 'discover') localStorage.setItem('nodz-demo-finale', String(layer + demo.dimensions - 1));
            } catch { /* stockage indisponible : le panneau de connexion s'affichera */ }
            window.location.reload();
        } catch (error) {
            busy = false;
            say(t('demo.error', { error: error.message }), 'error');
        }
    }

    function card(demo, className, onPick) {
        const button = h('button', { type: 'button', class: className, title: t('sch.card', { name: demo.name, hint: demo.hint }) });
        button.innerHTML = drawing(measured(demo.preview));
        button.append(h('b', {}, demo.name), h('small', {}, `${demo.hint} · ${t('demo.dims', { n: demo.dimensions })}`));
        button.addEventListener('click', () => onPick(demo));
        return button;
    }

    // --- Galerie : section « Univers de démonstration », sous « Mes modèles ».
    const gallery = document.querySelector('#templates .templatesContent');
    const shelf = h('div', { class: 'gt-mine gt-demos' });
    gallery?.querySelector('.gt-mine')?.after(h('h3', { class: 'gt-trees-title' }, t('demo.family')), shelf);
    document.getElementById('templateButton')?.addEventListener('click', async () => {
        if (shelf.childElementCount) return;
        try {
            if (!demos) await fetchList();
            shelf.replaceChildren(...demos.map(demo => card(demo, 'template-tree', pick => {
                closeGallery();
                plant(pick);
            })));
        } catch { /* hors ligne : le reste de la galerie */ }
    });

    // --- Accueil : univers vide, au premier lancement dans ce navigateur ; sinon le guide, comme avant.
    // Toutes les sorties ferment l'accueil sans rien ouvrir d'autre : seul le bouton du guide ouvre le guide.
    function open() {
        const close = then => {
            modal.remove();
            try {
                localStorage.setItem(SEEN, '1');
            } catch { /* stockage indisponible */ }
            then?.();
        };
        const [first, ...others] = demos;
        const windowEl = h('div', { class: 'gg-window gw-window', role: 'dialog', 'aria-label': t('demo.title'), tabindex: '-1' },
            h('header', {}, h('h2', {}, t('demo.title'))),
            h('button', { type: 'button', class: 'nz-x gg-x', title: t('guide.close'), 'aria-label': t('guide.close'), onclick: () => close() }),
            h('p', { class: 'gw-lead' }, t('demo.lead')),
            card(first, 'gw-card gw-main', plant),
            h('h3', {}, t('demo.or')),
            h('div', { class: 'gw-grid' }, others.map(demo => card(demo, 'gw-card', plant))),
            h('footer', {},
                h('button', { type: 'button', class: 'gw-blank', onclick: () => close() }, t('demo.blank')),
                h('button', { type: 'button', class: 'gw-import', onclick: () => close(onImport) }, t('demo.import')),
                h('button', { type: 'button', class: 'gw-guide', onclick: () => close(() => guide.open()) }, t('demo.guide'))));
        const modal = h('div', { class: 'gl-modal gw-modal', onmousedown: event => { if (event.target === modal) close(); } }, windowEl);
        modal.addEventListener('keydown', event => {
            event.stopPropagation();  // pas de raccourci de Nodz derrière l'accueil
            if (event.key === 'Escape') close();
        });
        document.body.append(modal);
        windowEl.focus();
    }

    async function welcome(fallback) {
        let planted = false, seen = false;
        try {
            planted = sessionStorage.getItem('nodz-demo') === '1';
            sessionStorage.removeItem('nodz-demo');
            seen = localStorage.getItem(SEEN) === '1';
        } catch { /* stockage indisponible */ }
        if (planted) {  // un univers vient d'être posé : on le voit en entier, sans fenêtre par-dessus
            bridge.perform({ op: 'frame' }).catch(() => {});
            return;
        }
        if (navigator.webdriver || seen) return fallback();
        try {
            const { empty } = await fetchList();
            if (!empty || !demos.length) return fallback();
        } catch {
            return fallback();
        }
        open();
    }

    return { welcome };
}
