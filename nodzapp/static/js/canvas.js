// Dessin des nodes (type « Dessin ») : trait à main levée, ligne, cercle, gomme, annuler, rétablir et tout effacer.
// Le dessin est une liste d'opérations gardée en JSON dans l'attribut canvascontent du node, au même format qu'avant
// (tracés {type: 'path', points}, cercles {type: 'circle', center, radius}), et seulement ce qui se voit : un trait
// annulé ou gommé ne part plus en base.
// - Un contenu illisible donne un dessin vide : il ne bloque plus le chargement de la dimension.
// - Chaque node a son propre état (outil, couleur, épaisseur, historique) ; les écouteurs sont posés une fois, à la
//   création du node, et ne valent que pour un node de type Dessin non verrouillé.
// - Le canevas se redessine dès que canvascontent change : chargement, collage, Ctrl+Z, salon.
// - Ligne et cercle : appuyer, tirer, relâcher. Un outil reste actif jusqu'à ce qu'on le choisisse de nouveau.

const SKETCH_HISTORY = 50;  // gestes gardés pour annuler
const ERASER = 8;           // px du canevas autour de la gomme
const sketches = new WeakMap();  // canevas → état du dessin
// Curseurs de 24 px, clairs cerclés de sombre : visibles sur les deux thèmes.
const cursorOf = (svg, x, y, fallback) => `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='24' height='24' viewBox='0 0 24 24' fill='none' stroke-linecap='round' stroke-linejoin='round'>${svg}</svg>`)}") ${x} ${y}, ${fallback}`;
const SKETCH_CURSORS = {
    pen: cursorOf(['#0f172a', '#f8fafc'].map((c, i) => `<path d='M3 21l1.5-5L16 4.5l3.5 3.5L8 19.5z' stroke='${c}' stroke-width='${3.5 - 2 * i}'/>`).join(''), 3, 21, 'crosshair'),
    eraser: cursorOf(['#0f172a', '#f8fafc'].map((c, i) => `<circle cx='12' cy='12' r='8' stroke='${c}' stroke-width='${3.5 - 2 * i}'/>`).join(''), 12, 12, 'cell'),
    line: 'crosshair',
    circle: 'crosshair',
};

// Les opérations lisibles d'un contenu enregistré ; le reste est ignoré.
function parseSketch(text) {
    let ops;
    try {
        ops = JSON.parse(text || '[]');
    } catch {
        return [];
    }
    if (!Array.isArray(ops)) return [];
    const point = p => !!p && Number.isFinite(+p.x) && Number.isFinite(+p.y);
    return ops.filter(op => op && ((op.type === 'path' && Array.isArray(op.points) && op.points.length && op.points.every(point))
        || (op.type === 'circle' && Array.isArray(op.center) && point(op.center[0]) && Number.isFinite(+op.radius))));
}

// Le noir et le blanc s'inversent avec le thème : un trait reste visible sur le fond.
function shownColor(color) {
    if (dark && color === '#000000') return '#ffffff';
    if (!dark && color === '#ffffff') return '#000000';
    return color;
}

function strokeOp(ctx, op) {
    ctx.beginPath();
    ctx.strokeStyle = shownColor(op.color);
    ctx.lineWidth = +op.lineWidth || 3;
    if (op.type === 'circle') {
        ctx.arc(+op.center[0].x, +op.center[0].y, Math.abs(+op.radius), 0, 2 * Math.PI);
    } else {
        ctx.moveTo(+op.points[0].x, +op.points[0].y);
        if (op.points.length === 1) ctx.lineTo(+op.points[0].x + 0.01, +op.points[0].y);  // un clic : un point
        op.points.slice(1).forEach(p => ctx.lineTo(+p.x, +p.y));
    }
    ctx.stroke();
}

// Le canevas (ou son id) redessiné avec ces opérations.
function redrawCanvas(canvas, ops) {
    if (typeof canvas === 'string') canvas = document.getElementById(canvas);
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    (ops || []).forEach(op => strokeOp(ctx, op));
}

// L'outil du dessin de ce canevas (pen, line, circle, eraser), pour la barre du node.
function sketchTool(canvas) {
    return sketches.get(canvas)?.tool || 'pen';
}

// Couleur des prochains traits (roue des couleurs, interface.js).
function sketchColor(canvas, color) {
    const state = sketches.get(canvas);
    if (state) state.color = color;
}

// Distance d'un point au segment [a, b].
function segmentDistance(p, a, b) {
    const dx = b.x - a.x, dy = b.y - a.y, length = dx * dx + dy * dy;
    const t = length ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / length)) : 0;
    return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy);
}

function touches(op, p) {
    const reach = ERASER + (+op.lineWidth || 3) / 2;
    if (op.type === 'circle') return Math.abs(Math.hypot(p.x - op.center[0].x, p.y - op.center[0].y) - Math.abs(op.radius)) <= reach;
    const points = op.points.map(q => ({ x: +q.x, y: +q.y }));
    if (points.length === 1) return Math.hypot(p.x - points[0].x, p.y - points[0].y) <= reach;
    return points.slice(1).some((q, i) => segmentDistance(p, points[i], q) <= reach);
}

