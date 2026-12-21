// Plan de la dimension (Alt+P, ou la palette) : les nodes en arborescence, lisible au clavier et au lecteur d'écran.
// Racines : les nodes sans parent ; enfants : les liens descendants (Node1 → Node2, comme Branche et Disposition). Un
// node déjà placé n'est pas répété (boucles, plusieurs parents) ; ce qu'une boucle laisse sans racine devient racine.
// Ordre de lecture : haut, puis gauche. Flèches haut / bas d'un node à l'autre, droite / gauche ouvrent, ferment ou
// passent à l'enfant / au parent, Début / Fin, Entrée (ou un clic) sélectionne le node et la caméra y va. La sélection
// faite sur la toile se reflète dans le plan ; le plan suit les changements de la dimension tant qu'il est ouvert.

import { t } from './i18n.js';

const nameOf = node => node.querySelector('.node-text-input')?.textContent.trim()
    || (node.getAttribute('file') || '').split('/').pop() || t('tour.emptyNode');

// L'arbre de la dimension : [{ node, children: [...] }].
function forest() {
    const nodes = [...document.querySelectorAll('.universe .node-group')];
    const ids = new Set(nodes.map(node => node.id));
    const kids = new Map(), hasParent = new Set();
    document.querySelectorAll('.universe .link').forEach(link => {
        const a = link.getAttribute('Node1'), b = link.getAttribute('Node2');
        if (!ids.has(a) || !ids.has(b) || a === b) return;
        if (!kids.has(a)) kids.set(a, []);
        kids.get(a).push(b);
        hasParent.add(b);
    });
    const place = new Map(nodes.map(node => {
        const r = node.getBoundingClientRect();
        return [node.id, [r.top + r.height / 2, r.left + r.width / 2]];
    }));
    const reading = (a, b) => place.get(a)[0] - place.get(b)[0] || place.get(a)[1] - place.get(b)[1];
    const seen = new Set();
    const grow = id => {
        seen.add(id);
        const children = (kids.get(id) || []).filter(k => !seen.has(k)).sort(reading);
        children.forEach(k => seen.add(k));
        return { node: document.getElementById(id), children: children.map(grow) };
    };
    const roots = [...ids].filter(id => !hasParent.has(id)).sort(reading).map(grow);
    [...ids].sort(reading).forEach(id => { if (!seen.has(id)) roots.push(grow(id)); });
    return roots;
}

