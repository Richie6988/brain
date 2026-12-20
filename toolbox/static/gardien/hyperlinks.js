// Liens externes dans les nodes : une adresse web (https://…, www.…) ou un chemin de ce poste (C:\…, /home/…, ~/…,
// \\serveur\partage, file:///…) écrit ou collé dans un node devient un lien en quittant le texte ; le bouton Lien de
// la barre du node en ajoute un (adresse ou chemin, espaces compris). Un clic sur le lien (Ctrl+clic pendant la
// saisie) l'ouvre : le web dans un onglet, un chemin local avec l'application du système quand Nodz tourne sur ce
// poste (le navigateur ne peut pas ouvrir un fichier local lui-même) ; sinon le chemin est copié pour l'explorateur.
// Les liens locaux sont des <a href="file://…"> : le texte venu d'un autre compte (salons) les perd au nettoyage.

import { api } from './api.js';
import { t } from './i18n.js';

const WEB = /\b(?:https?:\/\/|www\.)[^\s<>"']*[^\s<>"'.,;:!?)\]}]/gi;
const LOCAL = /(?:\bfile:\/\/\/[^\s<>"']+|\b[A-Za-z]:\\[^\s<>"'*?|]*|\\\\[^\s<>"'*?|\\]+\\[^\s<>"'*?|]*|(?<![\w/:.])~?\/(?:[\w.-]+\/)+[\w.-]*)/g;
const EDGE = /[.,;:!?)\]}]+$/;  // ponctuation qui suit un lien dans une phrase

// Le chemin d'un lien local, tel que le système l'attend.
const pathOf = href => {
    if (!/^file:/i.test(href)) return href;
    const path = decodeURIComponent(href.replace(/^file:\/\/(localhost)?/i, ''));
    return /^\/[A-Za-z]:\//.test(path) ? path.slice(1).replace(/\//g, '\\') : path;  // file:///C:/x → C:\x
};
const hrefOf = path => (/^file:/i.test(path) ? path : `file://${/^[A-Za-z]:\\/.test(path) ? '/' : ''}${encodeURI(path.replace(/\\/g, '/'))}`);
const isWeb = text => /^(https?:\/\/|www\.)/i.test(text);

// Un lien de node : web ou local, son texte est l'adresse ou le chemin tel qu'écrit (le texte du node ne change pas).
export function anchor(text, label = text) {
    const web = isWeb(text);
    const a = document.createElement('a');
    a.className = `nz-link ${web ? 'nz-web' : 'nz-local'}`;
    a.href = web ? (/^www\./i.test(text) ? `https://${text}` : text) : hrefOf(text);
    a.textContent = label;
    a.title = web ? a.href : pathOf(a.href);
    if (web) {
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
    }
    return a;
}

// Les adresses et chemins écrits en clair dans `root` deviennent des liens (hors liens et blocs de code existants).
function linkify(root) {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
        acceptNode: n => (n.parentElement.closest('a, code, pre') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT),
    });
    const texts = [];
    while (walker.nextNode()) texts.push(walker.currentNode);
    let changed = false;
    texts.forEach(node => {
        const value = node.nodeValue;
        const found = [...value.matchAll(WEB), ...value.matchAll(LOCAL)]
            .map(m => ({ start: m.index, text: m[0].replace(EDGE, '') }))
            .filter(m => m.text.length > 3)
            .sort((a, b) => a.start - b.start)
            .filter((m, i, all) => !all.slice(0, i).some(p => m.start < p.start + p.text.length));  // un web contient un /chemin
        if (!found.length) return;
        const parts = [];
        let at = 0;
        found.forEach(m => {
            parts.push(document.createTextNode(value.slice(at, m.start)), anchor(m.text));
            at = m.start + m.text.length;
        });
        parts.push(document.createTextNode(value.slice(at)));
        node.replaceWith(...parts.filter(p => p.nodeType !== Node.TEXT_NODE || p.nodeValue));
        changed = true;
    });
    return changed;
}

