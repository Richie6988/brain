// Commentaires des nodes. Une pastille au coin haut droit du node porte le nombre de commentaires ; sur le node
// sélectionné sans commentaire, elle propose d'en écrire (« + »). Elle suit la règle d'attrape : cachée quand le node
// est trop petit à l'écran (KNOB_ROOM). Un clic ouvre le fil du node : lire, écrire, effacer le sien.
// Hors salon, on écrit dans son univers par l'API ; dans un salon, par le relais (signé par le serveur, reçu en direct
// par tous), et on lit l'univers de l'hôte avec le jeton du salon. « @pseudo » cite quelqu'un du salon (complété parmi
// les présents) : s'il est là, il en est prévenu. Le texte est affiché tel quel, jamais en HTML.

import { api } from './api.js';
import { show, setStyle } from './frames.js';
import { t } from './i18n.js';
import { KNOB_ROOM, shapeOf } from './nodebar.js';

const MENTION = /@([\p{L}\p{N}_.-]{1,24})/gu;  // comme toolbox/comments.py
const handle = name => String(name || '').replace(/[^\p{L}\p{N}_.-]+/gu, '_').slice(0, 24);  // pseudo citable

export function createComments({ room, say }) {
    let counts = {};   // N-x → nombre de commentaires
    let thread = null; // { node, items } : le fil ouvert
    const byId = id => document.getElementById(id);
    const scope = () => (room.member() ? `room=${encodeURIComponent(room.token())}` : '');

    async function refresh() {
        try {
            counts = (await api.request('GET', `toolbox/comments${scope() ? `?${scope()}` : ''}`)).counts;
        } catch { /* hors connexion : pas de pastilles */ }
    }

    // --- pastilles, posées à chaque image sur les nodes commentés et sur le node sélectionné
    const layer = Object.assign(document.createElement('div'), { id: 'gardien-comment-badges' });
    document.body.append(layer);
    const badges = new Map();
    function badge(id) {
        if (!badges.has(id)) {
            const b = Object.assign(document.createElement('button'), { type: 'button', className: 'gcm-badge' });
            b.addEventListener('mousedown', event => event.stopPropagation());
            b.addEventListener('click', () => { const node = byId(id); if (node) open(node); });
            layer.append(b);
            badges.set(id, b);
        }
        return badges.get(id);
    }
    (function draw() {
        const selected = typeof selectedNodes !== 'undefined' ? selectedNodes.filter(n => n.isConnected).at(-1) : null;
        const wanted = new Set(Object.keys(counts).filter(id => counts[id] > 0));
        if (selected && !document.body.classList.contains('gardien-reader')) wanted.add(selected.id);
        badges.forEach((b, id) => { if (!wanted.has(id)) { b.remove(); badges.delete(id); } });
        wanted.forEach(id => {
            const node = byId(id), shape = node?.classList.contains('node-group') && shapeOf(node);
            const b = badge(id);
            const r = shape && node.style.display !== 'none' && !node.classList.contains('gardien-filtered') ? shape.getBoundingClientRect() : null;
            const half = r ? Math.max(r.width, r.height) / 2 : 0;
            if (!r || half < KNOB_ROOM || r.right < 0 || r.bottom < 0 || r.left > innerWidth || r.top > innerHeight) return show(b, false);
            const square = node.getAttribute('shape') === 'square';
            const x = square ? r.right : r.left + r.width / 2 + half * Math.SQRT1_2;
            const y = square ? r.top : r.top + r.height / 2 - half * Math.SQRT1_2;
            const n = counts[id] || 0;
            if (b.textContent !== (n ? String(n) : '+')) b.textContent = n ? String(n) : '+';
            b.title = n ? t('cm.title') : t('cm.add');
            b.classList.toggle('empty', !n);
            setStyle(b, 'transform', `translate(${Math.round(x)}px, ${Math.round(y)}px) translate(-50%, -50%)`);
            show(b, true);
        });
        requestAnimationFrame(draw);
    })();

    // --- fil d'un node
    const panel = document.createElement('section');
    panel.id = 'gardien-comments';
    panel.hidden = true;
    panel.innerHTML = `<header><b>${t('cm.title')}</b><span class="gcm-where"></span><button type="button" class="gcm-x" title="${t('room.close')}">×</button></header>`
        + `<ul class="gcm-list"></ul><p class="gcm-none">${t('cm.none')}</p>`
        + `<form class="gcm-form"><textarea maxlength="1000" rows="3" placeholder="${t('cm.placeholder')}" aria-label="${t('cm.title')}"></textarea>`
        + `<ul class="gcm-suggest" hidden></ul><button type="submit">${t('cm.send')}</button></form>`;
    document.body.append(panel);
    const $ = selector => panel.querySelector(selector);
    const field = $('textarea'), suggest = $('.gcm-suggest');

    function line(c) {
        const item = document.createElement('li');
        const head = document.createElement('div');
        const who = Object.assign(document.createElement('b'), { textContent: c.author });
        const when = Object.assign(document.createElement('small'), { textContent: new Date(c.created).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' }) });
        head.append(who, when);
        if (c.mine || c.author_id === room.me()?.id) {
            const erase = Object.assign(document.createElement('button'), { type: 'button', className: 'gcm-erase', textContent: '×', title: t('cm.remove') });
            erase.addEventListener('click', () => remove(c));
            head.append(erase);
        }
        const text = document.createElement('p');
        let at = 0;
        for (const match of c.text.matchAll(MENTION)) {  // texte brut ; les citations surlignées
            text.append(c.text.slice(at, match.index), Object.assign(document.createElement('mark'), { textContent: match[0] }));
            at = match.index + match[0].length;
        }
        text.append(c.text.slice(at));
        item.append(head, text);
        return item;
    }
    function render() {
        if (!thread) return;
        $('.gcm-list').replaceChildren(...thread.items.map(line));
        $('.gcm-none').hidden = thread.items.length > 0;
        $('.gcm-form').hidden = room.reader();
        $('.gcm-list').lastElementChild?.scrollIntoView({ block: 'nearest' });
    }
    async function open(node) {
        const label = (node.querySelector('.node-text-input')?.innerText || node.getAttribute('filename') || node.id).replace(/\s+/g, ' ').trim();
        $('.gcm-where').textContent = ` · ${label.slice(0, 40)}`;
        thread = { node: node.id, items: [] };
        panel.hidden = false;
        render();
        try {
            const query = new URLSearchParams({ node: node.id, ...(scope() ? { room: room.token() } : {}) });
            const { comments } = await api.request('GET', `toolbox/comments?${query}`);
            if (thread?.node === node.id) thread.items = comments;
            render();
        } catch (error) {
            say(t('cm.error', { error: error.message }), 'error');
        }
        if (!room.reader()) field.focus();
    }
    function close() {
        panel.hidden = true;
        thread = null;
        suggest.hidden = true;
    }
    function add(c) {
        counts[c.node] = (counts[c.node] || 0) + 1;
        if (thread?.node === c.node && !thread.items.some(x => x.id === c.id)) {
            thread.items.push(c);
            render();
        }
    }
    async function remove(c) {
        try {
            await api.request('DELETE', `toolbox/comments?id=${c.id}`);
            counts[c.node] = Math.max(0, (counts[c.node] || 1) - 1);
            if (thread) thread.items = thread.items.filter(x => x.id !== c.id);
            render();
        } catch (error) {
            say(t('cm.error', { error: error.message }), 'error');
        }
    }
    async function publish() {
        const text = field.value.trim();
        if (!text || !thread) return;
        field.value = '';
        suggest.hidden = true;
        if (room.live()) return room.comment(thread.node, text);  // revient par le relais, avec son numéro
        try {
            add((await api.request('POST', 'toolbox/comments', { node: thread.node, text })).comment);
        } catch (error) {
            field.value = text;
            say(t('cm.error', { error: error.message }), 'error');
        }
    }

    // --- « @ » : les pseudos des présents, complétés
    const typed = () => field.value.slice(0, field.selectionStart).match(/@([\p{L}\p{N}_.-]*)$/u);
    function propose() {
        const match = typed();
        const names = match ? room.names().map(handle).filter(n => n.toLowerCase().startsWith(match[1].toLowerCase())) : [];
        suggest.replaceChildren(...names.slice(0, 6).map(name => {
            const item = Object.assign(document.createElement('li'), { textContent: `@${name}` });
            item.addEventListener('mousedown', event => {
                event.preventDefault();
                pick(name);
            });
            return item;
        }));
        suggest.hidden = !names.length;
    }
    function pick(name) {
        const match = typed();
        if (!match) return;
        const end = field.selectionStart, start = end - match[0].length;
        field.value = `${field.value.slice(0, start)}@${name} ${field.value.slice(end)}`;
        field.selectionStart = field.selectionEnd = start + name.length + 2;
        suggest.hidden = true;
    }
    field.addEventListener('input', propose);
    field.addEventListener('keydown', event => {
        if (event.key === 'Escape') return close();
        if ((event.key === 'Enter' || event.key === 'Tab') && !suggest.hidden) {
            event.preventDefault();
            return pick(suggest.firstElementChild.textContent.slice(1));
        }
        if (event.key === 'Enter' && !event.shiftKey) {
            event.preventDefault();
            publish();
        }
    });
    $('.gcm-form').addEventListener('submit', event => {
        event.preventDefault();
        publish();
    });
    $('.gcm-x').addEventListener('click', close);

    // --- en direct : un commentaire du salon ; être cité
    room.on('comment', (c, from) => {
        add(c);
        const me = room.me();
        if (me && from?.id !== me.id && c.mentions.some(m => m.toLowerCase() === handle(me.name).toLowerCase())) {
            say(t('cm.mentioned', { name: c.author, text: c.text.slice(0, 80) }));
        }
    });
    room.on('ready', refresh);  // entrée dans un salon : les commentaires de l'univers de l'hôte

    return { refresh };
}
