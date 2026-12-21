// Recherche du dock : Entrée cherche dans toutes les dimensions (route toolbox/search, score de la recherche de Nodz),
// puis ‹ › (ou Entrée / Maj+Entrée) parcourent les résultats en carrousel. Le compteur « x / y » est dans le champ (le
// dock ne s'élargit pas) ; au-dessus, la liste des résultats : extrait, dimension, un clic y va. Le résultat courant
// s'allume et la caméra y voyage, dimension comprise. Rien trouvé : un message le dit.
// Échap ou un champ vidé éteint la recherche.
// Le mot cherché est surligné là où il est : dans le texte du node (surlignage CSS, rien n'est écrit dans le node),
// sinon dans son document : le node montre la page qui le contient, ses occurrences surlignées (documents.js ; PDF,
// Word, Excel, PowerPoint).

import { api } from './api.js';
import { documents } from './documents.js';
import { t } from './i18n.js';

let marked = null;  // node dont le document porte des occurrences surlignées

function mark(node, text) {
    CSS.highlights?.delete('gardien-search');
    if (marked && marked !== node) documents.find(marked, '');
    marked = node;
    if (!node || !text) return;
    const words = text.toLowerCase().split(/\s+/).filter(Boolean), ranges = [];
    const box = node.querySelector('[contenteditable]');
    const walker = box && document.createTreeWalker(box, NodeFilter.SHOW_TEXT);
    for (let leaf = walker?.nextNode(); leaf; leaf = walker.nextNode()) {
        const low = leaf.data.toLowerCase();
        words.forEach(word => {
            for (let at = low.indexOf(word); at >= 0; at = low.indexOf(word, at + word.length)) {
                const range = new Range();
                range.setStart(leaf, at);
                range.setEnd(leaf, at + word.length);
                ranges.push(range);
            }
        });
    }
    if (ranges.length) {
        if (window.Highlight) CSS.highlights.set('gardien-search', new Highlight(...ranges));
        return;
    }
    documents.find(node, text);
}

const LIST = 50;  // résultats montrés dans la liste

