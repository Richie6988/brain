// Historique universel de /universe : Ctrl+Z annule, Ctrl+Y (ou Ctrl+Maj+Z) rétablit, quel que soit l'auteur du
// geste (souris, clavier, barre du node). Tout changement de node passe par save() de Nodz, toute création par
// createNode, toute suppression par deleteNode / deleteLink / deleteTemplates, toute liaison par createLink : on
// les enveloppe pour noter, par node, l'état d'avant et l'état d'après. Les notes d'un même geste (300 ms) ou
// d'une même opération (coupe, Répulsion) forment une transaction, qu'un Ctrl+Z défait d'un coup.
// Envoyer des nodes dans une autre dimension (bouton Changer de dimension) est aussi une transaction : Ctrl+Z les
// ramène, liens compris, dans leur dimension d'origine (et la vue y retourne), Ctrl+Y les renvoie.
// Dans un texte en cours de frappe, Ctrl+Z reste celui du navigateur.

import { group } from './bulk.js';

const FIELDS = ['x', 'y', 'type', 'color', 'shape', 'ratio', 'layer', 'textcontent', 'imagecontent', 'canvascontent',
    'filename', 'file', 'lock', 'notification'];
const IDLE = 300;      // ms sans nouvelle note : le geste est fini
const TYPING = 5000;   // frappe sur un même node : les sauvegardes successives restent une seule transaction
const LIMIT = 200;     // transactions gardées
const SETTLE = 400;    // ms après un Ctrl+Z : les retouches différées de Nodz (tailles, aperçus) ne sont pas des gestes