// Branche le dessin d'un node : son canevas et les boutons de sa barre Dessin (déclenchés par la barre du node).
function sketch(node, canvas, buttons) {
    const state = { tool: 'pen', color: dark ? '#ffffff' : '#000000', width: +buttons.size.value || 3,
        ops: parseSketch(node.getAttribute('canvascontent')), past: [], future: [], written: node.getAttribute('canvascontent') };
    sketches.set(canvas, state);
    const usable = () => node.getAttribute('type') === 'canvas' && node.getAttribute('lock') !== '1';

    const write = () => {
        state.written = JSON.stringify(state.ops);
        node.setAttribute('canvascontent', state.written);
        redrawCanvas(canvas, state.ops);
        save(node);
    };
    const commit = before => {
        state.past.push(before);
        if (state.past.length > SKETCH_HISTORY) state.past.shift();
        state.future = [];
        write();
    };
    // Contenu changé ailleurs (chargement, collage, Ctrl+Z, salon) : on le relit, l'historique local repart de là.
    new MutationObserver(() => {
        const text = node.getAttribute('canvascontent');
        if (text === state.written) return;
        state.written = text;
        state.ops = parseSketch(text);
        state.past = [];
        state.future = [];
        redrawCanvas(canvas, state.ops);
    }).observe(node, { attributes: true, attributeFilter: ['canvascontent'] });

    const cursor = () => { canvas.style.cursor = usable() ? SKETCH_CURSORS[state.tool] : ''; };
    canvas.addEventListener('mouseover', cursor);

    const at = event => {
        const r = canvas.getBoundingClientRect();
        const round = v => Math.round(v * 10) / 10;
        return { x: round((event.clientX - r.left) * canvas.width / r.width), y: round((event.clientY - r.top) * canvas.height / r.height) };
    };

    let gesture = null;
    const move = event => {
        const p = at(event), { op } = gesture;
        if (!op) {
            const kept = state.ops.filter(item => !touches(item, p));
            if (kept.length === state.ops.length) return;
            state.ops = kept;
        } else if (op.type === 'circle') {
            op.radius = Math.round(Math.hypot(p.x - op.center[0].x, p.y - op.center[0].y) * 10) / 10;
        } else if (state.tool === 'line') {
            op.points[1] = p;
        } else {
            const last = op.points[op.points.length - 1];
            if (Math.hypot(p.x - last.x, p.y - last.y) < 1) return;
            op.points.push(p);
            strokeOp(canvas.getContext('2d'), { ...op, points: [last, p] });  // main levée : seul le nouveau bout
            return;
        }
        redrawCanvas(canvas, state.ops);
    };
    const end = () => {
        document.removeEventListener('mousemove', move);
        const { op, before } = gesture;
        gesture = null;
        const empty = op && (op.type === 'circle' ? op.radius < 1
            : state.tool === 'line' && op.points[0].x === op.points[1].x && op.points[0].y === op.points[1].y);
        if (empty) state.ops.pop();
        if (state.ops.length !== before.length) commit(before);  // un trait ajouté ou gommé
        else redrawCanvas(canvas, state.ops);
    };
    // Appui au centre d'un dessin : on dessine, même quand le disque du node sélectionné couvre le canevas ; la couronne
    // sélectionne et déplace le node, comme pour tous les nodes.
    node.addEventListener('mousedown', event => {
        if (event.button !== 0 || !usable() || gesture || event.ctrlKey || event.shiftKey || event.metaKey) return;
        if (![canvas, node.children[1], node.children[2]].includes(event.target)) return;
        // la couronne, comptée comme si le pointeur touchait le canevas (le disque, lui, compte tout entier pour Nodz)
        if (selectionArea({ clientX: event.clientX, clientY: event.clientY, target: canvas }, node, 'up')) return;
        const box = node.children[0].getBoundingClientRect();
        if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) return;
        event.preventDefault();
        event.stopPropagation();  // ni glisser du node, ni sélection rectangle
        hideParams(node);
        const p = at(event), before = state.ops.slice();
        let op = null;
        if (state.tool === 'circle') op = { type: 'circle', color: state.color, lineWidth: state.width, center: [p], radius: 0 };
        else if (state.tool !== 'eraser') op = { type: 'path', color: state.color, lineWidth: state.width, points: state.tool === 'line' ? [p, p] : [p] };
        if (op) state.ops.push(op);
        gesture = { op, before };
        document.addEventListener('mousemove', move);
        document.addEventListener('mouseup', end, { once: true });
        move(event);
    }, true);

    const choose = tool => () => {
        state.tool = state.tool === tool ? 'pen' : tool;
        cursor();
    };
    buttons.eraser.addEventListener('mousedown', choose('eraser'));
    buttons.line.addEventListener('mousedown', choose('line'));
    buttons.circle.addEventListener('mousedown', choose('circle'));
    buttons.size.addEventListener('input', () => { state.width = +buttons.size.value; });
    buttons.undo.addEventListener('mousedown', () => {
        if (!state.past.length) return;
        state.future.push(state.ops);
        state.ops = state.past.pop();
        write();
    });
    buttons.redo.addEventListener('mousedown', () => {
        if (!state.future.length) return;
        state.past.push(state.ops);
        state.ops = state.future.pop();
        write();
    });
    buttons.clear.addEventListener('mousedown', () => {
        if (state.ops.length) {
            const before = state.ops;
            state.ops = [];
            commit(before);
        }
    });
    redrawCanvas(canvas, state.ops);
}
