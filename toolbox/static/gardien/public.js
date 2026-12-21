// Page d'un lien public (toolbox/public.py) : la dimension en lecture seule. Le texte des nodes arrive nettoyé par le
// serveur (sanitize.py) et la page interdit tout script en ligne (CSP) ; glisser déplace la vue, molette, pincement,
// + et - zooment, 0 et Ajuster montrent tout.

const NS = 'http://www.w3.org/2000/svg';
const { nodes, links } = JSON.parse(document.getElementById('public-data').textContent);
const english = document.documentElement.lang === 'en';
const stage = document.querySelector('.pb-stage');
const svg = stage.querySelector('svg');
const world = svg.querySelector('.pb-world');
const MIN = 0.05, MAX = 4;
let view = { x: 0, y: 0, k: 1 };

const make = (tag, attrs = {}, ns = NS) => {
    const el = document.createElementNS(ns, tag);
    Object.entries(attrs).forEach(([name, value]) => el.setAttribute(name, value));
    return el;
};

// Taille du node : un cercle de rayon r ; un carré de côté 2r, étiré selon son ratio (largeur / hauteur).
function box(n) {
    if (n.shape !== 'square' || !(n.ratio > 0)) return { w: 2 * n.r, h: 2 * n.r };
    return { w: 2 * n.r * Math.sqrt(n.ratio), h: 2 * n.r / Math.sqrt(n.ratio) };
}

function content(n) {
    const body = document.createElement('div');
    body.className = 'pb-body';
    if (n.image) {
        body.append(Object.assign(document.createElement('img'), { src: n.image, alt: '' }));
    } else if (n.file) {
        body.append(Object.assign(document.createElement('span'), { className: 'pb-file', textContent: n.file }));
    } else if (n.type === 'canvas' && !n.text) {
        body.append(Object.assign(document.createElement('span'), { className: 'pb-file', textContent: english ? 'Drawing' : 'Dessin' }));
    } else {
        const text = document.createElement('div');
        text.innerHTML = n.text;  // nettoyé par le serveur
        body.append(text);
    }
    body.style.fontSize = `${Math.max(12, Math.min(28, n.r / 5))}px`;
    return body;
}

const byId = new Map(nodes.map(n => [n.id, n]));
links.forEach(([a, b]) => {
    const p = byId.get(a), q = byId.get(b);
    world.append(make('line', { class: 'pb-link', x1: p.x, y1: p.y, x2: q.x, y2: q.y }));
});
nodes.forEach(n => {
    const { w, h } = box(n);
    const group = make('g', { class: 'pb-node', transform: `translate(${n.x},${n.y})` });
    if (n.shape === 'circle') group.append(make('circle', { class: 'pb-shape', r: n.r, stroke: n.color }));
    else if (n.shape === 'square') group.append(make('rect', { class: 'pb-shape', x: -w / 2, y: -h / 2, width: w, height: h, rx: 6, stroke: n.color }));
    const inner = n.shape === 'circle' ? n.r * Math.SQRT2 : w - 12;  // le texte dans le carré inscrit au cercle
    const tall = n.shape === 'circle' ? inner : h - 12;
    const object = make('foreignObject', { x: -inner / 2, y: -tall / 2, width: inner, height: tall });
    object.append(content(n));
    group.append(object);
    world.append(group);
});
document.querySelector('.pb-list').append(...nodes.map(n => {
    const item = document.createElement('li');
    const holder = document.createElement('div');
    holder.innerHTML = n.text;  // nettoyé par le serveur
    item.textContent = holder.textContent.trim() || n.file || (english ? '(no text)' : '(sans texte)');
    return item;
}));

function apply() {
    world.setAttribute('transform', `translate(${view.x},${view.y}) scale(${view.k})`);
}

function fit() {
    if (!nodes.length) {
        view = { x: innerWidth / 2, y: innerHeight / 2, k: 1 };
        return apply();
    }
    const xs = nodes.flatMap(n => [n.x - box(n).w / 2, n.x + box(n).w / 2]), ys = nodes.flatMap(n => [n.y - box(n).h / 2, n.y + box(n).h / 2]);
    const left = Math.min(...xs), right = Math.max(...xs), top = Math.min(...ys), bottom = Math.max(...ys);
    const room = { w: innerWidth - 48, h: innerHeight - 140 };
    const k = Math.max(MIN, Math.min(1.2, room.w / (right - left || 1), room.h / (bottom - top || 1)));
    view = { k, x: innerWidth / 2 - k * (left + right) / 2, y: 70 + room.h / 2 - k * (top + bottom) / 2 };
    apply();
}

function zoom(factor, cx = innerWidth / 2, cy = innerHeight / 2) {
    const k = Math.max(MIN, Math.min(MAX, view.k * factor));
    view = { k, x: cx - (cx - view.x) * k / view.k, y: cy - (cy - view.y) * k / view.k };
    apply();
}

// Glisser (souris ou un doigt) déplace ; deux doigts zooment.
const pointers = new Map();
let spread = 0;
stage.addEventListener('pointerdown', event => {
    if (event.target.closest('a')) return;
    stage.setPointerCapture(event.pointerId);
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    stage.classList.add('moving');
});
stage.addEventListener('pointermove', event => {
    const last = pointers.get(event.pointerId);
    if (!last) return;
    const now = { x: event.clientX, y: event.clientY };
    pointers.set(event.pointerId, now);
    if (pointers.size === 2) {
        const [a, b] = [...pointers.values()];
        const distance = Math.hypot(a.x - b.x, a.y - b.y);
        if (spread) zoom(distance / spread, (a.x + b.x) / 2, (a.y + b.y) / 2);
        spread = distance;
        return;
    }
    view.x += now.x - last.x;
    view.y += now.y - last.y;
    apply();
});
const release = event => {
    pointers.delete(event.pointerId);
    spread = 0;
    if (!pointers.size) stage.classList.remove('moving');
};
stage.addEventListener('pointerup', release);
stage.addEventListener('pointercancel', release);
stage.addEventListener('wheel', event => {
    event.preventDefault();
    zoom(Math.exp(-event.deltaY * 0.0015), event.clientX, event.clientY);
}, { passive: false });
stage.addEventListener('keydown', event => {
    const step = 60;
    const moves = { ArrowLeft: [step, 0], ArrowRight: [-step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] };
    if (moves[event.key]) {
        view.x += moves[event.key][0];
        view.y += moves[event.key][1];
        apply();
    } else if (event.key === '+' || event.key === '=') zoom(1.25);
    else if (event.key === '-') zoom(0.8);
    else if (event.key === '0') fit();
    else return;
    event.preventDefault();
});
document.querySelector('.pb-zoom').addEventListener('click', event => {
    const action = event.target.closest('button')?.dataset.zoom;
    if (action === 'in') zoom(1.25);
    else if (action === 'out') zoom(0.8);
    else if (action === 'fit') fit();
});
addEventListener('resize', fit);
fit();