export function createHistory({ onGesture = () => {} } = {}) {  // onGesture(genre, nombre, envoi) : un geste vient d'avoir lieu (sons, messages)
    const known = new Map();   // id du node → dernier état sauvegardé
    const fresh = new Set();   // nodes créés depuis leur dernière sauvegarde
    const done = [], undone = [];
    let open = null, timer = 0, held = 0, replaying = 0, deleting = 0, settled = 0;
    let leaving = null;      // nodes en partance vers une autre dimension : { from, ids, clones } (état d'origine, liens compris)
    let traveling = null;    // ids des nodes d'un Ctrl+Z / Ctrl+Y de changement de dimension en cours (historique gardé)

    const byId = id => document.getElementById(id);
    const snap = node => {
        const state = { r: node.children[1].getAttribute('r') };
        FIELDS.forEach(f => { state[f] = node.getAttribute(f); });
        state.x = Math.round(state.x);
        state.y = Math.round(state.y);
        return state;
    };
    const differs = (a, b) => a.r !== b.r || FIELDS.some(f => a[f] !== b[f]);
    // Taper change le texte et, avec lui, la taille du node.
    const typing = (a, b) => a.textcontent !== b.textcontent && !FIELDS.some(f => f !== 'textcontent' && a[f] !== b[f]);
    const quiet = () => replaying || deleting || isLoading || quantum || performance.now() < settled;

    function close() {
        clearTimeout(timer);
        if (!held) open = null;
    }

    function note(entry) {
        undone.length = 0;
        const last = done[done.length - 1];
        if (!open && last && entry.kind === 'node' && last.entries.length === 1 && last.entries[0].id === entry.id
            && entry.after && last.entries[0].after && typing(last.entries[0].after, entry.after) && performance.now() - last.at < TYPING) {
            open = last;
        }
        if (!open) {
            open = { entries: [], at: 0 };
            done.push(open);
            if (done.length > LIMIT) done.shift();
        }
        const merged = open.entries.find(e => e.kind === 'node' && entry.kind === 'node' && e.id === entry.id);
        if (merged) Object.assign(merged, { after: entry.after, clone: entry.clone || merged.clone });
        else open.entries.push(entry);
        open.at = performance.now();
        clearTimeout(timer);
        timer = setTimeout(close, IDLE);
    }

    // Retire un node et ses liens de la page seulement : il renaît aussitôt dans un autre état, même id.
    function detach(node) {
        JSON.parse(node.getAttribute('links') || '[]').forEach(id => {
            const link = byId(id);
            if (!link) return;
            const other = byId(link.getAttribute('Node1') === node.id ? link.getAttribute('Node2') : link.getAttribute('Node1'));
            if (other) {
                other.setAttribute('links', JSON.stringify(JSON.parse(other.getAttribute('links') || '[]').filter(l => l !== id)));
                other.setAttribute('siblings', JSON.stringify(JSON.parse(other.getAttribute('siblings') || '[]').filter(n => n !== node.id)));
            }
            byId(`grad${id}`)?.remove();
            link.remove();
        });
        node.remove();
    }

    // Fait passer des nodes dans la dimension `layer`, tels que `clones`, comme le bouton Changer de dimension de Nodz :
    // suppression « quantique » (le serveur les garde), puis à l'arrivée cancel() les fait renaître (LSD.js, load).
    function teleport(ids, clones, layer) {
        const nodes = ids.map(byId).filter(Boolean);
        const target = layers.find(l => l.id === layer);
        if (!nodes.length || !target) return;
        quantum = true;
        cancelList.length = 0;
        cancelIndex = 0;
        deleteNode(nodes);
        cancelList[cancelList.length - 1][1] = clones.map(clone => clone.cloneNode(true));
        traveling = ids;
        selectedLayer = target;
        onLayerSelect(target, 'old');
    }

    // Amène un node (ou un lien, ou des gabarits) dans l'état noté ; null : absent.
    function reach(entry, state) {
        if (entry.kind === 'move') {
            teleport(entry.ids, state.clones, state.layer);
            return;
        }
        if (entry.kind === 'link') {
            const link = byId(entry.id);
            const a = byId(entry.a), b = byId(entry.b);
            if (state && !link && a && b) {
                createLink(a, b, entry.id);
                save(a);
                save(b);
            } else if (!state && link) deleteLink(link);
            return;
        }
        if (entry.kind === 'templates') {
            if (state) restoreTemplates(entry.clones);
            else deleteTemplates(entry.ids.map(byId).filter(Boolean));
            return;
        }
        const node = byId(entry.id);
        if (!state) {
            if (!node) return;
            entry.clone = node.cloneNode(true);
            deleteNode([node]);
            selectedNodes.length = 0;
            return;
        }
        const source = node ? node.cloneNode(true) : entry.clone;
        if (!source) return;
        FIELDS.forEach(f => { if (state[f] === null) source.removeAttribute(f); else source.setAttribute(f, state[f]); });
        source.children[1].setAttribute('r', state.r);
        if (node) {
            selectedNodes.splice(0, selectedNodes.length, ...selectedNodes.filter(n => n !== node));
            if (currentNode === node) currentNode = null;
            detach(node);
        }
        restoreNodes([source]);
        const reborn = byId(entry.id);
        if (reborn) [reborn, ...JSON.parse(reborn.getAttribute('siblings') || '[]').map(byId).filter(Boolean)].forEach(n => save(n));
    }

    function replay(transaction, forward) {
        const entries = forward ? transaction.entries : [...transaction.entries].reverse();
        replaying += 1;
        try {
            // Les enregistrements partent groupés : un par node, d'un coup, dépassaient les 64 Ko que le navigateur
            // accorde aux requêtes keepalive en vol, et les derniers se perdaient (Ctrl+Y d'un rangement de 13 nodes).
            group(() => entries.forEach(entry => {
                try {
                    reach(entry, forward ? entry.after : entry.before);
                } catch (error) {
                    console.error('historique :', error);
                }
            }));
        } finally {
            replaying -= 1;
            settled = performance.now() + SETTLE;
        }
        document.activeElement?.blur();
    }

    function undo() {
        clearTimeout(timer);
        open = null;
        const transaction = done.pop();
        if (!transaction) return;
        onGesture('undo');
        replay(transaction, false);
        undone.push(transaction);
    }

    function redo() {
        clearTimeout(timer);
        open = null;
        const transaction = undone.pop();
        if (!transaction) return;
        onGesture('redo');
        replay(transaction, true);
        done.push(transaction);
    }

    // --- les fonctions de Nodz, enveloppées (les scripts classiques les appellent par leur nom global)

    const nodz = { createNode, save, deleteNode, createLink, deleteLink, deleteTemplates, load, cancel };

    window.createNode = function (...args) {
        const node = nodz.createNode(...args);
        if (!quiet()) {
            fresh.add(node.id);
            onGesture('create');
        }
        return node;
    };

    window.save = function (node, tunnel) {
        const now = snap(node);
        const before = known.get(node.id);
        known.set(node.id, now);
        if (!quiet() && !admin) {
            if (fresh.delete(node.id) && !before) note({ kind: 'node', id: node.id, before: null, after: now });
            else if (before && differs(before, now)) note({ kind: 'node', id: node.id, before, after: now });
        }
        return nodz.save(node, tunnel);
    };

    window.deleteNode = function (nodes) {
        const list = Array.from(nodes);
        if (quantum && !replaying && list.length) {  // Changer de dimension : les nodes partent, notés à leur arrivée
            leaving = { from: layerNumber, ids: list.map(node => node.id), clones: list.map(node => node.cloneNode(true)) };
        }
        if (!quiet() && list.length) onGesture('delete', list.length, quantum);
        if (!quiet()) list.forEach(node => note({ kind: 'node', id: node.id, before: known.get(node.id) || snap(node), after: null, clone: node.cloneNode(true) }));
        deleting += 1;
        try {
            return nodz.deleteNode(nodes);
        } finally {
            deleting -= 1;
            list.forEach(node => { known.delete(node.id); fresh.delete(node.id); });
        }
    };

    window.createLink = function (a, b, id) {
        const result = nodz.createLink(a, b, id);
        if (!id && !quiet()) onGesture('link');
        if (!id && !quiet()) note({ kind: 'link', id: `L-${linkCounter}`, a: a.id, b: b.id, before: false, after: true });
        return result;
    };

    window.deleteLink = function (link) {
        if (!quiet()) onGesture('unlink');
        if (!quiet()) note({ kind: 'link', id: link.id, a: link.getAttribute('Node1'), b: link.getAttribute('Node2'), before: true, after: false });
        return nodz.deleteLink(link);
    };

    window.deleteTemplates = function (templates) {
        if (!quiet()) note({ kind: 'templates', ids: templates.map(t => t.id), clones: templates.map(t => t.cloneNode(true)), before: true, after: false });
        return nodz.deleteTemplates(templates);
    };

    // Changer de dimension repart d'un historique vide, comme Nodz le faisait ; sauf pour y emporter des nodes, dont le
    // voyage s'annule.
    window.load = function (...args) {
        if (!quantum) {
            done.length = 0;
            undone.length = 0;
            leaving = null;
        }
        open = null;
        return nodz.load(...args);
    };

    // L'arrivée des nodes emportés (cancel de Nodz) : le voyage devient une transaction ; celui d'un Ctrl+Z, non.
    window.cancel = function (...args) {
        const arriving = quantum && leaving;
        const result = nodz.cancel(...args);
        if (traveling) {  // arrivés : eux et leurs voisins retrouvés enregistrés (liens rétablis des deux côtés)
            const back = traveling.map(byId).filter(Boolean);
            traveling = null;
            const all = new Set(back.flatMap(node => [node, ...JSON.parse(node.getAttribute('siblings') || '[]').map(byId).filter(Boolean)]));
            replaying += 1;
            try {
                group(() => all.forEach(node => save(node)));
            } finally {
                replaying -= 1;
            }
        } else if (arriving && leaving.from !== layerNumber) {
            const here = leaving.ids.map(byId).filter(Boolean);
            if (here.length) {
                done.length = 0;  // l'historique de l'autre dimension ne vaut plus ici
                undone.length = 0;
                done.push({ at: performance.now(), entries: [{ kind: 'move', ids: leaving.ids,
                    before: { layer: leaving.from, clones: leaving.clones },
                    after: { layer: layerNumber, clones: here.map(node => node.cloneNode(true)) } }] });
            }
        }
        leaving = null;
        settled = performance.now() + SETTLE;
        return result;
    };

    document.querySelectorAll('.node-group').forEach(node => known.set(node.id, snap(node)));

    document.addEventListener('keydown', event => {
        if (!(event.ctrlKey || event.metaKey) || isTyping) return;
        if (event.target.closest?.('input, textarea, select, [contenteditable="true"], .cm-editor')) return;
        const key = event.key.toLowerCase();
        const back = key === 'z' && !event.shiftKey;
        if (!back && key !== 'y' && !(key === 'z' && event.shiftKey)) return;
        event.preventDefault();
        isCtrlPressed = false;
        if (back) undo();
        else redo();
    });

    return {
        undo,
        redo,
        // Une opération en plusieurs gestes (coupe, Répulsion) : tout jusqu'à end() s'annule d'un seul Ctrl+Z.
        begin() {
            close();
            open = null;
            held += 1;
        },
        end() {
            held = Math.max(0, held - 1);
            if (!held) close();
        },
    };
}