export function createOutline({ bridge }) {
    const box = Object.assign(document.createElement('section'), { id: 'gardien-outline', className: 'nz-panel', hidden: true });
    const head = document.createElement('header');
    const title = document.createElement('b');
    const close = Object.assign(document.createElement('button'), { type: 'button', className: 'nz-x' });
    close.setAttribute('aria-label', t('ol.close'));
    head.append(title, close);
    const tree = Object.assign(document.createElement('ul'), {});
    tree.setAttribute('role', 'tree');
    const empty = Object.assign(document.createElement('p'), { textContent: t('ol.empty'), hidden: true });
    box.append(head, tree, empty);
    document.body.append(box);

    const shut = new Set();  // nodes dont la branche est fermée dans le plan
    let active = null, timer = 0;

    const items = () => [...tree.querySelectorAll('[role=treeitem]')].filter(li => !li.parentElement.closest('[aria-expanded=false]'));
    const itemOf = id => tree.querySelector(`[data-id="${CSS.escape(id)}"]`);

    function render() {
        const dimension = (typeof layers === 'undefined' ? [] : layers).find(layer => layer.id === layerNumber)?.name || '';
        title.textContent = t('ol.title', { name: dimension });
        tree.setAttribute('aria-label', title.textContent);
        const branch = (branches, level) => branches.map(({ node, children }) => {
            const li = Object.assign(document.createElement('li'), { tabIndex: -1 });
            li.setAttribute('role', 'treeitem');
            li.setAttribute('aria-level', String(level));
            li.dataset.id = node.id;
            li.setAttribute('aria-selected', String(selectedNodes.includes(node)));
            const label = Object.assign(document.createElement('span'), { textContent: nameOf(node) });
            label.style.setProperty('--dot', node.getAttribute('color') || 'var(--nz-lilac)');
            li.append(label);
            if (children.length) {
                li.setAttribute('aria-expanded', String(!shut.has(node.id)));
                const group = document.createElement('ul');
                group.setAttribute('role', 'group');
                group.append(...branch(children, level + 1));
                li.append(group);
            }
            return li;
        });
        tree.replaceChildren(...branch(forest(), 1));
        empty.hidden = !!tree.firstChild;
        const keep = active && itemOf(active);
        mark(keep || items()[0], false);
    }

    // Un seul élément du plan reçoit Tab (roving tabindex).
    function mark(li, focus = true) {
        tree.querySelectorAll('[tabindex="0"]').forEach(other => { other.tabIndex = -1; });
        if (!li) return;
        li.tabIndex = 0;
        active = li.dataset.id;
        if (focus) li.focus();
    }

    function sync() {
        tree.querySelectorAll('[role=treeitem]').forEach(li => {
            li.setAttribute('aria-selected', String(selectedNodes.includes(document.getElementById(li.dataset.id))));
        });
    }

    function choose(li) {
        const node = document.getElementById(li.dataset.id);
        if (!node) return;
        mark(li);
        [...selectedNodes].forEach(other => { if (other !== node) nodeUnselection(other); });
        CurrentNode(node);
        if (!selectedNodes.includes(node)) nodeSelection(node);
        showParams(node);
        sync();
        bridge.perform({ op: 'focus', ref: node.id, zoom: Math.max(Number(currentZoom), 0.8) }).catch(() => {});
    }

    function toggle(li, open) {
        if (!li.hasAttribute('aria-expanded')) return;
        li.setAttribute('aria-expanded', String(open));
        if (open) shut.delete(li.dataset.id);
        else shut.add(li.dataset.id);
    }

    tree.addEventListener('keydown', event => {
        const li = event.target.closest('[role=treeitem]');
        if (!li) return;
        const list = items(), at = list.indexOf(li), open = li.getAttribute('aria-expanded');
        const go = target => { if (target) mark(target); };
        switch (event.key) {
        case 'ArrowDown': go(list[at + 1]); break;
        case 'ArrowUp': go(list[at - 1]); break;
        case 'Home': go(list[0]); break;
        case 'End': go(list.at(-1)); break;
        case 'ArrowRight':
            if (open === 'false') toggle(li, true);
            else if (open === 'true') go(li.querySelector('[role=treeitem]'));
            break;
        case 'ArrowLeft':
            if (open === 'true') toggle(li, false);
            else go(li.parentElement.closest('[role=treeitem]'));
            break;
        case 'Enter': case ' ': choose(li); break;
        case 'Escape': hide(); break;
        default: return;
        }
        event.preventDefault();
        event.stopPropagation();  // pas de raccourci de Nodz depuis le plan
    });
    tree.addEventListener('click', event => {
        const label = event.target.closest('[role=treeitem] > span');
        if (!label) return;
        const li = label.parentElement;
        // Un clic sur la puce d'une branche l'ouvre ou la ferme ; sur le nom, il choisit le node.
        if (li.hasAttribute('aria-expanded') && event.offsetX < 18) toggle(li, li.getAttribute('aria-expanded') !== 'true');
        else choose(li);
    });
    close.addEventListener('click', () => hide());

    // La dimension change (nodes, liens, textes) : le plan se refait, un peu après la dernière modification.
    const watch = new MutationObserver(records => {
        if (records.every(r => box.contains(r.target))) return;
        clearTimeout(timer);
        timer = setTimeout(render, 250);
    });
    // La sélection faite sur la toile : reflétée après le geste.
    const follow = () => setTimeout(sync);

    function show() {
        render();
        box.hidden = false;
        const universe = document.querySelector('.universe');
        if (universe) watch.observe(universe, { childList: true, subtree: true, characterData: true, attributeFilter: ['Node1', 'Node2', 'color'] });
        document.addEventListener('mouseup', follow, true);
        document.addEventListener('keyup', follow, true);
        (tree.querySelector('[tabindex="0"]') || close).focus();
    }

    function hide() {
        if (box.hidden) return;
        box.hidden = true;
        watch.disconnect();
        clearTimeout(timer);
        document.removeEventListener('mouseup', follow, true);
        document.removeEventListener('keyup', follow, true);
        if (box.contains(document.activeElement)) document.activeElement.blur();
    }

    const toggleOpen = () => (box.hidden ? show() : hide());
    document.addEventListener('keydown', event => {
        if (!event.altKey || event.ctrlKey || event.metaKey || event.code !== 'KeyP') return;
        if (document.activeElement?.closest?.('.node-group, .cm-editor')) return;  // on écrit dans un node
        event.preventDefault();
        toggleOpen();
    });

    return { toggle: toggleOpen };
}