export function createHyperlinks({ say }) {
    const textOf = node => node?.children[0]?.children[0];
    const isCode = node => node.getAttribute('type') === 'code';

    // En quittant le texte d'un node (avant que Nodz ne l'enregistre, d'où la capture) : les liens écrits en clair.
    document.addEventListener('blur', event => {
        const input = event.target;
        if (!input.classList?.contains('node-text-input')) return;
        const node = input.closest('.node-group');
        if (node && !isCode(node)) linkify(input);
    }, true);

    // Ouvrir un lien de node : un clic (sans glisser) hors saisie, ou Ctrl+clic pendant la saisie.
    let press = null;
    document.addEventListener('pointerdown', event => {
        const a = event.target.closest?.('.node-text-input a[href]');
        // « en saisie » se mesure à l'appui : l'appui lui-même donne le focus au texte avant le clic.
        press = a ? { a, x: event.clientX, y: event.clientY, typing: document.activeElement === a.closest('.node-text-input') } : null;
    }, true);
    // Hors saisie, l'appui sur un lien ne met pas le texte en saisie (sinon le lien suivant passerait pour « en saisie ») ;
    // le déplacement du node par Nodz reste possible (pas de stopPropagation).
    document.addEventListener('mousedown', event => {
        if (press && !press.typing && event.button === 0) event.preventDefault();
    }, true);
    document.addEventListener('click', event => {
        const a = event.target.closest?.('.node-text-input a[href]');
        if (!a) return;
        event.preventDefault();
        event.stopPropagation();  // pas la popup « lien externe » de Nodz : le lien est dans un node, voulu
        const moved = !press || press.a !== a || Math.hypot(event.clientX - press.x, event.clientY - press.y) > 5;
        const typing = press?.typing;
        press = null;
        if (moved || (typing && !event.ctrlKey && !event.metaKey)) return;
        follow(a);
        // Nodz met le texte en saisie peu après l'appui sur le node (mouseEvents.js, 10 à 310 ms) : un lien suivi le
        // laisse hors saisie, sinon le lien suivant passerait pour « en saisie ».
        const input = a.closest('.node-text-input');
        const refuse = e => { if (e.target === input) input.blur(); };
        document.addEventListener('focusin', refuse, true);
        setTimeout(() => document.removeEventListener('focusin', refuse, true), 500);
    }, true);

    async function follow(a) {
        const href = a.getAttribute('href');
        if (/^https?:\/\//i.test(href)) {
            window.open(href, '_blank', 'noopener,noreferrer');
            return;
        }
        if (!/^file:/i.test(href)) return;
        const path = pathOf(href);
        try {
            await api.request('POST', 'toolbox/open-local', { path });
            say(t('lnk.opened', { name: a.textContent }));
        } catch (error) {
            const reason = String(error.message || '');
            if (/absent/.test(reason)) return say(t('lnk.missing', { path }), 'error');
            if (/program/.test(reason)) return say(t('lnk.program'), 'error');
            // Nodz en ligne : le navigateur n'ouvre pas un fichier du poste, le chemin part dans le presse-papiers.
            try {
                await navigator.clipboard.writeText(path);
                say(t('lnk.copied', { path }));
            } catch {
                say(t('lnk.remote', { path }), 'error');
            }
        }
    }

    // Bouton Lien de la barre du node : une adresse ou un chemin, ajouté à la fin du texte.
    const box = document.createElement('form');
    box.id = 'gardien-weblink';
    box.hidden = true;
    const field = Object.assign(document.createElement('input'), { type: 'text', placeholder: t('lnk.placeholder'), autocomplete: 'off', spellcheck: false });
    field.setAttribute('aria-label', t('lnk.label'));
    const hint = Object.assign(document.createElement('small'), { textContent: t('lnk.hint') });
    const add = Object.assign(document.createElement('button'), { type: 'submit', textContent: t('lnk.add') });
    box.append(field, add, hint);
    document.body.append(box);
    let target = null;
    const close = () => { box.hidden = true; target = null; };
    ['keydown', 'keyup', 'keypress'].forEach(type => field.addEventListener(type, event => {
        event.stopPropagation();  // la saisie ne déclenche pas les raccourcis de Nodz
        if (type === 'keydown' && event.key === 'Escape') close();
    }));
    document.addEventListener('pointerdown', event => {
        if (!box.hidden && !box.contains(event.target) && !event.target.closest?.('#gardien-nodebar')) close();
    }, true);
    box.addEventListener('submit', event => {
        event.preventDefault();
        const value = field.value.trim().replace(/^["']|["']$/g, '');  // un chemin copié « entre guillemets » (Windows)
        if (!target?.isConnected || !value) return close();
        const web = isWeb(value) || /^[\w-]+(\.[\w-]+)+(\/\S*)?$/.test(value);  // exemple.com/page : une adresse web
        const local = /^(file:|[A-Za-z]:\\|\\\\|~?\/)/.test(value);
        if (!web && !local) {
            say(t('lnk.invalid'), 'error');
            return;
        }
        const text = web && !isWeb(value) ? `https://${value}` : value;
        const label = web ? text.replace(/^https?:\/\/(www\.)?/i, '').replace(/\/$/, '') : pathOf(text).split(/[\\/]/).filter(Boolean).pop() || text;
        const input = textOf(target);
        if (input.textContent.trim()) input.append(document.createElement('br'));
        input.append(anchor(text, label));
        target.setAttribute('textcontent', input.innerHTML);
        save(target);
        close();
    });

    function ask(node) {
        target = node;
        const bar = document.getElementById('gardien-nodebar')?.getBoundingClientRect();
        box.style.left = `${Math.round(bar ? bar.left + bar.width / 2 : innerWidth / 2)}px`;
        field.value = '';
        box.hidden = false;
        // sous la barre du node, ou au-dessus quand le dock du bas le cacherait
        const room = innerHeight - 90;
        const below = bar ? bar.bottom + 10 : innerHeight / 3;
        box.style.top = `${Math.round(below + box.offsetHeight > room && bar ? bar.top - 10 - box.offsetHeight : below)}px`;
        field.focus();
    }

    document.addEventListener('gardien-weblink', ({ detail }) => ask(detail.node));
    return { ask, linkify };
}
