// Liste des dimensions de Nodz, mise en page sans la réécrire : un en-tête (titre, nombre), la recherche (Entrée ouvre
// la première trouvée), puis trois sections, la dimension où l'on est, les épinglées (gardées sur le serveur) et les
// autres. Chaque ligne a une pastille de couleur à son initiale, son nom, son nombre de nodes, ses boutons Épingler et
// Renommer ; « Nouvelle dimension » ferme la liste. Nodz redessine la liste (renderLayers) ; on la complète à chaque fois.

import { api } from './api.js';
import { t } from './i18n.js';

const fold = text => text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
// Teinte stable tirée du nom : une dimension garde sa couleur d'une ouverture à l'autre.
const hue = name => [...name].reduce((h, c) => (h * 31 + c.codePointAt(0)) % 360, 7);

export function createDimensions() {
    const list = document.getElementById('dropdown-content');
    let pinned = [];
    let counts = {};
    let query = '';
    let busy = false;

    const search = Object.assign(document.createElement('input'), { type: 'search', placeholder: t('dim.search'), autocomplete: 'off' });
    search.className = 'gd-search';
    search.setAttribute('aria-label', t('dim.searchLabel'));
    const empty = Object.assign(document.createElement('p'), { className: 'gd-empty', textContent: t('dim.none') });
    const head = Object.assign(document.createElement('div'), { className: 'gd-dim-head' });
    const title = Object.assign(document.createElement('strong'), { textContent: t('dim.title') });
    const total = document.createElement('small');
    head.append(title, total);
    const section = key => Object.assign(document.createElement('div'), { className: 'gd-dim-section', textContent: t(key) });
    const sections = { current: section('dim.current'), pinned: section('dim.pinned'), others: section('dim.others') };

    ['keydown', 'keyup', 'keypress'].forEach(type => search.addEventListener(type, event => event.stopPropagation()));
    search.addEventListener('click', event => event.stopPropagation());
    search.addEventListener('input', () => { query = fold(search.value.trim()); filter(); });
    search.addEventListener('keydown', event => {
        if (event.key === 'Enter') items().find(item => !item.hidden)?.click();
        if (event.key === 'Escape') { search.value = ''; query = ''; filter(); }
    });

    const items = () => [...list.querySelectorAll('.dropdown-item[data-layer]')];

    function filter() {
        let shown = 0;
        items().forEach(item => {
            item.hidden = !!query && !fold(item.dataset.name).includes(query);
            if (!item.hidden) shown += 1;
        });
        empty.hidden = !query || shown > 0;
        Object.values(sections).forEach(label => { label.hidden = !!query; });  // une recherche montre une seule liste
    }

    async function save() {
        try {
            ({ pinned, counts } = await api.request('PATCH', 'toolbox/dimensions', { pinned }));
        } catch { /* hors ligne : l'épingle reste pour cette page */ }
        renderLayers();
    }

    // Complète la liste que Nodz vient de dessiner : même ordre que `layers` (la dimension courante en tête).
    function decorate() {
        const rows = [...list.children].filter(el => el.classList.contains('dropdown-item') && !el.classList.contains('new'));
        if (!rows.length || rows[0].dataset.layer) return;
        busy = true;
        rows.forEach((row, i) => {
            const layer = layers[i];
            if (!layer) return;
            row.dataset.layer = layer.id;
            row.dataset.name = layer.name;
            row.title = layer.name;
            const on = pinned.includes(layer.id);
            row.classList.toggle('pinned', on);
            row.classList.toggle('gd-here', i === 0);
            row.style.removeProperty('background-color');  // le surlignage de Nodz : remplacé par .gd-here
            const name = Object.assign(document.createElement('span'), { className: 'gd-dim-name', textContent: layer.name });
            [...row.childNodes].filter(n => n.nodeType === Node.TEXT_NODE).forEach(n => n.remove());
            const badge = Object.assign(document.createElement('span'), { className: 'gd-dim-badge', textContent: [...layer.name.trim()][0]?.toUpperCase() || '·' });
            badge.style.setProperty('--h', hue(layer.name));
            const n = counts[layer.id] ?? 0;
            const count = Object.assign(document.createElement('small'), { className: 'gd-dim-count', textContent: n, title: t('dim.nodes', { n }) });
            const pin = Object.assign(document.createElement('button'), { type: 'button', className: `gd-pin ${on ? 'on' : ''}`,
                title: on ? t('dim.unpin') : t('dim.pin') });
            pin.setAttribute('aria-pressed', String(on));
            pin.addEventListener('click', event => {
                event.stopPropagation();  // pas de voyage vers la dimension
                pinned = on ? pinned.filter(id => id !== layer.id) : [...pinned, layer.id];
                save();
            });
            const edit = row.querySelector('.icon');  // le crayon de Nodz : son clic ouvre le renommage
            edit?.setAttribute('title', t('dim.rename'));
            row.prepend(badge, name, count, pin);
            if (edit) row.append(edit);
        });
        // Sections : la dimension courante, les épinglées (ordre d'épinglage), puis les autres.
        const current = rows[0];
        const pins = pinned.map(id => rows.find(r => Number(r.dataset.layer) === id)).filter(r => r && r !== current);
        const others = rows.filter(r => r !== current && !pins.includes(r));
        const create = list.querySelector('.new');
        list.replaceChildren(head, search, sections.current, current, ...(pins.length ? [sections.pinned, ...pins] : []),
            ...(others.length ? [sections.others, ...others] : []), empty, ...(create ? [create] : []));
        total.textContent = rows.length;
        filter();
        busy = false;
    }

    new MutationObserver(() => { if (!busy) decorate(); }).observe(list, { childList: true });
    // Un clic en dehors de la liste (et de son bouton) la referme, comme un menu.
    document.addEventListener('mousedown', event => {
        if (list.style.display === 'block' && !list.contains(event.target) && !event.target.closest?.('.dropdown-button')) list.style.display = 'none';
    }, true);
    // À l'ouverture : placée au-dessus du bouton, nombres à jour et curseur dans la recherche.
    const button = document.querySelector('.dropdown-button');
    button.addEventListener('click', () => {
        if (list.style.display !== 'block') return;
        const r = button.getBoundingClientRect();  // au-dessus du bouton, centrée sur lui
        list.style.left = `${r.left + r.width / 2}px`;
        list.style.bottom = `${innerHeight - r.top + 12}px`;
        search.value = '';
        query = '';
        refresh().then(() => search.focus());  // après le nouveau rendu, qui replace le champ
    });

    async function refresh() {
        if (typeof isLoggedIn === 'undefined' || !isLoggedIn) return;  // avant la connexion : rien à lire
        try {
            ({ pinned, counts } = await api.request('GET', 'toolbox/dimensions'));
        } catch {
            return;
        }
        if (typeof selectedLayer !== 'undefined' && selectedLayer) renderLayers();
    }
    return { refresh };
}
