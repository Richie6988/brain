// Recherche du dock : Entrée cherche dans toutes les dimensions (route toolbox/search, score de la recherche de Nodz),
// puis ‹ › (ou Entrée / Maj+Entrée) parcourent les résultats en carrousel. Le compteur dit « x / y » (et la dimension
// quand le résultat est ailleurs) ; le résultat courant s'allume et la caméra y voyage, dimension comprise.
// Échap ou un champ vidé éteint la recherche.
// Le mot cherché est surligné là où il est : dans le texte du node (surlignage CSS, rien n'est écrit dans le node),
// sinon dans son document, où le lecteur PDF du navigateur reçoit #search= : il défile jusqu'à la première occurrence et
// les surligne (lecteur de Firefox ; un lecteur qui ne connaît pas ce paramètre l'ignore).

import { api } from './api.js';
import { t } from './i18n.js';

const PDF_VIEW = '#view=FitH&toolbar=1&navpanes=0&statusbar=0';  // les réglages de l'aperçu de Nodz (elementsCreation.js)

function mark(node, text) {
    CSS.highlights?.delete('gardien-search');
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
    const frame = node.preview;  // aperçu du document (previewOf, elementsCreation.js)
    const wanted = frame?.src.startsWith('blob:') && `${frame.src.split('#')[0]}${PDF_VIEW}&search=${encodeURIComponent(text)}`;
    if (wanted && frame.style.display === 'block' && frame.src !== wanted) frame.src = wanted;
}

export function createSearch({ bridge }) {
    const input = document.getElementById('semanticsearch');
    const back = document.getElementById('prevsearch');
    const ahead = document.getElementById('nextsearch');
    input.placeholder = t('search.ph');
    input.setAttribute('aria-label', t('search.label'));
    back.dataset.label = t('search.prev');
    ahead.dataset.label = t('search.next');
    const count = Object.assign(document.createElement('span'), { id: 'gardien-search-count' });
    ahead.after(count);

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
        light(null);
    }

    // Compteur : la dimension du résultat tant qu'on n'y est pas.
    function tell(hit) {
        const away = Number(hit.layer) !== Number(layerNumber);
        count.textContent = `${index + 1} / ${results.length}${away && hit.dimension ? ` · ${hit.dimension}` : ''}`;
        count.dataset.label = hit.text;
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
        if (results.length) step(1);
        else {
            count.textContent = '0 / 0';
            light(null);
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
        }
    });
    input.addEventListener('input', () => { if (input.value.trim() !== query) { results = []; index = -1; count.textContent = ''; light(null); } });
    back.addEventListener('click', () => step(-1));
    ahead.addEventListener('click', () => (results.length ? step(1) : find().catch(() => {})));
}
