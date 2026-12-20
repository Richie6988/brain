// Disposition : range pour de bon les nodes sélectionnés (deux au moins). Menu « Disposition » de la barre du node,
// comme Branche : Arbre (les liens de parent à enfant, de gauche à droite), Nuage (les plus reliés au centre),
// Horizontal et Vertical (une étape par colonne ou par ligne, dans le sens des liens), Grille (lignes et colonnes, dans
// l'ordre de la carte), Répulsion (la physique les écarte puis les pose le long de leurs liens).
// Chaque node compte pour sa vraie taille : sa forme, son image ou son document. Les nodes glissent à leur place et
// sont enregistrés d'un coup (un seul Ctrl+Z), centrés là où ils étaient ; la vue cadre le résultat.

import { glide, half } from './branches.js';
import { t } from './i18n.js';

const GAP = 60;         // entre deux nodes voisins, en unités de l'univers
const LEVEL_GAP = 140;  // entre deux colonnes d'arbre ou deux étapes de processus
const SHOW = 450;       // ms de glissé

const ICONS = {
    tree: '<path d="M4 12h5M9 6v12M9 6h4M9 18h4M13 12h-4"/><circle cx="4" cy="12" r="1.6"/><circle cx="15" cy="6" r="1.6"/><circle cx="15" cy="12" r="1.6"/><circle cx="15" cy="18" r="1.6"/>',
    cloud: '<circle cx="12" cy="12" r="3.2"/><circle cx="5" cy="8" r="1.6"/><circle cx="19" cy="9" r="2"/><circle cx="7" cy="17" r="1.8"/><circle cx="17.5" cy="17" r="1.4"/>',
    row: '<rect x="2.5" y="9" width="5" height="6" rx="1.5"/><rect x="16.5" y="9" width="5" height="6" rx="1.5"/><rect x="9.5" y="9" width="5" height="6" rx="1.5"/><path d="M7.5 12h2M14.5 12h2"/>',
    column: '<rect x="9" y="2.5" width="6" height="5" rx="1.5"/><rect x="9" y="9.5" width="6" height="5" rx="1.5"/><rect x="9" y="16.5" width="6" height="5" rx="1.5"/>',
    grid: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
    repel: '<circle cx="12" cy="12" r="2.2"/><path d="M12 7V3M12 17v4M7 12H3M17 12h4M8.5 8.5 6 6M15.5 15.5 18 18M8.5 15.5 6 18M15.5 8.5 18 6"/>',
};
const LAYOUTS = ['tree', 'cloud', 'row', 'column', 'grid', 'repel'];
// Bouton de la barre du node, au trait de Branche et Sélection (16 unités, un node plein en vert).
export const ICON_LAYOUT = '<svg viewBox="0 0 16 16" aria-hidden="true"><rect x="2" y="2" width="5" height="5" rx="1.3"/><rect x="9" y="2" width="5" height="5" rx="1.3"/>'
    + '<rect x="2" y="9" width="5" height="5" rx="1.3"/><circle class="dot" cx="11.5" cy="11.5" r="2.3"/></svg>';

const place = node => ({ x: parseFloat(node.getAttribute('x')), y: parseFloat(node.getAttribute('y')) });

// Taille d'un node dans l'univers : sa forme, ou son contenu s'il déborde (image, document).
function size(node) {
    const shape = half(node), content = node.children[0];
    return {
        w: Math.max(2 * shape.w, parseFloat(content?.getAttribute('width')) || 0),
        h: Math.max(2 * shape.h, parseFloat(content?.getAttribute('height')) || 0),
    };
}

// Liens entre les nodes rangés : sortants (Node1 vers Node2, de parent à enfant) et entrants, par indice.
function graph(items) {
    const index = new Map(items.map((i, k) => [i.node.id, k]));
    const out = items.map(() => []), inn = items.map(() => []);
    universe.querySelectorAll('.link').forEach(link => {
        const a = index.get(link.getAttribute('Node1')), b = index.get(link.getAttribute('Node2'));
        if (a === undefined || b === undefined || a === b) return;
        out[a].push(b);
        inn[b].push(a);
    });
    return { out, inn };
}

