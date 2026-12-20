// Liste des dimensions de Nodz, mise en page sans la réécrire : un en-tête (titre, nombre), la recherche (Entrée ouvre
// la première trouvée), puis trois sections, la dimension où l'on est, les épinglées (gardées sur le serveur) et les
// autres. Chaque ligne a une pastille de couleur à son initiale, son nom, son nombre de nodes, ses boutons Épingler,
// Renommer (le nom devient un champ dans la ligne) et Supprimer (confirmé dans la ligne). Une dimension créée (portail
// par Entrée, Changer de dimension, « Nouvelle dimension ») : d'abord les étincelles, puis une fenêtre au centre pour
// la nommer. Nodz redessine la liste (renderLayers) ; on la complète à chaque fois.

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

    const quiet = field => {  // un champ de la liste : ni raccourcis de Nodz, ni voyage, et le clic y pose le curseur
        ['keydown', 'keyup', 'keypress', 'click'].forEach(type => field.addEventListener(type, event => event.stopPropagation()));
        field.addEventListener('mousedown', event => event.stopPropagation());  // #layersList empêche le focus au mousedown
    };
    quiet(search);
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
            const rename = action('gd-act gd-rename', t('dim.rename'), () => startRename(row, layer));
            const remove = layer.id !== 1 ? [action('gd-act gd-delete', t('dim.delete'), () => confirmDelete(row, layer))] : [];  // Home reste
            row.prepend(badge, name, count, pin, rename, ...remove);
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

    function action(className, title, run) {
        const button = Object.assign(document.createElement('button'), { type: 'button', className, title });
        button.setAttribute('aria-label', title);
        button.addEventListener('click', event => {
            event.stopPropagation();  // pas de voyage vers la dimension
            run();
        });
        return button;
    }

    // Pendant un renommage ou une confirmation, un clic dans la ligne ne fait pas voyager (le clic de Nodz est sur la ligne).
    const hold = row => row.addEventListener('click', event => {
        if (row.matches('.gd-editing, .gd-confirm') && !event.target.closest('button')) event.stopImmediatePropagation();
    }, true);

    // Renommer dans la ligne : Entrée ou un clic ailleurs enregistre, Échap annule.
    function startRename(row, layer) {
        const name = row.querySelector('.gd-dim-name');
        if (!name) return;
        hold(row);
        row.classList.add('gd-editing');
        const field = Object.assign(document.createElement('input'), { type: 'text', className: 'gd-dim-input', value: layer.name, maxLength: 60 });
        field.setAttribute('aria-label', t('dim.rename'));
        quiet(field);
        name.replaceWith(field);
        isTyping = true;  // les touches ne pilotent pas Nodz
        let done = false;
        const end = keep => {
            if (done) return;
            done = true;
            const value = field.value.trim();
            if (keep && value && value !== layer.name) {
                layer.name = value;
                saveLayers();
            }
            renderLayers();
            isTyping = false;
        };
        field.addEventListener('keydown', event => {
            if (event.key === 'Enter') { event.preventDefault(); end(true); }
            if (event.key === 'Escape') { event.preventDefault(); end(false); }
        });
        field.addEventListener('blur', () => end(true));
        field.focus();
        field.select();
    }

    // Supprimer : la ligne demande confirmation (définitif : les nodes de la dimension sont effacés).
    function confirmDelete(row, layer) {
        hold(row);
        row.classList.add('gd-confirm');
        const n = counts[layer.id] ?? 0;
        const text = Object.assign(document.createElement('span'), { className: 'gd-confirm-text', textContent: t('dim.confirm', { name: layer.name, n }) });
        const yes = action('gd-yes', t('dim.delete'), () => deleteLayer(layer));
        yes.textContent = t('dim.delete');
        const no = action('gd-no', t('dim.cancel'), () => renderLayers());
        no.textContent = t('dim.cancel');
        row.replaceChildren(text, yes, no);
        no.focus();
    }

    // Une dimension créée : les étincelles du passage (layerNamed), puis, quand elles s'étendent, la fenêtre qui la
    // nomme. Le nom proposé (texte du node emporté) est déjà enregistré : Valider ou Entrée le change, Échap le garde.
    const SPARKS = 1500;  // ms d'étincelles avant la fenêtre
    const dialog = Object.assign(document.createElement('form'), { id: 'gardien-name-dim', className: 'nz-panel', hidden: true });
    dialog.setAttribute('role', 'dialog');
    dialog.setAttribute('aria-modal', 'true');
    dialog.setAttribute('aria-labelledby', 'gardien-name-dim-title');
    const naming = Object.assign(document.createElement('input'), { type: 'text', maxLength: 60, autocomplete: 'off' });
    naming.setAttribute('aria-label', t('dim.rename'));
    const ok = Object.assign(document.createElement('button'), { type: 'submit', className: 'gg-primary', textContent: t('dim.ok') });
    dialog.append(Object.assign(document.createElement('b'), { id: 'gardien-name-dim-title', textContent: t('dim.new') }), naming, ok);
    ['keydown', 'keyup', 'keypress', 'mousedown', 'click'].forEach(type => dialog.addEventListener(type, event => event.stopPropagation()));
    document.body.append(dialog);
    let fresh = null;
    function named(keep) {
        if (!fresh) return;
        const value = naming.value.trim();
        if (keep && value && value !== fresh.name) {
            fresh.name = value;
            saveLayers();
            renderLayers();
        }
        fresh = null;
        dialog.hidden = true;
        isTyping = false;
    }
    dialog.addEventListener('submit', event => { event.preventDefault(); named(true); });
    dialog.addEventListener('keydown', event => { if (event.key === 'Escape') { event.preventDefault(); named(false); } });
    // Après le geste qui crée la dimension : un portail y colle encore son node, et les étincelles referment le passage.
    document.addEventListener('nodz-layer-created', ({ detail }) => queueMicrotask(() => {
        layerNamed();
        isTyping = true;  // pendant les étincelles déjà : les touches iront au nom
        fresh = detail.layer;
        setTimeout(() => {
            if (fresh !== detail.layer) return;
            naming.value = fresh.name;
            dialog.hidden = false;
            naming.focus();
            naming.select();
        }, SPARKS);
        refresh();
    }));

    new MutationObserver(() => { if (!busy) decorate(); }).observe(list, { childList: true });
    // Un clic en dehors de la liste (et de son bouton) la referme, comme un menu.
    document.addEventListener('mousedown', event => {
        if (list.style.display === 'block' && !list.contains(event.target) && !event.target.closest?.('.dropdown-button')) list.style.display = 'none';
    }, true);
    // À l'ouverture : placée au-dessus du bouton, nombres à jour et curseur dans la recherche.
    const button = document.querySelector('.dropdown-button');
    function open() {
        list.style.display = 'block';
        const r = button.getBoundingClientRect();  // au-dessus du bouton, centrée sur lui
        list.style.left = `${r.left + r.width / 2}px`;
        list.style.bottom = `${innerHeight - r.top + 12}px`;
        search.value = '';
        query = '';
    }
    button.addEventListener('click', () => {
        if (list.style.display !== 'block') return;
        open();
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
