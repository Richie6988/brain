// Déposer ou coller sur la toile : le bon node naît là où l'on lâche (ou sous le pointeur, pour un collage).
// - une image : un node image (le chargement de Nodz, comme si on l'avait choisie) ;
// - une carte ou un tableau (Markdown, OPML, FreeMind, XMind, CSV, TSV, JSON) : l'import du Gardien (dataset.js) ;
// - tout autre fichier (PDF, Word, PowerPoint, Excel…) : un node document, envoyé au serveur comme par son bouton ;
// - une adresse web (lien glissé d'un onglet, ou collée) : un node texte qui porte le lien.
// Nodz ouvre ses sélecteurs de fichier par input.click() : le fichier déposé y est glissé à la place du sélecteur.

import { anchor } from './hyperlinks.js';
import { t } from './i18n.js';

const TABLE = /\.(md|markdown|opml|mm|xmind|csv|tsv|json)$/i;
const URL_ONLY = /^https?:\/\/\S+$/i;
const MAX = 12;   // fichiers posés d'un seul dépôt
const STEP = 70;  // écart entre deux nodes d'un même dépôt (unités de Nodz)

let pending = null;  // fichier à donner au prochain sélecteur que Nodz ouvre
const click = HTMLInputElement.prototype.click;
HTMLInputElement.prototype.click = function () {
    if (this.type !== 'file' || !pending) return click.call(this);
    const transfer = new DataTransfer();
    transfer.items.add(pending);
    pending = null;
    this.files = transfer.files;
    queueMicrotask(() => this.dispatchEvent(new Event('change')));  // Nodz branche parfois son écouteur juste après click()
};

// Le node `ref` devient une image ou un document qui porte `item`, comme si on l'avait choisi dans son sélecteur
// (aussi pour l'import d'un CSV de Nodz : dataset.js).
export async function attach(bridge, ref, item) {
    pending = item;
    await bridge.perform({ op: 'set_type', ref, content_type: item.type.startsWith('image/') ? 'image' : 'file' });
    pending = null;
}

export function createDropIn({ bridge, dataset, say }) {
    let made = 0;
    async function node(at, text = '') {
        const ref = `drop-${Date.now()}-${made++}`;
        await bridge.perform({ op: 'create', ref, x: Math.round(at.x), y: Math.round(at.y), text });
        return ref;
    }
    async function file(item, at) {
        if (TABLE.test(item.name)) return dataset?.take(item, at);
        await attach(bridge, await node(at), item);
        document.activeElement?.blur?.();
        isTyping = false;
    }
    async function link(url, at) {
        const box = document.createElement('div');
        box.append(anchor(url));
        await node(at, box.innerHTML);
    }
    async function take({ files, url }, sx, sy) {
        const at = bridge.at(sx, sy);
        try {
            if (files.length) {
                if (files.length > MAX) say(t('drop.many', { n: MAX }));
                for (const [i, item] of files.slice(0, MAX).entries()) await file(item, { x: at.x + (i % 4) * STEP * 2, y: at.y - Math.floor(i / 4) * STEP * 2 });
            } else if (url) await link(url, at);
            document.dispatchEvent(new CustomEvent('gardien-dropped'));  // missions de prise en main
        } catch (error) {
            say(t('drop.failed', { error: error.message }), 'error');
        }
    }

    // Dépôt : la toile s'allume tant qu'un fichier ou un lien la survole.
    const carries = event => [...(event.dataTransfer?.types || [])].some(type => type === 'Files' || type === 'text/uri-list');
    const onCanvas = event => svg.contains(event.target) || event.target === document.body;
    document.addEventListener('dragover', event => {
        if (!carries(event) || !onCanvas(event)) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = 'copy';
        document.body.classList.add('gardien-dropping');
    });
    document.addEventListener('dragleave', event => { if (!event.relatedTarget) document.body.classList.remove('gardien-dropping'); });
    document.addEventListener('drop', event => {
        document.body.classList.remove('gardien-dropping');
        if (!carries(event) || !onCanvas(event)) return;
        event.preventDefault();
        const uri = (event.dataTransfer.getData('text/uri-list') || '').split('\n').find(line => URL_ONLY.test(line.trim()));
        take({ files: [...event.dataTransfer.files], url: uri?.trim() }, event.clientX, event.clientY);
    });

    // Collage hors écriture : une image (capture d'écran), un fichier, une adresse web, sous le pointeur.
    document.addEventListener('paste', event => {
        if (isTyping || event.target.closest?.('input, textarea, [contenteditable="true"]')) return;
        const files = [...(event.clipboardData?.files || [])];
        const text = (event.clipboardData?.getData('text/plain') || '').trim();
        if (!files.length && !URL_ONLY.test(text)) return;  // le reste : le collage de nodes de Nodz
        event.preventDefault();
        take({ files, url: text }, mouseX || innerWidth / 2, mouseY || innerHeight / 2);
    });
}