// Les rangements calculent des positions locales (u vers la droite, v vers le bas), centres des nodes.
const reading = items => (a, b) => items[b].home.y - items[a].home.y || items[a].home.x - items[b].home.x;  // haut, puis gauche

// Grille : lignes et colonnes, dans l'ordre de lecture de la carte ; chaque colonne à la largeur de son plus large,
// chaque ligne à la hauteur de son plus haut (une grosse image ne chevauche rien).
function grid(items, list, top = 0) {
    const at = new Map();
    if (!list.length) return at;
    const mean = f => list.reduce((sum, k) => sum + f(items[k]) + GAP, 0) / list.length;
    const columns = Math.max(1, Math.min(list.length, Math.round(Math.sqrt(list.length * 1.6 * mean(i => i.h) / mean(i => i.w)))));  // plus large que haute
    const widths = [], heights = [];
    list.forEach((k, i) => {
        widths[i % columns] = Math.max(widths[i % columns] || 0, items[k].w);
        heights[Math.floor(i / columns)] = Math.max(heights[Math.floor(i / columns)] || 0, items[k].h);
    });
    const left = [0], down = [top];
    widths.forEach((w, c) => { left[c + 1] = left[c] + w + GAP; });
    heights.forEach((h, r) => { down[r + 1] = down[r] + h + GAP; });
    const span = left.at(-1) - GAP;
    list.forEach((k, i) => {
        const c = i % columns, r = Math.floor(i / columns);
        at.set(k, { u: left[c] + widths[c] / 2 - span / 2, v: down[r] + heights[r] / 2 });
    });
    return at;
}

// Bas des positions posées (pour mettre les nodes sans lien en grille dessous).
const bottom = (items, at) => Math.max(0, ...[...at].map(([k, a]) => a.v + items[k].h / 2));

// Arbre de gauche à droite : une colonne par profondeur, chaque parent au milieu de ses enfants.
function tree(items, g) {
    const n = items.length, kids = items.map(() => []), depth = new Array(n).fill(-1), at = new Map();
    const top = reading(items);
    const linked = [...items.keys()].filter(k => g.out[k].length || g.inn[k].length);
    const roots = [];
    const grow = root => {
        roots.push(root);
        depth[root] = 0;
        for (let q = [root], i = 0; i < q.length; i++) {
            const p = q[i];
            [...new Set(g.out[p])].sort(top).forEach(c => {
                if (depth[c] !== -1) return;
                depth[c] = depth[p] + 1;
                kids[p].push(c);
                q.push(c);
            });
        }
    };
    linked.filter(k => !g.inn[k].length).sort(top).forEach(grow);  // racines : aucun lien entrant
    linked.sort(top).forEach(k => { if (depth[k] === -1) grow(k); });  // boucles sans racine
    const widths = [];
    linked.forEach(k => { widths[depth[k]] = Math.max(widths[depth[k]] || 0, items[k].w); });
    const column = [0];
    widths.forEach((w, d) => { column[d + 1] = column[d] + w + LEVEL_GAP; });
    const low = [];  // bas du dernier node posé, par colonne
    let cursor = 0;
    const shift = (p, d) => {
        const a = at.get(p);
        a.v += d;
        low[depth[p]] = Math.max(low[depth[p]] ?? -Infinity, a.v + items[p].h / 2);
        kids[p].forEach(c => shift(c, d));
    };
    const lay = p => {
        const { h } = items[p], d = depth[p];
        kids[p].forEach(lay);
        const v = kids[p].length ? (at.get(kids[p][0]).v + at.get(kids[p].at(-1)).v) / 2 : cursor + h / 2;
        at.set(p, { u: column[d] + widths[d] / 2, v });
        const room = (low[d] ?? -Infinity) + GAP - (v - h / 2);
        if (room > 0) shift(p, room);
        else low[d] = v + h / 2;
        cursor = Math.max(cursor, ...low.filter(Number.isFinite).map(b => b + GAP));
    };
    roots.forEach(r => { lay(r); cursor += GAP; });  // de l'air entre deux arbres
    const alone = [...items.keys()].filter(k => depth[k] === -1).sort(top);
    const u = (column.at(-1) - LEVEL_GAP) / 2;
    grid(items, alone, bottom(items, at) + 2 * GAP).forEach((a, k) => at.set(k, { u: a.u + u, v: a.v }));
    return at;
}

