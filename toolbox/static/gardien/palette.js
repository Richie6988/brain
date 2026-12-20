// Palette de commandes : Ctrl+K (Cmd+K) ouvre un champ et une liste filtrée de tout ce que Nodz sait faire : les
// boutons du dock et de son menu « Plus » (rejoués comme un clic), la recherche, créer un node, Disposition des nodes
// sélectionnés, aller dans une dimension, et, dès deux lettres, les nodes de toutes les dimensions (route toolbox/search).
// Flèches pour choisir, Entrée pour lancer, Échap pour fermer. Inactive pendant l'écriture dans un node ou un IDE.

import { api } from './api.js';
import { t } from './i18n.js';

const fold = text => (text || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const NODES = 8;  // nodes montrés au plus
const HINTS = { guideButton: '?', layerButton: 'Maj' };

// Un bouton du dock pressé comme à la souris : Nodz réagit tantôt au mousedown (thème, son, profil), tantôt au clic.
function press(button) {
    button.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, detail: 1 }));
    button.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, detail: 1 }));
    button.click();
}

export function createPalette({ bridge, disposition, extra = () => [] }) {
    const box = Object.assign(document.createElement('div'), { id: 'gardien-palette', className: 'nz-panel', hidden: true });
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-label', t('pal.title'));
    const input = Object.assign(document.createElement('input'), { type: 'text', placeholder: t('pal.ph'), autocomplete: 'off', spellcheck: false });
    input.setAttribute('role', 'combobox');
    input.setAttribute('aria-expanded', 'true');
    input.setAttribute('aria-controls', 'gardien-palette-list');
    input.setAttribute('aria-label', t('pal.title'));
    const list = Object.assign(document.createElement('div'), { id: 'gardien-palette-list' });
    list.setAttribute('role', 'listbox');
    box.append(input, list);
    document.body.append(box);

    let items = [], shown = [], index = 0, found = [], asked = '', timer = 0, back = null;

    // Ce que la palette propose, relu à chaque ouverture (le dock et les dimensions changent).
    function gather() {
        const commands = [];
        const add = (label, run, hint = '') => label && commands.push({ group: 'cmd', label, hint, run });
        add(t('pal.newNode'), () => { color = getRandomColor(); createNode(centerX, centerY); }, t('pal.space'));
        if (selectedNodes.length) add(t('pal.layout'), () => disposition?.open(new DOMRect(innerWidth / 2 - 150, innerHeight * 0.3, 0, 0)));
        extra().forEach(([label, run, hint]) => add(label, run, hint));
        const search = document.getElementById('semanticsearch');
        if (search) add(search.getAttribute('aria-label'), () => search.focus(), 'Ctrl+F');
        document.querySelectorAll('#button-container :is(button.menuBtn, #layerButton, #exportButton), #gardien-more button, #gardien-cube').forEach(button => {
            if (button.id === 'moreButton' || button.closest('[hidden]:not(#gardien-more)')) return;
            const label = button.id === 'gardien-cube' ? 'Hyperspace' : button.getAttribute('aria-label') || button.title || button.dataset.label;
            add(label, () => press(button), HINTS[button.id]);
        });
        const dimensions = (typeof layers === 'undefined' ? [] : layers).filter(layer => layer.id !== layerNumber).map(layer => ({
            group: 'dim', label: layer.name, hint: t('pal.goto'),
            run: () => bridge.enter(layer.id).catch(() => {}),
        }));
        return [...commands, ...dimensions];
    }

    function draw() {
        const query = fold(input.value.trim());
        const score = item => {
            const at = fold(item.label).indexOf(query);
            return at < 0 ? -1 : at === 0 ? 2 : 1;
        };
        shown = (query ? items.filter(item => score(item) >= 0).sort((a, b) => score(b) - score(a)) : items).concat(found);
        index = Math.min(index, Math.max(0, shown.length - 1));
        let group = null;
        const rows = [];
        shown.forEach((item, i) => {
            if (item.group !== group) {
                group = item.group;
                rows.push(Object.assign(document.createElement('h3'), { textContent: t(`pal.${group}`) }));
            }
            const row = Object.assign(document.createElement('div'), { id: `gpal-${i}`, className: i === index ? 'on' : '' });
            row.setAttribute('role', 'option');
            row.setAttribute('aria-selected', String(i === index));
            row.append(Object.assign(document.createElement('span'), { textContent: item.label }));
            if (item.hint) row.append(Object.assign(document.createElement('small'), { textContent: item.hint }));
            row.addEventListener('mousedown', event => event.preventDefault());  // le champ garde le focus
            row.addEventListener('click', () => run(i));
            row.addEventListener('mousemove', () => { if (index !== i) { index = i; mark(); } });
            rows.push(row);
        });
        if (!shown.length) rows.push(Object.assign(document.createElement('p'), { textContent: t('pal.none') }));
        list.replaceChildren(...rows);
        mark();
    }

    function mark() {
        list.querySelectorAll('[role=option]').forEach(row => {
            const on = row.id === `gpal-${index}`;
            row.classList.toggle('on', on);
            row.setAttribute('aria-selected', String(on));
            if (on) row.scrollIntoView({ block: 'nearest' });
        });
        input.setAttribute('aria-activedescendant', shown.length ? `gpal-${index}` : '');
    }

    // Les nodes de toutes les dimensions, dès deux lettres, un peu après la dernière frappe.
    function seek() {
        clearTimeout(timer);
        const text = input.value.trim();
        if (text.length < 2) {
            asked = '';
            found = [];
            return;
        }
        timer = setTimeout(async () => {
            asked = text;
            const data = await api.request('GET', `toolbox/search?q=${encodeURIComponent(text)}`).catch(() => ({ results: [] }));
            if (asked !== text || box.hidden) return;
            found = data.results.slice(0, NODES).map(hit => ({
                group: 'node', label: hit.text || t('tour.emptyNode'), hint: hit.dimension || '',
                run: () => bridge.perform({ op: 'goto', ref: hit.id, layer: hit.layer }).catch(() => {}),
            }));
            draw();
        }, 180);
    }

    function open() {
        back = document.activeElement;
        items = gather();
        found = [];
        input.value = '';
        index = 0;
        box.hidden = false;
        draw();
        input.focus();
    }

    function close(restore = true) {
        if (box.hidden) return;
        clearTimeout(timer);
        box.hidden = true;
        input.blur();
        if (restore && back?.isConnected && back !== document.body) back.focus?.({ preventScroll: true });
    }

    function run(i) {
        const item = shown[i];
        if (!item) return;
        close(false);
        setTimeout(item.run);  // après la fermeture : le geste lancé n'est pas pris pour un clic hors du panneau
    }

    input.addEventListener('input', () => { index = 0; seek(); draw(); });
    input.addEventListener('keydown', event => {
        event.stopPropagation();  // aucun raccourci de Nodz depuis la palette
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault();
            if (!shown.length) return;
            index = (index + (event.key === 'ArrowDown' ? 1 : -1) + shown.length) % shown.length;
            mark();
        } else if (event.key === 'Enter') {
            event.preventDefault();
            run(index);
        } else if (event.key === 'Escape') {
            event.preventDefault();
            close();
        } else if ((event.ctrlKey || event.metaKey) && fold(event.key) === 'k') {
            event.preventDefault();
            close();
        }
    });
    document.addEventListener('mousedown', event => { if (!box.hidden && !box.contains(event.target)) close(false); }, true);

    document.addEventListener('keydown', event => {
        if (!(event.ctrlKey || event.metaKey) || event.altKey || fold(event.key) !== 'k') return;
        if (document.activeElement?.closest?.('.node-group, .cm-editor')) return;  // on écrit dans un node : Ctrl+K est à lui
        event.preventDefault();
        if (box.hidden) open();
        else close();
    });

    return { open, close };
}
