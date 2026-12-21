// Un lien qui passe sous un node n'y est plus dessiné, sans rien changer aux nodes (leur fond reste transparent) : le
// tracé de chaque lien est coupé par des pointillés calculés (stroke-dasharray), plein hors des nodes, vide dessous.
// Un masque SVG ferait de même, mais à plusieurs centaines de liens il coûtait une seconde par image.
// Les liens finissent déjà au bord de leurs deux nodes : seul le passage à travers un autre node disparaît. Tout est
// dans le repère de l'univers (celui des liens) : la vue qui bouge ou zoome n'y change rien. Le calcul est refait à
// l'image suivante quand un node bouge, grandit, change de forme, ou qu'un node ou un lien apparaît ou disparaît.

const WATCHED = ['transform', 'r', 'cx', 'cy', 'x', 'y', 'width', 'height', 'shape', 'style', 'class', 'x1', 'y1', 'x2', 'y2'];

// Intervalle [t0, t1] (0 = début du lien, 1 = fin) du segment a→b à l'intérieur de la forme, ou rien.
function inside(shape, a, b) {
    const dx = b.x - a.x, dy = b.y - a.y;
    if (shape.r !== undefined) {
        const fx = a.x - shape.x, fy = a.y - shape.y;
        const A = dx * dx + dy * dy, B = 2 * (fx * dx + fy * dy), C = fx * fx + fy * fy - shape.r * shape.r;
        const delta = B * B - 4 * A * C;
        if (!A || delta <= 0) return null;
        const root = Math.sqrt(delta);
        const t0 = Math.max(0, (-B - root) / (2 * A)), t1 = Math.min(1, (-B + root) / (2 * A));
        return t0 < t1 ? [t0, t1] : null;
    }
    let t0 = 0, t1 = 1;  // rectangle : découpe de Liang-Barsky
    for (const [p, q] of [[-dx, a.x - shape.x], [dx, shape.x + shape.w - a.x], [-dy, a.y - shape.y], [dy, shape.y + shape.h - a.y]]) {
        if (!p) {
            if (q < 0) return null;
            continue;
        }
        const t = q / p;
        if (p < 0) t0 = Math.max(t0, t);
        else t1 = Math.min(t1, t);
        if (t0 >= t1) return null;
    }
    return [t0, t1];
}

export function createLinkMask() {
    const universe = document.getElementById('universe');

    // Surface d'un node dans le repère de l'univers (sa transformation, et celle de Nodz par CSS, comprises).
    function area(node) {
        if (node.style.display === 'none' || node.classList.contains('gardien-filtered')) return null;
        const square = node.getAttribute('shape') === 'square';
        const shape = node.children[square ? 2 : 1];
        const ctm = shape?.getCTM?.(), base = universe.getCTM();
        if (!ctm || !base) return null;
        const m = base.inverse().multiply(ctm);
        if (square) {
            const p = new DOMPoint(+shape.getAttribute('x'), +shape.getAttribute('y')).matrixTransform(m);
            return { id: node.id, x: p.x, y: p.y, w: +shape.getAttribute('width') * m.a, h: +shape.getAttribute('height') * m.d };
        }
        const c = new DOMPoint(+shape.getAttribute('cx'), +shape.getAttribute('cy')).matrixTransform(m);
        return { id: node.id, x: c.x, y: c.y, r: +shape.getAttribute('r') * Math.hypot(m.a, m.b) };
    }

    function cut(link, areas) {
        const a = { x: +link.getAttribute('x1'), y: +link.getAttribute('y1') }, b = { x: +link.getAttribute('x2'), y: +link.getAttribute('y2') };
        const length = Math.hypot(b.x - a.x, b.y - a.y);
        const ends = [link.getAttribute('Node1'), link.getAttribute('Node2')];
        const left = Math.min(a.x, b.x), right = Math.max(a.x, b.x), top = Math.min(a.y, b.y), bottom = Math.max(a.y, b.y);
        const holes = [];
        for (const shape of length ? areas : []) {
            if (ends.includes(shape.id)) continue;
            const reach = shape.r ?? 0;  // tri rapide : la boîte du lien et celle de la forme se touchent
            const [sl, sr, st, sb] = shape.r !== undefined ? [shape.x - reach, shape.x + reach, shape.y - reach, shape.y + reach]
                : [shape.x, shape.x + shape.w, shape.y, shape.y + shape.h];
            if (sr < left || sl > right || sb < top || st > bottom) continue;
            const span = inside(shape, a, b);
            if (span) holes.push(span);
        }
        if (!holes.length) {
            if (link.style.strokeDasharray) link.style.strokeDasharray = '';
            return;
        }
        holes.sort((p, q) => p[0] - q[0]);
        const dashes = [];
        let at = 0;
        for (const [t0, t1] of holes) {
            if (t1 <= at) continue;
            dashes.push(Math.max(0, t0 - at) * length, (t1 - Math.max(t0, at)) * length);
            at = t1;
        }
        dashes.push((1 - at) * length, length);  // la fin du lien, puis rien (le motif ne se répète pas)
        link.style.strokeDasharray = dashes.map(d => d.toFixed(1)).join(' ');
    }

    let queued = false;
    const refresh = () => {
        queued = false;
        const areas = [...universe.querySelectorAll(':scope > .node-group')].map(area).filter(Boolean);
        universe.querySelectorAll(':scope > .link').forEach(link => cut(link, areas));
    };
    const later = () => {
        if (!queued) {
            queued = true;
            requestAnimationFrame(refresh);
        }
    };
    // Seuls comptent : un node ou un lien qui arrive ou part, la place, la taille et la forme d'un node, les bouts d'un
    // lien. Pas le texte qu'on tape, ni les pointillés écrits ici.
    const node = target => target.classList?.contains('node-group') || target.parentNode?.classList?.contains('node-group');
    new MutationObserver(records => {
        if (records.some(r => (r.type === 'childList' ? r.target === universe
            : node(r.target) || (r.target.classList?.contains('link') && r.attributeName !== 'style')))) later();
    }).observe(universe, { childList: true, subtree: true, attributes: true, attributeFilter: WATCHED });
    refresh();
}