// Processus : une étape par niveau (plus long chemin depuis les débuts, boucles coupées), dans le sens des liens.
// Horizontal : les étapes en colonnes de gauche à droite ; vertical : en lignes de haut en bas.
function process(items, g, horizontal) {
    const level = items.map(() => -1), left = items.map((_, k) => new Set(g.inn[k]).size), done = items.map(() => false);
    const first = reading(items);
    const linked = [...items.keys()].filter(k => g.out[k].length || g.inn[k].length);
    linked.forEach(k => { level[k] = 0; });
    const queue = linked.filter(k => !left[k]).sort(first);
    for (let count = 0; count < linked.length;) {
        if (!queue.length) queue.push(linked.filter(k => !done[k]).sort(first)[0]);  // boucle sans début
        const p = queue.shift();
        if (done[p]) continue;
        done[p] = true;
        count += 1;
        new Set(g.out[p]).forEach(c => {
            if (done[c]) return;
            level[c] = Math.max(level[c], level[p] + 1);
            if (--left[c] === 0) queue.push(c);
        });
    }
    const levels = [];
    linked.forEach(k => (levels[level[k]] ||= []).push(k));
    const order = new Map();
    levels.forEach((band, l) => {  // dans une étape, à hauteur de ses prédécesseurs (moins de croisements)
        const rank = k => {
            const before = g.inn[k].filter(p => order.has(p)).map(p => order.get(p));
            return before.length ? before.reduce((a, b) => a + b, 0) / before.length : Infinity;
        };
        band.sort(first);
        if (l) band.sort((a, b) => rank(a) - rank(b));
        band.forEach((k, i) => order.set(k, i));
    });
    const at = new Map();
    let main = 0;
    levels.filter(Boolean).forEach(band => {
        const along = k => (horizontal ? items[k].h : items[k].w), across = k => (horizontal ? items[k].w : items[k].h);
        const thick = Math.max(...band.map(across));
        let c = -(band.reduce((sum, k) => sum + along(k) + GAP, 0) - GAP) / 2;
        band.forEach(k => {
            at.set(k, horizontal ? { u: main + thick / 2, v: c + along(k) / 2 } : { u: c + along(k) / 2, v: main + thick / 2 });
            c += along(k) + GAP;
        });
        main += thick + LEVEL_GAP;
    });
    const alone = [...items.keys()].filter(k => level[k] === -1).sort(first);
    const u = horizontal ? (main - LEVEL_GAP) / 2 : 0;
    grid(items, alone, bottom(items, at) + 2 * GAP).forEach((a, k) => at.set(k, { u: a.u + u, v: a.v }));
    return at;
}

// Nuage : du plus relié au moins relié, en spirale depuis le centre, chacun à la première place libre.
function cloud(items, order) {
    const at = new Map(), placed = [];
    const free = (u, v, w, h) => placed.every(o => Math.abs(o.u - u) >= (o.w + w) / 2 + GAP / 2 || Math.abs(o.v - v) >= (o.h + h) / 2 + GAP / 2);
    const step = Math.max(20, Math.min(...items.map(i => Math.min(i.w, i.h))) / 3), grow = step / Math.PI;
    let from = 0;  // le centre se remplit : chaque node reprend la spirale un peu avant la place du précédent
    order.forEach(k => {
        const { w, h } = items[k];
        let a = from * 0.8, u = grow * a * Math.cos(a) * 1.5, v = grow * a * Math.sin(a);
        while (!free(u, v, w, h)) {  // spirale d'Archimède, plus large que haute (comme l'écran)
            a += step / Math.max(step, grow * a);
            u = grow * a * Math.cos(a) * 1.5;
            v = grow * a * Math.sin(a);
        }
        from = a;
        placed.push({ u, v, w, h });
        at.set(k, { u, v });
    });
    return at;
}

