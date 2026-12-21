// Salons multijoueur. L'hôte ouvre sa dimension par un lien (bouton Inviter) ; ceux qui le suivent voient son
// univers, les curseurs nommés de chacun et chaque geste en direct, et peuvent l'éditer. Le navigateur de l'hôte fait
// autorité : chaque sauvegarde de Nodz (/save-node/, /delete/) part aussi dans le salon ; l'hôte applique celles des
// autres et les enregistre dans son univers ; un invité n'écrit jamais rien sur le serveur pendant le salon, ni dans
// son propre univers. Le serveur relaie et signe chaque message de son auteur (toolbox/rooms.py). Tout ce qui vient
// d'un autre compte est nettoyé avant d'entrer dans la page (texte du node, couleur, image, dessin).
// Chacun choisit son pseudo et son avatar (gardés dans ce navigateur) : le serveur les nettoie et garde seul l'identité
// du compte et la marque d'hôte.

import { api, csrfToken } from './api.js';
import { t } from './i18n.js';
import { createPublish } from './publish.js';
import { createRoomTools } from './roomtools.js';
import { KEYS } from './side.js';

const BASE = document.documentElement.dataset.base || '';
const COLORS = ['#FF6B6B', '#FFD93D', '#33FF99', '#4D96FF', '#C77DFF', '#FF9F45', '#4DD4C6', '#F15BB5'];
// Avatars du salon : une couleur et un dessin chacun (la liste est aussi celle du serveur, rooms.AVATARS). Deux tons :
// la forme teintée, le trait et les yeux pleins, lisibles de 13 px (curseur) à 20 px (choix).
const T = 'fill="currentColor" fill-opacity=".28"', D = 'fill="currentColor" stroke="none"';
const AVATARS = {
    fox: [t('room.av.fox'), '#FF9F45', `<path ${T} d="M3.5 4l5 4.2h7l5-4.2-1.3 8.6L12 20.5l-7.2-7.9z"/><path d="M8.6 14.6l3.4 5.9 3.4-5.9"/><circle ${D} cx="9.2" cy="11.6" r="1.2"/><circle ${D} cx="14.8" cy="11.6" r="1.2"/>`],
    owl: [t('room.av.owl'), '#C77DFF', `<path ${T} d="M5.5 6.5L8 8.2c1-.6 2.4-.9 4-.9s3 .3 4 .9l2.5-1.7v8a6.5 6.5 0 0 1-13 0z"/><circle cx="9.3" cy="12" r="2.4"/><circle cx="14.7" cy="12" r="2.4"/><circle ${D} cx="9.3" cy="12" r="1"/><circle ${D} cx="14.7" cy="12" r="1"/><path ${D} d="M11 15.2h2L12 17z"/>`],
    cat: [t('room.av.cat'), '#4DD4C6', `<path ${T} d="M5 3.8l3.6 4.4h6.8L19 3.8v9.7a7 6.6 0 0 1-14 0z"/><ellipse ${D} cx="9.4" cy="12.6" rx="1.1" ry="1.5"/><ellipse ${D} cx="14.6" cy="12.6" rx="1.1" ry="1.5"/><path ${D} d="M11 15.4h2L12 16.6z"/><path d="M12 16.6v.8l-1.6 1M12 17.4l1.6 1M3 15.5l4 .4M21 15.5l-4 .4"/>`],
    bot: [t('room.av.bot'), '#4D96FF', `<rect ${T} x="4.5" y="8" width="15" height="11.5" rx="3.5"/><path d="M12 4.6V8M2.5 12.5v3M21.5 12.5v3M9.5 16.3h5"/><circle ${D} cx="12" cy="3.8" r="1.3"/><circle ${D} cx="9" cy="12.6" r="1.5"/><circle ${D} cx="15" cy="12.6" r="1.5"/>`],
    star: [t('room.av.star'), '#FFD93D', `<path ${T} d="M12 2.8l2.7 5.6 6.1.8-4.5 4.2 1.2 6.1L12 16.5l-5.5 3 1.2-6.1-4.5-4.2 6.1-.8z"/><circle ${D} cx="10" cy="11.6" r="1"/><circle ${D} cx="14" cy="11.6" r="1"/><path d="M10.6 14.1c.8.6 2 .6 2.8 0"/>`],
    leaf: [t('room.av.leaf'), '#33FF99', `<path ${T} d="M4.5 19.5C4.5 11 9.5 4.6 20 3.5c-.6 10.6-6.6 16-15.5 16z"/><path d="M4.5 19.5l9.5-9.5M9.6 14.4l-.3-3.6M12 12l3.6.2"/>`],
    wave: [t('room.av.wave'), '#7FB3FF', `<path ${T} d="M2.5 13.5c2-3.3 4.4-5 7-5 4.1 0 4.8 4.4 8.2 4.4 1.4 0 2.6-.7 3.8-2v8.6h-19z"/><path d="M2.5 13.5c2-3.3 4.4-5 7-5 4.1 0 4.8 4.4 8.2 4.4 1.4 0 2.6-.7 3.8-2M2.5 18c2-1.6 3.8-2.3 5.5-2.3 3 0 4 2 6.6 2 1.4 0 2.6-.6 3.9-1.5"/>`],
    flame: [t('room.av.flame'), '#FF6B6B', `<path ${T} d="M12 2.5c1.2 4.2 6.5 6.4 6.5 11.7a6.5 6.5 0 0 1-13 0c0-3.2 2-4.6 3.1-7.6 1 2 2.1 3 3.3 3 .3-2.6.3-4.8.1-7.1z"/><path ${D} d="M12 20.3a2.8 2.8 0 0 1-2.8-2.8c0-1.9 1.6-2.7 2.3-4.7.7 1.5 3.3 2.6 3.3 4.7a2.8 2.8 0 0 1-2.8 2.8z" fill-opacity=".85"/>`],
};
const glyph = key => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${(AVATARS[key] || AVATARS.star)[2]}</svg>`;
const PROFILE = 'gardien-room-profile';
const COPY = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="8.5" y="8.5" width="11" height="11" rx="2.5"/><path d="M15.5 8.5V6.5a2 2 0 0 0-2-2h-7a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h2"/></svg>';
const BLOCK = 10000;  // plage d'identifiants de nodes et de liens propre à chaque invité : pas de collision
const TAGS = new Set(['B', 'STRONG', 'I', 'EM', 'U', 'S', 'STRIKE', 'SPAN', 'FONT', 'DIV', 'P', 'BR', 'UL', 'OL', 'LI', 'A',
    'CODE', 'PRE', 'H1', 'H2', 'H3', 'SUB', 'SUP', 'BLOCKQUOTE', 'HR']);
const DROP = new Set(['SCRIPT', 'STYLE', 'IFRAME', 'OBJECT', 'EMBED', 'SVG', 'MATH', 'TEMPLATE', 'LINK', 'META', 'IMG', 'VIDEO', 'AUDIO']);

// Texte d'un node venu d'un autre compte : seulement la mise en forme de Nodz (gras, couleurs, listes, liens web).
export function clean(markup) {
    const doc = new DOMParser().parseFromString(`<body>${markup ?? ''}</body>`, 'text/html');  // inerte : rien ne s'exécute
    const walk = parent => [...parent.children].forEach(el => {
        const tag = el.tagName.toUpperCase();
        if (DROP.has(tag)) return el.remove();
        walk(el);
        if (!TAGS.has(tag)) return el.replaceWith(...el.childNodes);
        [...el.attributes].forEach(({ name }) => {
            const kept = name === 'style' || (tag === 'FONT' && ['color', 'size', 'face'].includes(name)) || (tag === 'A' && name === 'href');
            if (!kept) el.removeAttribute(name);
        });
        if (/url\(|expression|javascript:|@import/i.test(el.getAttribute('style') || '')) el.removeAttribute('style');
        if (tag === 'A') {
            if (!/^https?:\/\//i.test(el.getAttribute('href') || '')) el.removeAttribute('href');
            el.setAttribute('target', '_blank');
            el.setAttribute('rel', 'noopener noreferrer');
        }
    });
    walk(doc.body);
    return doc.body.innerHTML;
}

const number = value => (Number.isFinite(Number(value)) ? Number(value) : 0);
const localUrl = value => (typeof value === 'string' && (/^\/(?!\/)/.test(value) || value.startsWith(`${location.origin}/`) || /^data:image\/(png|jpe?g|gif|webp);/.test(value)) ? value : '');
const drawing = value => {
    try {
        const parsed = JSON.parse(value || '[]');
        return typeof parsed === 'object' && parsed ? JSON.stringify(parsed) : '[]';
    } catch {
        return '[]';
    }
};

export function createRoom({ bridge, say }) {
    let socket = null, me = null, room = null, role = null, applying = 0, layer = null, following = null, moving = false;
    // Mon pseudo et mon avatar : choisis une fois, gardés dans ce navigateur (vide : le nom du compte).
    let profile = { name: '', avatar: Object.keys(AVATARS)[Math.floor(Math.random() * 8)] };
    try {
        profile = { ...profile, ...JSON.parse(localStorage.getItem(PROFILE) || '{}') };
    } catch { /* stockage indisponible : un avatar au hasard pour cette visite */ }
    const colorOf = who => AVATARS[who.avatar]?.[1] || COLORS[who.id % COLORS.length];
    let hostLayer = null;  // chez un invité : la dimension de l'hôte (son numéro), celle de toutes les vues du salon
    let greeted = false;  // invité : « Tu es dans le salon de X », une fois
    const here = () => (role === 'member' ? hostLayer : layerNumber);
    const people = new Map();  // id du compte → { name, host, color, cursor, at, view }
    const slots = new Map();   // id d'un invité → son rang (sa plage d'identifiants)
    const byId = id => document.getElementById(id);
    const send = message => { if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify(message)); };

    // --- relais des sauvegardes de Nodz ; un invité n'écrit rien sur le serveur (seuls l'API et la déconnexion passent)
    const nativeFetch = window.fetch;
    window.fetch = (url, options = {}) => {
        if (!socket && role !== 'member') return nativeFetch(url, options);
        const path = String(url).split('?')[0], method = (options.method || 'GET').toUpperCase();
        if (method === 'POST' && !applying && typeof options.body === 'string') {
            if (path.endsWith('/save-node/')) send({ t: 'save', data: JSON.parse(options.body) });
            else if (path.endsWith('/delete/')) send({ t: 'delete', data: JSON.parse(options.body) });
            if (/\/(save-node|delete)\/$/.test(path)) later();
        }
        if (role === 'member' && method !== 'GET' && !/\/api\/v1\/|\/logout\//.test(path)) {
            return Promise.resolve(new Response('{"message":"salon"}', { headers: { 'Content-Type': 'application/json' } }));
        }
        return nativeFetch(url, options);
    };

    // --- l'univers des autres, appliqué sans être renvoyé ; chez l'hôte, enregistré
    function quietly(fn) {
        const loading = isLoading;
        applying += 1;
        isLoading = true;  // ni sauvegarde ni historique pendant la pose
        try {
            fn();
        } finally {
            isLoading = loading;
            applying -= 1;
        }
    }

    // Un node décrit comme dans une sauvegarde de Nodz : posé (ou remplacé) avec ses champs vérifiés.
    function place(d, trusted) {
        const id = `N-${parseInt(d.id, 10)}`;
        if (!/^N-\d+$/.test(id)) return null;
        const old = byId(id);
        if (old?.contains(document.activeElement)) return null;  // quelqu'un écrit dans ce node ici : sa frappe d'abord
        const keep = name => old?.getAttribute(name) ?? '';
        const node = {
            node_id: parseInt(d.id, 10), x_coordinate: number(d.x), y_coordinate: number(d.y),
            radius: Math.min(2000, Math.max(10, number(d.radius) || 60)), ratio: number(d.ratio),
            type: /^[a-z0-9_-]{1,20}$/.test(d.type || '') ? d.type : 'text',
            color: /^#[0-9a-f]{3,8}$/i.test(d.color || '') ? d.color : '#33FF99',
            shape: ['circle', 'square', 'none'].includes(d.shape) ? d.shape : 'circle',
            layer__layer_id: layerNumber, text_content: clean(d.textContent),
            image_content: d.imgContent === keep('imagecontent') ? keep('imagecontent') : localUrl(d.imgContent),
            canvas_content: drawing(d.canvasContent),
            // Fichiers et portails : ceux de l'univers de l'hôte ; un invité ne les change pas.
            file_name: trusted ? String(d.fileName || '') : keep('filename'), file: trusted ? String(d.file || '') : keep('file'),
            quantum: trusted ? drawing(d.quantum) : keep('quantum') || '[]',
            notification: /^\d{2}-\d{2}-\d{4} \d{2}:\d{2}$/.test(d.notification || '') ? d.notification : '',
            lock: String(d.lock) === '1' || d.lock === true,
        };
        if (old) {
            JSON.parse(old.getAttribute('links') || '[]').map(byId).filter(Boolean).forEach(link => {
                const other = byId(link.getAttribute('Node1') === id ? link.getAttribute('Node2') : link.getAttribute('Node1'));
                if (other) {
                    other.setAttribute('links', JSON.stringify(JSON.parse(other.getAttribute('links') || '[]').filter(l => l !== link.id)));
                    other.setAttribute('siblings', JSON.stringify(JSON.parse(other.getAttribute('siblings') || '[]').filter(n => n !== id)));
                }
                byId(`grad${link.id}`)?.remove();
                link.remove();
            });
            selectedNodes.splice(0, selectedNodes.length, ...selectedNodes.filter(n => n !== old));
            if (currentNode === old) currentNode = null;
            old.remove();
        }
        displayNode(node);
        return byId(id);
    }

    function tie(l) {
        const id = `L-${parseInt(l.linkid, 10)}`, a = byId(l.linkA), b = byId(l.linkB);
        if (/^L-\d+$/.test(id) && !byId(id) && a?.classList.contains('node-group') && b?.classList.contains('node-group')) createLink(a, b, id);
    }

    function apply(data, trusted) {
        if (!Array.isArray(data)) return;
        let node = null;
        quietly(() => {
            const entry = data.find(d => d && 'id' in d);
            if (entry) node = place(entry, trusted);
            data.filter(d => d && 'linkid' in d).forEach(tie);
        });
        if (role === 'host' && node) {
            applying += 1;
            try {
                save(node);  // dans l'univers de l'hôte, sans le renvoyer au salon
            } finally {
                applying -= 1;
            }
        }
    }

    // Un node verrouillé ne se supprime que par l'hôte : chez l'hôte, la suppression venue d'un autre est ignorée (le
    // node et ses liens restent, son auteur les reçoit de nouveau) ; chez un invité, elle est refusée sur place.
    const locked = node => node?.getAttribute('lock') === '1';
    let erase = nodes => deleteNode(nodes);  // la vraie suppression de Nodz (un invité remplace deleteNode)
    function remove(data, sender) {
        if (!Array.isArray(data)) return;
        if (role === 'host' && !sender?.host) {
            const kept = data.filter(d => d && 'id' in d).map(d => byId(`N-${parseInt(d.id, 10)}`)).filter(locked);
            if (kept.length) {
                const ties = new Set(kept.flatMap(n => JSON.parse(n.getAttribute('links') || '[]')).map(id => parseInt(id.slice(2), 10)));
                data = data.filter(d => !(d && (kept.some(n => n.id === `N-${parseInt(d.id, 10)}`) || ties.has(parseInt(d.linkid, 10)))));
                kept.forEach(n => send({ t: 'save', to: sender.id, data: [describe(n), ...JSON.parse(n.getAttribute('links') || '[]').map(byId).filter(Boolean)
                    .map(l => ({ linkid: parseInt(l.id.slice(2), 10), linkA: l.getAttribute('Node1'), linkB: l.getAttribute('Node2') }))] }));
                say(t('room.lockedKept', { name: sender.name }));
            }
        }
        applying += 1;
        try {
            const nodes = data.filter(d => d && 'id' in d).map(d => byId(`N-${parseInt(d.id, 10)}`)).filter(n => n?.classList.contains('node-group'));
            if (nodes.length) erase(nodes);
            else data.filter(d => d && 'linkid' in d).map(d => byId(`L-${parseInt(d.linkid, 10)}`)).filter(Boolean).forEach(deleteLink);
            // Chez l'hôte, la suppression est aussi enregistrée telle quelle : un lien déjà retiré de la page (node
            // reposé entre-temps) n'aurait sinon jamais été archivé.
            if (role === 'host') {
                deleteFetch(data.filter(d => d && ('id' in d || 'linkid' in d)).map(d => ('id' in d ? { id: parseInt(d.id, 10) } : { linkid: parseInt(d.linkid, 10) }))
                    .filter(d => Number.isInteger(d.id ?? d.linkid)));
            }
        } finally {
            applying -= 1;
        }
    }

    // --- l'état complet de la dimension de l'hôte, pour un invité qui arrive (ou quand l'hôte change de dimension)
    const view = () => {
        const a = { x: (0 - centerX + parseFloat(root.getAttribute('x'))) / currentZoom, y: -(0 - centerY - parseFloat(root.getAttribute('y'))) / currentZoom };
        const b = { x: (innerWidth - centerX + parseFloat(root.getAttribute('x'))) / currentZoom, y: -(innerHeight - centerY - parseFloat(root.getAttribute('y'))) / currentZoom };
        return { x0: a.x, x1: b.x, y0: Math.min(a.y, b.y), y1: Math.max(a.y, b.y) };
    };
    const describe = node => ({
        id: parseInt(node.id.slice(2), 10), x: Math.round(node.getAttribute('x')), y: Math.round(node.getAttribute('y')),
        type: node.getAttribute('type'), color: node.getAttribute('color'), shape: node.getAttribute('shape'),
        radius: node.children[1].getAttribute('r'), ratio: node.getAttribute('ratio') || 0, textContent: node.getAttribute('textcontent'),
        imgContent: node.getAttribute('imagecontent'), canvasContent: node.getAttribute('canvascontent'), fileName: node.getAttribute('filename'),
        file: node.getAttribute('file'), quantum: node.getAttribute('quantum'), notification: node.getAttribute('notification'), lock: node.getAttribute('lock'),
    });
    function share(to) {
        if (!slots.has(to) && to) slots.set(to, slots.size + 1);
        const top = Math.max(Number(nodeCounter) || 0, Number(linkCounter) || 0);
        send({
            t: 'state', to, base: to ? top + BLOCK * slots.get(to) : undefined, view: view(), layer: layerNumber,
            dimension: layers.find(l => l.id === layerNumber)?.name || '',
            nodes: [...universe.querySelectorAll('.node-group')].map(describe),
            links: [...universe.querySelectorAll('.link')].map(l => ({ linkid: parseInt(l.id.slice(2), 10), linkA: l.getAttribute('Node1'), linkB: l.getAttribute('Node2') })),
        });
    }
    function settle(m) {
        quietly(() => {
            rebootUniverse();
            (m.nodes || []).forEach(d => place(d, true));
            (m.links || []).forEach(tie);
        });
        if (m.base) nodeCounter = linkCounter = m.base;
        layer = m.dimension;
        hostLayer = m.layer;
        render();
        // Nouvelle dimension : on suit toujours la même personne (sa dernière vue dans cette dimension), sinon la vue de l'hôte.
        const leader = people.get(following);
        if (leader?.view && leader.layer === hostLayer) follow(leader.view);
        else if (m.view) bridge.frame(m.view, 0);
    }

    // --- présence : curseurs nommés, vues (pour « suivre »)
    const overlay = document.createElement('div');
    overlay.id = 'gardien-room-cursors';
    document.body.append(overlay);
    function meet(who) {
        if (!who || who.id === me?.id) return null;
        if (!people.has(who.id)) {
            const cursor = document.createElement('div');
            cursor.className = 'gsal-cursor';
            cursor.innerHTML = '<svg viewBox="0 0 16 20" aria-hidden="true"><path d="M1 1l14 9-6.5 1.5L5.5 19z"/></svg><span><i></i><b></b></span>';
            cursor.hidden = true;
            overlay.append(cursor);
            people.set(who.id, { ...who, cursor });
        }
        const person = people.get(who.id);
        if (!person.color || person.name !== who.name || person.avatar !== who.avatar) dress(Object.assign(person, who, { color: colorOf(who) }));
        return person;
    }
    // Pseudo, avatar et couleur sur le curseur et dans la liste (un « profile » les change en route).
    function dress(person) {
        person.cursor.style.setProperty('--gsal-color', person.color);
        person.cursor.querySelector('i').innerHTML = person.avatar ? glyph(person.avatar) : '';
        person.cursor.querySelector('b').textContent = person.name;
        render();
    }
    function forget(id) {
        people.get(id)?.cursor.remove();
        people.delete(id);
        if (following === id) following = null;
        render();
    }
    (function draw() {
        people.forEach(p => {
            if (!p.at) return;
            const x = p.at.x * currentZoom - parseFloat(root.getAttribute('x')) + centerX;
            const y = -p.at.y * currentZoom + parseFloat(root.getAttribute('y')) + centerY;
            p.cursor.hidden = false;
            p.cursor.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
        });
        requestAnimationFrame(draw);
    })();
    let lastCursor = 0, lastView = '';
    document.addEventListener('pointermove', event => {
        if (!socket || performance.now() - lastCursor < 50) return;
        lastCursor = performance.now();
        const x = (event.clientX - centerX + parseFloat(root.getAttribute('x'))) / currentZoom;
        const y = -(event.clientY - centerY - parseFloat(root.getAttribute('y'))) / currentZoom;
        send({ t: 'cursor', x: Math.round(x), y: Math.round(y) });
    });
    setInterval(() => {
        if (!socket || isLoading) return;  // pendant un chargement de dimension, la vue ne veut rien dire
        if (role === 'host' && layer !== null && layer !== layerNumber) {  // l'hôte change de dimension : le salon le suit
            layer = layerNumber;
            share();  // l'état d'abord, puis la vue : on ne suit jamais quelqu'un dans une dimension qu'on n'a pas
        }
        const v = view(), key = JSON.stringify([...Object.values(v).map(Math.round), here()]);
        if (key !== lastView) send({ t: 'view', ...v, layer: here() });
        lastView = key;
    }, 700);
    // La caméra rejoint la dernière vue reçue ; une vue arrivée pendant le travelling est jouée juste après.
    let next = null;
    async function follow(v) {
        next = v;
        if (moving) return;
        moving = true;
        try {
            while (next && following) {
                const target = next;
                next = null;
                await bridge.frame(target, 0);
            }
        } finally {
            moving = false;
        }
    }

    // Frappe en direct : le texte d'un node apparaît chez les autres pendant qu'on l'écrit (au plus tous les 120 ms,
    // la dernière frappe toujours envoyée).
    let typing = null, typed = 0;
    document.addEventListener('input', event => {
        const node = event.target.isContentEditable && event.target.closest?.('.node-group');
        if (!socket || !node) return;
        typing = { t: 'type', id: node.id, html: event.target.innerHTML };
        typed ||= setTimeout(() => {
            typed = 0;
            send(typing);
        }, 120);
    }, true);

    function receive(m) {
        const who = m.from?.id === me?.id ? null : m.from;
        if (m.t === 'welcome') {
            me = m.me;
            room = { ...room, ...m.room };
            role = me.host ? 'host' : 'member';
            layer = role === 'host' ? layerNumber : layer;
            if (role === 'member' && !greeted) say(t(room.reader ? 'room.insideRead' : 'room.inside', { name: room.host }), 'guide');
            greeted = true;  // une reconnexion ne le redit pas
            send({ t: 'hello' });
            return render();
        }
        const person = meet(who);
        if (!person) return;
        if (m.t === 'join') say(t('room.joined', { name: who.name }));
        else if (m.t === 'profile') render();  // meet() a déjà repris son pseudo et son avatar
        else if (m.t === 'hello') {
            send({ t: 'view', ...view(), layer: here() });  // il nous voit aussitôt
            if (role === 'host' && !who.host) share(who.id);
            if (role === 'host') tools.welcome(who.id);  // minuteur et vote en cours
        } else if (m.t === 'leave') {
            say(who.host ? t('room.hostLeft') : t('room.left', { name: who.name }));
            forget(who.id);
        } else if (m.t === 'state' && role === 'member') settle(m);
        else if (m.t === 'save') {
            apply(m.data, who.host);
            later();
        } else if (m.t === 'delete') {
            remove(m.data, who);
            later();
        }
        else if (m.t === 'type') {
            const input = byId(String(m.id))?.children[0]?.children[0];
            if (input && input !== document.activeElement && input.closest('.node-group')) input.innerHTML = clean(m.html);
        } else if (m.t === 'cursor') person.at = { x: number(m.x), y: number(m.y) };
        else if (m.t === 'view') {
            person.view = { x0: number(m.x0), x1: number(m.x1), y0: number(m.y0), y1: number(m.y1) };
            person.layer = m.layer;
            // Seulement dans la même dimension ; sinon l'état de la nouvelle dimension arrive et la caméra le rejoindra.
            if (following === who.id && person.layer === here()) follow(person.view);
        } else if (m.t === 'gather' && who.host) {  // l'hôte amène chacun à sa vue, une fois (suivre reste tel quel)
            say(t('room.gathered', { name: who.name }));
            if (m.layer === here()) bridge.frame({ x0: number(m.x0), x1: number(m.x1), y0: number(m.y0), y1: number(m.y1) }, 0);
        } else if (m.t === 'kick') {
            if (m.user === me.id) end(t('room.kicked'));
            else forget(m.user);
        } else if (m.t === 'close') {
            end(t('room.closed'));
            if (invite()) panel.hidden = false;  // un visiteur voit tout de suite où créer son propre univers
        }
        else if (['timer', 'poll', 'vote'].includes(m.t)) tools.receive(m, who);
    }

    function connect(token) {
        const scheme = location.protocol === 'https:' ? 'wss' : 'ws';
        const chosen = new URLSearchParams({ name: profile.name, avatar: profile.avatar });
        socket = new WebSocket(`${scheme}://${location.host}${BASE}/ws/room/${encodeURIComponent(token)}/?${chosen}`);
        socket.addEventListener('message', event => {
            try {
                receive(JSON.parse(event.data));
            } catch (error) {
                console.error('salon :', error);
            }
        });
        socket.addEventListener('close', () => {
            if (!socket) return;
            socket = null;
            if (role === 'member') end(t('room.lost'));
            if (invite()) panel.hidden = false;
            render();
        });
    }

    function end(message) {
        const open = socket;
        socket = null;
        open?.close();
        people.forEach((_, id) => forget(id));
        tools.reset();
        if (message) say(message);
        render();
    }

    // --- lien de lecture : on regarde sans rien changer. Le serveur ne relaie déjà rien d'autre que la présence ; la
    // page, elle, ne laisse ni écrire, ni créer, ni déplacer (les nodes ne prennent plus la souris : glisser déplace la
    // vue), seules les touches de déplacement et Échap passent.
    function watchOnly() {
        document.body.classList.add('gardien-reader');
        const stop = event => {
            event.preventDefault();
            event.stopImmediatePropagation();
        };
        document.addEventListener('keydown', event => {
            if (!event.target.closest?.('input, textarea') && !KEYS.has(event.key) && event.key !== 'Escape') stop(event);
        }, true);
        ['dblclick', 'drop', 'paste'].forEach(type => document.addEventListener(type, event => {
            if (!event.target.closest?.('#gardien-room, input, textarea')) stop(event);
        }, true));
        say(t('room.readerSay'));
    }

    // --- panneau du salon (bouton Inviter, l'ancien Partager de Nodz)
    const panel = document.createElement('section');
    panel.id = 'gardien-room';
    panel.className = 'nz-panel';
    panel.hidden = true;
    panel.innerHTML = `<header><b>${t('room.title')}</b><span class="gsal-where"></span><button type="button" class="nz-x" title="${t('room.close')}" aria-label="${t('room.close')}"></button></header>`
        + `<div class="gsal-me"><div class="gsal-avatars" role="radiogroup" aria-label="${t('room.avatar')}"></div>`
        + `<input class="gsal-name" maxlength="24" placeholder="${t('room.namePh')}" aria-label="${t('room.name')}"></div>`
        + `<p class="gsal-intro">${t('room.intro')}</p>`
        + ['link', 'linkRead'].map(key => `<div class="gsal-link" data-link="${key}"><small>${t(`room.${key}`)}</small><input readonly aria-label="${t(`room.${key}`)}">`
            + `<button type="button" class="gsal-copy">${COPY}${t('room.copy')}</button></div>`).join('')
        + '<ul class="gsal-people"></ul>'
        + '<div class="gsal-tools"></div>'
        + `<details class="gsal-activity"><summary>${t('room.activity')}</summary><ol></ol></details>`
        + `<div class="gsal-actions"><button type="button" class="gsal-gather" title="${t('room.gatherTitle')}">${t('room.gather')}</button><button type="button" class="gsal-open">${t('room.open')}</button><button type="button" class="gsal-end">${t('room.end')}</button><button type="button" class="gsal-leave">${t('room.leave')}</button></div>`;
    document.body.append(panel);
    const $ = selector => panel.querySelector(selector);
    // Minuteur et vote (roomtools.js) : commandes de l'hôte dans le panneau, affichage pour tous.
    const tools = createRoomTools({ send, say, bridge, host: () => !!socket && role === 'host', voter: () => !!socket && !room?.reader, me: () => me });
    tools.mount($('.gsal-tools'));
    // Choisir son avatar et son pseudo : gardés ici, envoyés au salon s'il est ouvert.
    function choose(changes) {
        profile = { ...profile, ...changes };
        try {
            localStorage.setItem(PROFILE, JSON.stringify(profile));
        } catch { /* stockage indisponible : le choix vaut pour cette visite */ }
        if (me) {
            me = { ...me, avatar: profile.avatar, name: profile.name.trim().replace(/\s+/g, ' ').slice(0, 24) || me.name };
            send({ t: 'profile', name: profile.name, avatar: profile.avatar });
        }
        render();
    }
    $('.gsal-avatars').append(...Object.entries(AVATARS).map(([key, [label, color]]) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.dataset.avatar = key;
        button.title = label;
        button.setAttribute('role', 'radio');
        button.style.setProperty('--gsal-color', color);
        button.innerHTML = glyph(key);
        button.addEventListener('click', () => choose({ avatar: key }));
        return button;
    }));
    $('.gsal-name').value = profile.name;
    $('.gsal-name').addEventListener('change', event => choose({ name: event.target.value }));
    $('.gsal-name').addEventListener('keydown', event => { if (event.key === 'Enter') event.target.blur(); });
    // Avec ou sans compte ; le second lien ne donne que la lecture. Salon ouvert au web (deploy/share.sh) : l'adresse du tunnel.
    const origin = document.getElementById('log')?.dataset.public || `${location.origin}${BASE}`;
    const link = key => room && `${origin}/r/${encodeURIComponent(key === 'linkRead' ? room.view_token : room.token)}`;
    const publish = createPublish({ say, origin });
    panel.append(publish.element);  // après le salon : une autre façon de partager
    function render() {
        const live = !!socket, host = role !== 'member';
        const hostName = [...people.values()].find(p => p.host)?.name || room?.host || '';  // son pseudo dès qu'il est là
        $('.gsal-where').textContent = !room ? '' : host ? ` · ${layers.find(l => l.id === layerNumber)?.name || ''}`
            : ` ${t('room.of', { name: hostName })}${layer ? ` · ${layer}` : ''}${room.reader ? ` · ${t('room.readOnly')}` : ''}`;
        $('.gsal-intro').hidden = live || !host;
        panel.querySelectorAll('.gsal-link').forEach(row => {
            row.hidden = !live || !host;
            row.querySelector('input').value = link(row.dataset.link) || '';
        });
        $('.gsal-open').hidden = live || !host;
        $('.gsal-end').hidden = !live || !host;
        $('.gsal-gather').hidden = !live || !host || !people.size;
        $('.gsal-activity').hidden = !live;
        $('.gsal-leave').hidden = host;
        $('.gsal-leave').textContent = invite() ? t('room.ownUniverse') : t('room.leave');
        publish.render(host);
        panel.querySelectorAll('.gsal-avatars button').forEach(b => b.setAttribute('aria-checked', String(b.dataset.avatar === profile.avatar)));
        const list = $('.gsal-people');
        list.replaceChildren();
        if (live && me) list.append(row({ ...me, color: colorOf(me) }, true));
        people.forEach((p, id) => list.append(row({ ...p, id })));
        const button = byId('shareButton');
        button?.classList.toggle('gardien-room-live', live);
        button?.setAttribute('data-count', live ? String(people.size + 1) : '');
        tools.render();
    }
    function row(p, self = false) {
        const item = document.createElement('li');
        const dot = document.createElement('i');
        dot.style.setProperty('--gsal-color', p.color);
        dot.innerHTML = p.avatar ? glyph(p.avatar) : '';
        const name = document.createElement('span');
        name.textContent = `${p.name}${p.host ? ` · ${t('room.host')}` : ''}${p.reader ? ` · ${t('room.readOnly')}` : ''}${self ? ` (${t('room.you')})` : ''}`;
        item.append(dot, name);
        if (!self) {
            const look = document.createElement('button');
            look.type = 'button';
            look.textContent = following === p.id ? t('room.following') : t('room.follow');
            look.title = t('room.followTitle');
            look.classList.toggle('on', following === p.id);
            look.addEventListener('click', () => {
                following = following === p.id ? null : p.id;
                if (following && p.view && p.layer === here()) follow(p.view);
                render();
            });
            item.append(look);
            if (role === 'host') {
                const kick = document.createElement('button');
                kick.type = 'button';
                kick.textContent = t('room.kick');
                kick.addEventListener('click', () => {
                    send({ t: 'kick', user: p.id });
                    forget(p.id);
                });
                item.append(kick);
            }
        }
        return item;
    }
    // Suivre s'arrête dès qu'on bouge soi-même la caméra (molette, glissé).
    svg.addEventListener('wheel', event => { if (event.isTrusted && following) { following = null; render(); } }, { passive: true });
    svg.addEventListener('mousedown', event => { if (event.isTrusted && following) { following = null; render(); } });

    $('.nz-x').addEventListener('click', () => { panel.hidden = true; });
    panel.querySelectorAll('.gsal-link').forEach(row => row.querySelector('.gsal-copy').addEventListener('click', async () => {
        try {
            await navigator.clipboard.writeText(link(row.dataset.link));
            say(t('room.copied'));
        } catch {
            row.querySelector('input').select();
        }
    }));
    $('.gsal-open').addEventListener('click', async () => {
        try {
            room = (await api.request('POST', 'toolbox/rooms', {})).room;
            role = 'host';
            connect(room.token);
            render();
            document.dispatchEvent(new CustomEvent('gardien-room-opened'));  // missions de prise en main
        } catch (error) {
            say(`${t('room.title')} : ${error.message}`, 'error');
        }
    });
    $('.gsal-end').addEventListener('click', async () => {
        send({ t: 'close' });
        end();
        room = null;
        await api.request('DELETE', 'toolbox/rooms').catch(() => {});
        render();
    });
    // Activité : les derniers gestes tracés par le serveur (qui a créé, modifié, supprimé quel node) ; un clic y mène.
    let pending = 0;
    async function activity() {
        const list = $('.gsal-activity ol');
        if (!$('.gsal-activity').open || !room) return;
        try {
            const rows = (await api.request('GET', `toolbox/activity?room=${encodeURIComponent(room.token)}`)).activity;
            list.replaceChildren(...rows.map(row => {
                const node = byId(row.node);
                const label = (node?.querySelector('.node-text-input')?.innerText || node?.getAttribute('filename') || row.node).replace(/\s+/g, ' ').trim();
                const item = document.createElement('li');
                const go = Object.assign(document.createElement('button'), { type: 'button', disabled: !node,
                    textContent: `${row.author} ${t(`room.act.${row.kind}`)} « ${label.slice(0, 30)} »` });
                go.addEventListener('click', () => bridge.perform({ op: 'frame', refs: [row.node] }));
                item.append(go, Object.assign(document.createElement('small'), { textContent: new Date(row.at).toLocaleTimeString([], { timeStyle: 'short' }) }));
                return item;
            }));
        } catch { /* l'activité attendra la prochaine ouverture */ }
    }
    const later = () => {  // après un geste : la liste se met à jour (une fois par seconde au plus)
        clearTimeout(pending);
        pending = setTimeout(activity, 1000);
    };
    $('.gsal-activity').addEventListener('toggle', activity);
    $('.gsal-gather').addEventListener('click', () => send({ t: 'gather', ...view(), layer: here() }));
    // Un visiteur n'a pas d'univers : en sortant, il quitte son accès temporaire et arrive là où l'on crée le sien
    // (INVITÉ, sans inscription). Pas par le tunnel d'un Nodz local, ni sur un Nodz privé : il n'y a rien à créer.
    function invite() {
        const log = document.getElementById('log')?.dataset || {};
        const tunnel = !!log.public && log.public.startsWith(location.origin);
        return !!room?.visitor && !tunnel && !log.private;
    }
    $('.gsal-leave').addEventListener('click', () => {
        if (!room?.visitor) return void (location.href = `${BASE}/universe`);
        const form = Object.assign(document.createElement('form'), { method: 'post',
            action: `${BASE}/logout/?next=${encodeURIComponent(`${BASE}/${invite() ? 'universe' : ''}`)}` });
        form.append(Object.assign(document.createElement('input'), { type: 'hidden', name: 'csrfmiddlewaretoken', value: csrfToken() }));
        document.body.append(form);
        form.submit();
    });
    document.addEventListener('click', event => {
        if (event.target.closest?.('#shareButton') && document.body.classList.contains('gardien-ready')) {
            event.preventDefault();
            event.stopImmediatePropagation();  // à la place de l'ancien lien de partage (copie en lecture)
            panel.hidden = !panel.hidden;
            render();
        }
    }, true);
    document.addEventListener('keydown', event => { if (event.key === 'Escape') panel.hidden = true; });
    // Un clic ailleurs le referme, comme les autres panneaux du dock (le bouton Inviter le bascule déjà).
    document.addEventListener('mousedown', event => {
        if (!panel.hidden && !panel.contains(event.target) && !event.target.closest?.('#shareButton')) panel.hidden = true;
    }, true);

    return {
        // Une fois connecté : rejoindre le salon du lien (?room=), ou reprendre le sien s'il est resté ouvert.
        async start() {
            const token = new URLSearchParams(location.search).get('room');
            while (isLoading) await new Promise(resolve => setTimeout(resolve, 100));  // l'univers de connexion d'abord
            try {
                if (token) {
                    const found = await api.request('GET', `toolbox/rooms/${encodeURIComponent(token)}`);
                    room = { token, name: found.name, host: found.host, visitor: found.visitor, reader: found.reader };
                    role = found.mine ? 'host' : 'member';
                    if (role === 'member') {
                        // Dans un salon, la dimension est celle de l'hôte : changer de dimension attend la sortie du salon.
                        // Toutes les portes : liste des dimensions, nouvelle dimension, portail, voyage.
                        const stay = () => say(t('room.stay'));
                        window.load = window.onLayerSelect = window.createNewLayer = stay;
                        const original = window.deleteNode;
                        erase = original;
                        window.deleteNode = nodes => {
                            const free = [...nodes].filter(n => !locked(n));
                            if (free.length < nodes.length) say(t('room.locked'));
                            if (free.length) original(free);
                        };
                        if (found.reader) watchOnly();
                        quietly(rebootUniverse);
                        say(t('room.connecting', { name: found.host }));
                    }
                    connect(token);
                } else {
                    room = (await api.request('GET', 'toolbox/rooms')).room;
                    if (room) {
                        role = 'host';
                        connect(room.token);
                    }
                }
            } catch (error) {
                say(token ? t('room.missing') : `${t('room.title')} : ${error.message}`, 'error');
            }
            render();
        },
    };
}