export function createSearch({ bridge, say }) {
    const input = document.getElementById('semanticsearch');
    const back = document.getElementById('prevsearch');
    const ahead = document.getElementById('nextsearch');
    input.placeholder = t('search.ph');
    input.setAttribute('aria-label', t('search.label'));
    back.dataset.label = t('search.prev');
    ahead.dataset.label = t('search.next');
    back.setAttribute('aria-label', t('search.prev'));
    ahead.setAttribute('aria-label', t('search.next'));
    const count = Object.assign(document.createElement('span'), { id: 'gardien-search-count' });
    const field = Object.assign(document.createElement('span'), { className: 'gsearch-field' });
    input.before(field);
    field.append(input, count);
    const list = Object.assign(document.createElement('section'), { id: 'gardien-search-results', hidden: true });
    list.setAttribute('aria-label', t('search.results'));
    document.body.append(list);

    let results = [], index = -1, query = '';

    function light(id) {
        document.querySelectorAll('.node-group.gardien-found').forEach(node => node.classList.remove('gardien-found'));
        document.getElementById(id)?.classList.add('gardien-found');
        mark(document.getElementById(id), query);
    }

    function clear() {
        results = [];
        index = -1;
        query = '';
        count.textContent = '';
        list.hidden = true;
        light(null);
    }

    // Liste des résultats, au-dessus du champ : le courant marqué, un clic y voyage.
    function draw() {
        const close = Object.assign(document.createElement('button'), { type: 'button', className: 'gsr-x', textContent: '×', title: t('fx.close') });
        close.addEventListener('click', () => { list.hidden = true; });
        const head = Object.assign(document.createElement('header'), {});
        head.append(Object.assign(document.createElement('b'), { textContent: t(results.length > 1 ? 'search.found' : 'search.foundOne', { n: results.length, q: query }) }), close);
        const rows = results.slice(0, LIST).map((hit, i) => {
            const row = Object.assign(document.createElement('button'), { type: 'button', className: i === index ? 'on' : '' });
            row.append(Object.assign(document.createElement('span'), { textContent: hit.text || t('tour.emptyNode') }),
                Object.assign(document.createElement('small'), { textContent: [hit.file !== hit.text && hit.file, hit.dimension].filter(Boolean).join(' · ') }));  // d'où vient l'extrait
            row.addEventListener('click', () => { index = i; show(); });
            return row;
        });
        list.replaceChildren(head, ...rows);
        if (results.length > LIST) list.append(Object.assign(document.createElement('p'), { textContent: t('search.more', { n: results.length - LIST }) }));
        const box = input.getBoundingClientRect();
        list.style.left = `${Math.max(8, Math.min(box.left, innerWidth - list.offsetWidth - 8))}px`;
        list.hidden = false;
    }

    // Compteur : la dimension du résultat tant qu'on n'y est pas.
    function tell(hit) {
        const away = Number(hit.layer) !== Number(layerNumber);
        count.textContent = `${index + 1}/${results.length}`;
        count.dataset.label = [hit.text, hit.file !== hit.text && hit.file, away && hit.dimension].filter(Boolean).join(' · ');
        list.querySelectorAll(':scope > button').forEach((row, i) => row.classList.toggle('on', i === index));
    }

    function show() {
        const hit = results[index];
        tell(hit);
        light(hit.id);
        bridge.perform({ op: 'goto', ref: hit.id, layer: hit.layer }).then(() => {
            if (results[index] !== hit) return;  // un autre résultat a été demandé entre-temps
            tell(hit);
            light(hit.id);
        }).catch(() => {});
    }

    function step(direction) {
        if (!results.length) return;
        index = ((index + direction) % results.length + results.length) % results.length;
        show();
    }

    async function find() {
        const text = input.value.trim();
        if (!text) return clear();
        if (text === query && results.length) return step(1);
        query = text;
        const data = await api.request('GET', `toolbox/search?q=${encodeURIComponent(text)}`);
        results = data.results;
        index = -1;
        if (results.length) {
            draw();
            step(1);
        } else {
            count.textContent = '0';
            list.hidden = true;
            light(null);
            say(t('search.none', { q: text }));
        }
    }

    input.addEventListener('keydown', event => {
        if (event.key === 'Enter') {
            event.preventDefault();
            if (event.shiftKey) step(-1);
            else find().catch(() => { count.textContent = t('search.down'); });
        } else if (event.key === 'Escape') {
            input.value = '';
            clear();
            input.blur();
        } else if (event.key === 'ArrowDown' && !list.hidden) {
            event.preventDefault();
            list.querySelector(':scope > button.on, :scope > button')?.focus();
        }
    });
    input.addEventListener('input', () => { if (input.value.trim() !== query) { results = []; index = -1; count.textContent = ''; list.hidden = true; light(null); } });
    // Dans la liste : flèches haut / bas d'un résultat à l'autre, Échap revient au champ.
    list.addEventListener('keydown', event => {
        const rows = [...list.querySelectorAll(':scope > button')], at = rows.indexOf(document.activeElement);
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault();
            rows[Math.max(0, Math.min(rows.length - 1, at + (event.key === 'ArrowDown' ? 1 : -1)))]?.focus();
        } else if (event.key === 'Escape') input.focus();
        event.stopPropagation();  // pas de raccourci de Nodz depuis la liste
    });
    document.addEventListener('mousedown', event => {
        if (!list.hidden && !list.contains(event.target) && !field.contains(event.target) && !event.target.closest?.('#prevsearch, #nextsearch')) list.hidden = true;
    }, true);
    back.addEventListener('click', () => step(-1));
    ahead.addEventListener('click', () => (results.length ? step(1) : find().catch(() => {})));
}