export function createDisposition({ bridge, say, onRepel }) {
    const menu = Object.assign(document.createElement('div'), { id: 'gardien-layout', className: 'nz-panel', hidden: true });
    document.body.append(menu);
    menu.addEventListener('mousedown', event => event.preventDefault());
    document.addEventListener('mousedown', event => {
        if (!menu.contains(event.target) && !event.target.closest?.('#gardien-nodebar')) menu.hidden = true;
    }, true);
    document.addEventListener('keydown', event => { if (event.key === 'Escape') menu.hidden = true; });

    const chosen = () => [...new Set(selectedNodes)].filter(node => node.isConnected && !node.classList.contains('gardien-folded'));

    async function arrange(id) {
        const nodes = chosen();
        if (nodes.length < 2) return say(t('dp.few'), 'notice');
        if (id === 'repel') return onRepel(nodes);
        const items = nodes.map(node => ({ node, home: place(node), ...size(node) }));
        const g = graph(items);
        const degree = items.map((_, k) => new Set([...g.out[k], ...g.inn[k]]).size);
        const at = id === 'tree' ? tree(items, g)
            : id === 'cloud' ? cloud(items, [...items.keys()].sort((a, b) => degree[b] - degree[a] || reading(items)(a, b)))
            : id === 'grid' ? grid(items, [...items.keys()].sort(reading(items)))
            : process(items, g, id === 'row');
        // Centré là où étaient les nodes (u vers la droite, v vers le bas ; y de l'univers vers le haut).
        const boxes = items.map((i, k) => ({ ...at.get(k), w: i.w, h: i.h }));
        const u0 = Math.min(...boxes.map(b => b.u - b.w / 2)), u1 = Math.max(...boxes.map(b => b.u + b.w / 2));
        const v0 = Math.min(...boxes.map(b => b.v - b.h / 2)), v1 = Math.max(...boxes.map(b => b.v + b.h / 2));
        const cx = items.reduce((sum, i) => sum + i.home.x, 0) / items.length, cy = items.reduce((sum, i) => sum + i.home.y, 0) / items.length;
        const spots = new Map(items.map((i, k) => [i.node.id, { x: Math.round(cx + boxes[k].u - (u0 + u1) / 2), y: Math.round(cy - (boxes[k].v - (v0 + v1) / 2)) }]));
        bridge.frame({ x0: cx - (u1 - u0) / 2, x1: cx + (u1 - u0) / 2, y0: cy - (v1 - v0) / 2, y1: cy + (v1 - v0) / 2 }, 60);
        await glide(spots, SHOW);
        say(t('dp.done', { n: items.length }), 'notice');
    }

    return {
        // Le menu, ouvert sous `anchor` (DOMRect du bouton de la barre d'outils).
        open(anchor) {
            const count = chosen().length;
            const head = Object.assign(document.createElement('header'), { textContent: t('dp.count', { n: count }) });
            menu.replaceChildren(head, ...LAYOUTS.map(id => {
                const b = Object.assign(document.createElement('button'), { type: 'button', title: t(`dp.${id}Title`) });
                b.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[id]}</svg><span><b></b><small></small></span>`;
                b.querySelector('b').textContent = t(`dp.${id}`);
                b.querySelector('small').textContent = t(`dp.${id}Title`);
                b.addEventListener('click', () => { menu.hidden = true; arrange(id); });
                return b;
            }));
            menu.style.left = `${Math.max(8, Math.min(innerWidth - 300, anchor.left))}px`;
            menu.style.top = `${anchor.bottom + 6}px`;
            menu.hidden = false;
            const r = menu.getBoundingClientRect();  // pas assez de place dessous : au-dessus du bouton
            if (r.bottom > innerHeight - 8) menu.style.top = `${Math.max(8, anchor.top - r.height - 6)}px`;
        },
    };
}
