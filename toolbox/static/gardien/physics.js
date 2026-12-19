// Physique de la Répulsion (menu Disposition) : les nodes se repoussent comme des charges (loi en 1/d², de Coulomb), leurs
// liens les retiennent comme des ressorts (Hooke), un léger rappel les ramène vers le centre de la zone, et
// l'amortissement les pose. On les voit glisser, s'écarter, rebondir un peu puis se poser. Les autres nodes ne bougent
// pas mais repoussent ; un node verrouillé ou tenu à la souris ne bouge pas non plus. Une fois posés, les nodes sont
// sauvegardés, en une seule transaction Ctrl+Z.
// L'espace est infini : aucun lien ne doit passer sur un node. Autour d'un node très relié (un groupe d'import CSV),
// ses voisins se rangent sur un seul anneau, aussi grand qu'il le faut (sur plusieurs anneaux, les liens vers
// l'anneau extérieur traverseraient l'intérieur) ; et un node qu'un lien traverse s'en écarte.
// Un gros ensemble se calcule d'abord hors écran (grille de voisinage, refroidissement progressif), puis se joue en
// une glissade vers les places trouvées : la simulation image par image ne tiendrait pas le rythme.

import { dragging } from './gesture.js';
import { bulk } from './bulk.js';

const CHARGE = 3;        // répulsion : accélération au contact (d = ra + rb), en unités par image²
const REACH = 5;         // au-delà de REACH × (ra + rb), deux nodes s'ignorent
const SPRING = 0.03;     // raideur des liens
const REST = 140;        // longueur au repos d'un lien, bord à bord
const CONTACT = 50;      // écart bord à bord sous lequel deux nodes se poussent franchement (ils se touchent)
const FIRM = 0.35;       // raideur de ce contact
const DAMPING = 0.82;    // vitesse gardée d'une image à l'autre
const MAX_SPEED = 30;
const CALM = 0.08;       // vitesse sous laquelle un node est posé
const QUIET = 20;        // images calmes d'affilée avant la fin
const LONGEST = 9000;    // ms au plus après la dernière naissance
const BURST = 3;         // Répulsion : rayon de l'éclatement, en rayons de node par racine du nombre de nodes
const GATHER = 0.004;    // rappel vers le centre de la zone
const GATHER_MAX = 0.3;  // plafond de ce rappel : loin du centre, il écraserait les nodes les uns contre les autres
const DENSE = 8;         // voisins à partir desquels un node range les siens en anneau autour de lui
const GAP = CONTACT;     // écart bord à bord entre deux voisins sur cet anneau
const STAGGER = 16;      // feuilles à partir desquelles un node les pose sur deux anneaux en quinconce
const CLEAR = 40;        // écart entre un node et un lien qui passe à côté de lui
const LARGE = 40;        // au-delà de ce nombre de nodes, la Répulsion se calcule hors écran puis se joue
const ROUNDS = 360;      // itérations de ce calcul
const FAR = 3;           // portée de la répulsion dans ce calcul, en (ra + rb)
const HEAT = 40;         // pas le plus long d'un node au début du calcul (la pose de départ est déjà bonne) ; il refroidit jusqu'à COOL
const COOL = 1;
const PLAY = 1400;       // ms de la glissade vers les places calculées
const CENTRED = 600;     // nodes d'un groupe au-delà desquels on ne cherche plus son centre (un parcours par node)

const radius = node => parseFloat(node.children[1]?.getAttribute('r')) || 60;
const place = node => ({ x: parseFloat(node.getAttribute('x')), y: parseFloat(node.getAttribute('y')) });
const ends = link => [link.getAttribute('Node1'), link.getAttribute('Node2')];

// Les liens de chaque node, lus une fois par Répulsion : voisin et longueur au repos.
function bonds() {
    const near = new Map(), bases = new Map(), rings = new Map();
    const neighbours = node => {
        if (!near.has(node.id)) {
            near.set(node.id, JSON.parse(node.getAttribute('links') || '[]').map(id => {
                const link = document.getElementById(id);
                const other = link && document.getElementById(ends(link).find(end => end !== node.id));
                return other && { link: id, other };
            }).filter(Boolean));
        }
        return near.get(node.id);
    };
    const dense = node => neighbours(node).length >= DENSE;
    // Rayon de l'anneau où tiennent les voisins d'un node très relié, chacun avec son étendue et un écart.
    const around = (node, extent) => neighbours(node).reduce((t, { other }) => t + 2 * extent(other) + GAP, 0) / (2 * Math.PI);
    const base = node => {
        if (!bases.has(node.id)) bases.set(node.id, dense(node) ? around(node, radius) : 0);
        return bases.get(node.id);
    };
    // Étendue d'un node : lui seul, ou lui et l'anneau de ses voisins.
    const reach = node => (dense(node) ? base(node) + Math.max(...neighbours(node).map(({ other }) => radius(other))) : radius(node));
    // L'anneau compte l'étendue de chaque voisin (un groupe et son propre anneau), sauf celle du plus étendu :
    // c'est son parent, qui se pose sur l'anneau comme un voisin simple.
    const ring = node => {
        if (!rings.has(node.id)) {
            if (!dense(node)) rings.set(node.id, 0);
            else {
                const widest = Math.max(...neighbours(node).map(({ other }) => reach(other)));
                let parent = false;
                rings.set(node.id, around(node, other => {
                    const wide = reach(other);
                    if (wide === widest && !parent) {
                        parent = true;
                        return radius(other);
                    }
                    return wide;
                }));
            }
        }
        return rings.get(node.id);
    };
    return node => neighbours(node).map(({ link, other }) => (
        { link, other, length: Math.max(radius(node) + radius(other) + REST, ring(node), ring(other)) }));
}

// Pose de départ d'un gros ensemble, en arbre radial depuis le centre de chaque groupe relié (le node d'où tous les
// autres sont au moins de liens) : chaque node pose ses enfants autour de lui sur un anneau, dans l'ordre où ils
// étaient, chacun avec une place à la mesure de ce qu'il porte, et une place vide face à son parent (le lien qui
// arrive passe par là). L'anneau englobe assez large pour que le sous-arbre d'un enfant n'enferme pas son parent.
// Beaucoup de feuilles : deux anneaux en quinconce, plus serrés ; chaque lien vers l'anneau extérieur passe entre deux
// nodes de l'intérieur, à CLEAR de chacun.
// Rend la longueur de chaque lien de l'arbre ; la physique n'a plus qu'à ajuster.
function seed(free, all, at, spots, ties) {
    const lengths = new Map();
    const left = new Set(free);
    const near = new Map(free.map(i => [i, ties(all[i]).map(tie => at.get(tie.other.id)).filter(j => left.has(j))]));
    const angle = (from, to) => Math.atan2(to.y - from.y, to.x - from.x);
    const walk = start => {  // ordre de parcours en largeur et parent de chacun
        const order = [start], parent = new Map([[start, null]]);
        for (let k = 0; k < order.length; k += 1) {
            near.get(order[k]).forEach(j => {
                if (parent.has(j)) return;
                parent.set(j, order[k]);
                order.push(j);
            });
        }
        return { order, parent };
    };
    while (left.size) {
        const group = walk(left.values().next().value).order;
        group.forEach(i => left.delete(i));
        if (group.length < 3) continue;
        // Centre du groupe : le plus petit nombre de liens jusqu'au plus loin, puis le plus relié.
        const depth = i => {
            const { order, parent } = walk(i);
            let d = 0;
            for (let k = order.at(-1); parent.get(k) !== null; k = parent.get(k)) d += 1;
            return d;
        };
        const scored = group.map(i => [i, group.length > CENTRED ? 0 : depth(i)]);  // très gros groupe : le plus relié
        const top = scored.sort((a, b) => a[1] - b[1] || near.get(b[0]).length - near.get(a[0]).length)[0][0];
        const { order, parent } = walk(top);
        const kids = new Map(order.map(i => [i, []]));
        order.forEach(i => { if (parent.get(i) !== null) kids.get(parent.get(i)).push(i); });
        // De bas en haut : rayon de l'anneau de chaque node et étendue de son sous-arbre.
        const ring = new Map(), outer = new Map(), extent = new Map();
        [...order].reverse().forEach(i => {
            const list = kids.get(i), r = spots[i].r;
            if (!list.length) return extent.set(i, r);
            const big = Math.max(...list.map(j => spots[j].r));
            if (list.length >= STAGGER && list.every(j => !kids.get(j).length)) {
                const inner = Math.max(((list.length + 1) * (big + CLEAR)) / (2 * Math.PI), r + big + REST);
                ring.set(i, inner);
                outer.set(i, inner + 2 * big + GAP);
                return extent.set(i, inner + 3 * big + GAP);
            }
            const up = parent.get(i), slots = list.reduce((t, j) => t + 2 * extent.get(j) + GAP, up === null ? 0 : 2 * (big + CLEAR));
            const widest = Math.max(...list.map(j => extent.get(j)));
            const radiusOf = Math.max(slots / (2 * Math.PI), widest + r + GAP, ...list.map(j => r + spots[j].r + REST));
            ring.set(i, radiusOf);
            extent.set(i, radiusOf + widest);
        });
        // De haut en bas : chaque enfant à sa place sur l'anneau de son parent.
        order.forEach(i => {
            const list = kids.get(i);
            if (!list.length) return;
            const me = spots[i], up = parent.get(i);
            const back = up === null ? null : angle(me, spots[up]);
            const turn = a => (((a - (back ?? -Math.PI)) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);  // angle depuis le parent
            list.sort((a, b) => turn(angle(me, spots[a])) - turn(angle(me, spots[b])));
            const set = (j, a, length) => {
                spots[j].x = me.x + length * Math.cos(a);
                spots[j].y = me.y + length * Math.sin(a);
                lengths.set(`${i} ${j}`, length);
                lengths.set(`${j} ${i}`, length);
            };
            // Quinconce : places égales, une sur deux à l'extérieur ; la place vide (face au parent, ou n'importe où pour
            // le centre) sépare la première et la dernière, toutes deux à l'intérieur.
            if (outer.has(i)) {
                return list.forEach((j, k) => set(j, (back ?? 0) + (2 * Math.PI * (k + 1)) / (list.length + 1), k % 2 ? outer.get(i) : ring.get(i)));
            }
            const big = Math.max(...list.map(j => spots[j].r));
            const widths = list.map(j => 2 * extent.get(j) + GAP), gap = up === null ? 0 : 2 * (big + CLEAR);
            const total = widths.reduce((t, w) => t + w, gap);
            let at0 = (back ?? -Math.PI) + (Math.PI * gap) / total;
            list.forEach((j, k) => {
                set(j, at0 + (Math.PI * widths[k]) / total, ring.get(i));
                at0 += (2 * Math.PI * widths[k]) / total;
            });
        });
    }
    return lengths;
}

// Un lien qui passe sur un node : le node s'en écarte, les deux bouts du lien reculent d'autant (`move` : qui bouge).
function clear(p, a, b, move) {
    const vx = b.x - a.x, vy = b.y - a.y, span = vx * vx + vy * vy;
    if (!span) return;
    const k = ((p.x - a.x) * vx + (p.y - a.y) * vy) / span;
    if (k <= 0 || k >= 1) return;  // au-delà des bouts : la répulsion entre nodes s'en charge
    let dx = p.x - (a.x + k * vx), dy = p.y - (a.y + k * vy);
    const d = Math.hypot(dx, dy), need = p.r + CLEAR;
    if (d >= need) return;
    if (d < 1) {  // pile sur le lien : de côté
        dx = -vy;
        dy = vx;
    }
    const norm = Math.hypot(dx, dy), f = FIRM * (need - d);
    const ux = (f * dx) / norm, uy = (f * dy) / norm;
    move(p, ux, uy);
    move(a, -ux * (1 - k), -uy * (1 - k));
    move(b, -ux * k, -uy * k);
}

// Répulsion entre deux nodes : charge en 1/d² et contact ferme.
function repel(a, b, out) {
    const reach = a.r + b.r;
    let dx = a.x - b.x, dy = a.y - b.y;
    const d = Math.hypot(dx, dy);
    if (d < 1) {  // deux nodes au même point : un écart au hasard
        dx = Math.random() - 0.5;
        dy = Math.random() - 0.5;
    }
    const push = CHARGE * (reach * reach) / Math.max(d * d, 1) + FIRM * Math.max(0, reach + CONTACT - d);
    const norm = Math.hypot(dx, dy) || 1;
    out.x += (push * dx) / norm;
    out.y += (push * dy) / norm;
}

// Rappel vers le centre, plafonné à `most`.
function gather(a, home, tether, out, most = GATHER_MAX) {
    const dx = home.x - a.x, dy = home.y - a.y, d = Math.hypot(dx, dy) || 1;
    const force = Math.min(tether * d, most);
    out.x += (force * dx) / d;
    out.y += (force * dy) / d;
}

// Places d'un gros ensemble, calculées sans toucher la page. Les autres nodes de la dimension repoussent sans bouger.
function solve(nodes) {
    const all = [...document.querySelectorAll('.node-group')];
    const at = new Map(all.map((node, i) => [node.id, i]));
    const spots = all.map(node => ({ ...place(node), r: radius(node), fx: 0, fy: 0, free: false }));
    const free = nodes.filter(node => at.has(node.id) && node.getAttribute('lock') !== '1').map(node => at.get(node.id));
    free.forEach(i => { spots[i].free = true; });
    const ties = bonds();
    // Tous les liens de la dimension : un node libre ne doit passer sous aucun.
    const seen = new Set(), segments = [];
    all.forEach((node, i) => ties(node).forEach(({ link, other }) => {
        if (seen.has(link) || !at.has(other.id)) return;
        seen.add(link);
        segments.push([i, at.get(other.id)]);
    }));
    const home = { x: free.reduce((t, i) => t + spots[i].x, 0) / free.length, y: free.reduce((t, i) => t + spots[i].y, 0) / free.length };
    const lengths = seed(free, all, at, spots, ties);
    const springs = free.map(i => ties(all[i]).filter(tie => at.has(tie.other.id))
        .map(tie => ({ ...tie, j: at.get(tie.other.id), length: lengths.get(`${i} ${at.get(tie.other.id)}`) ?? tie.length })));
    const cell = 2 * FAR * Math.max(...spots.map(spot => spot.r));
    const key = (cx, cy) => `${cx} ${cy}`;
    const push = (spot, x, y) => {
        if (!spot.free) return;
        spot.fx += x;
        spot.fy += y;
    };
    const decay = (COOL / HEAT) ** (1 / ROUNDS);
    let heat = HEAT;
    for (let round = 0; round < ROUNDS; round += 1) {
        const grid = new Map(), lanes = new Map();
        const file = (map, cx, cy, item) => {
            const k = key(cx, cy);
            if (!map.has(k)) map.set(k, new Set());
            map.get(k).add(item);
        };
        spots.forEach((spot, i) => file(grid, Math.floor(spot.x / cell), Math.floor(spot.y / cell), i));
        // Chaque lien noté dans les cases qu'il traverse.
        segments.forEach(([i, j], n) => {
            const a = spots[i], b = spots[j], steps = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / (cell / 2));
            for (let step = 0; step <= steps; step += 1) {
                const k = step / Math.max(steps, 1);
                file(lanes, Math.floor((a.x + k * (b.x - a.x)) / cell), Math.floor((a.y + k * (b.y - a.y)) / cell), n);
            }
        });
        free.forEach((i, n) => {
            const a = spots[i], force = { x: 0, y: 0 };
            if (!springs[n].length) gather(a, home, GATHER, force);  // les nodes reliés, leurs liens les tiennent
            const cx = Math.floor(a.x / cell), cy = Math.floor(a.y / cell), crossing = new Set();
            for (let gx = cx - 1; gx <= cx + 1; gx += 1) {
                for (let gy = cy - 1; gy <= cy + 1; gy += 1) {
                    (grid.get(key(gx, gy)) || []).forEach(j => {
                        const b = spots[j];
                        if (j !== i && Math.hypot(a.x - b.x, a.y - b.y) <= FAR * (a.r + b.r)) repel(a, b, force);
                    });
                    (lanes.get(key(gx, gy)) || []).forEach(lane => crossing.add(lane));
                }
            }
            springs[n].forEach(({ j, length }) => {
                const b = spots[j], d = Math.hypot(b.x - a.x, b.y - a.y) || 1, f = SPRING * (d - length);
                force.x += (f * (b.x - a.x)) / d;
                force.y += (f * (b.y - a.y)) / d;
            });
            push(a, force.x, force.y);
            crossing.forEach(lane => {
                const [j, k] = segments[lane];
                if (j !== i && k !== i) clear(a, spots[j], spots[k], push);
            });
        });
        // Pas d'équilibre d'un node amorti (force / (1 - amortissement)), plafonné par la chaleur du moment.
        free.forEach(i => {
            const spot = spots[i];
            let mx = spot.fx / (1 - DAMPING), my = spot.fy / (1 - DAMPING);
            const step = Math.hypot(mx, my);
            if (step > heat) {
                mx *= heat / step;
                my *= heat / step;
            }
            spot.x += mx;
            spot.y += my;
            spot.fx = spot.fy = 0;
        });
        heat = Math.max(COOL, heat * decay);
    }
    return free.map(i => ({ node: all[i], x: spots[i].x, y: spots[i].y }));
}

// Arrivée qui dépasse un peu sa cible puis s'y pose.
const landing = k => 1 + 1.6 * (k - 1) ** 3 + 0.6 * (k - 1) ** 2;

const TRANSFORM = /translate\((-?\d+\.?\d*),\s*(-?\d+\.?\d*)\)\s*scale\((-?\d+\.?\d*)\)/;

// Déplace un node dans l'univers comme le glissé de Nodz (transform à l'écran, x / y en base, y vers le haut).
function shift(node, dx, dy) {
    const match = (node.getAttribute('transform') || '').match(TRANSFORM);
    if (!match) return;
    node.setAttribute('transform', `translate(${(parseFloat(match[1]) + dx).toFixed(3)}, ${(parseFloat(match[2]) - dy).toFixed(3)}) scale(${match[3]})`);
    node.setAttribute('x', parseFloat(node.getAttribute('x')) + dx);
    node.setAttribute('y', parseFloat(node.getAttribute('y')) + dy);
}

export function createPhysics({ timeline }) {
    const bodies = new Map();  // id → { node, vx, vy, home }
    let frame = 0, calm = 0, born = 0, ties = bonds();

    function add(node, body = {}) {
        if (!node || bodies.has(node.id)) return;
        if (!frame) ties = bonds();  // liens relus à chaque Répulsion
        bodies.set(node.id, { node, ...body, ties: ties(node) });
        born = performance.now();
        calm = 0;
        if (!frame) {
            timeline.begin();  // les positions finales : un seul Ctrl+Z
            frame = requestAnimationFrame(step);
        }
    }

    // Les nodes partent en éclats dans des directions tirées au hasard, loin du centre, ce qui défait les liens croisés ;
    // puis les liens les ramènent vers leurs voisins et un rappel doux vers le centre regroupe. Ils restent sélectionnés.
    function arrange(nodes) {
        if (!nodes.length) return;
        if (nodes.length > LARGE) return glide(nodes);
        const spots = nodes.map(place);
        const center = { x: spots.reduce((t, p) => t + p.x, 0) / nodes.length, y: spots.reduce((t, p) => t + p.y, 0) / nodes.length };
        const span = BURST * Math.sqrt(nodes.length) * (nodes.reduce((t, n) => t + radius(n), 0) / nodes.length);
        nodes.forEach((node, i) => {
            const angle = Math.random() * 2 * Math.PI, far = span * (0.6 + 0.4 * Math.random());
            const x = center.x + far * Math.cos(angle), y = center.y + far * Math.sin(angle);
            // Vitesse qui, amortie image après image, porte le node jusqu'à son éclat.
            add(node, { vx: (x - spots[i].x) * (1 - DAMPING), vy: (y - spots[i].y) * (1 - DAMPING), home: center, tether: GATHER, burst: true });
        });
    }

    // Gros ensemble : places calculées, puis glissade de tous les nodes ensemble ; la promesse se tient une fois posés.
    function glide(nodes) {
        if (frame) return null;
        let done;
        const landed = new Promise(resolve => { done = resolve; });
        const goals = solve(nodes);
        const from = goals.map(({ node }) => place(node));
        const links = new Set(goals.flatMap(({ node }) => JSON.parse(node.getAttribute('links') || '[]')));
        const start = performance.now();
        timeline.begin();
        const tick = now => {
            const k = Math.min(1, (now - start) / PLAY), e = landing(k);
            goals.forEach(({ node, x, y }, i) => {
                if (!node.isConnected) return;
                const p = place(node);
                shift(node, from[i].x + (x - from[i].x) * e - p.x, from[i].y + (y - from[i].y) * e - p.y);
            });
            redraw(links);
            if (k < 1) {
                frame = requestAnimationFrame(tick);
                return;
            }
            frame = 0;
            store(goals.map(({ node }) => node));
            done();
        };
        frame = requestAnimationFrame(tick);
        return landed;
    }

    function redraw(links) {
        links.forEach(linkId => {
            const link = document.getElementById(linkId);
            if (!link || !ends(link).every(id => document.getElementById(id))) return;
            updateLink(link);
            if (linkState === 0) updateLinkColor(link);
        });
    }

    // Les places finales enregistrées en quelques requêtes groupées, en une seule transaction Ctrl+Z.
    function store(nodes) {
        bulk(async () => nodes.forEach(node => { if (node.isConnected) save(node); }));
        timeline.end();
    }

    function held(node) {
        return node.getAttribute('lock') === '1' || dragging() || isLoading || quantum;
    }

    function step() {
        // Positions de la dimension lues une fois par image : chaque paire ne relit plus la page.
        const spots = [...document.querySelectorAll('.node-group')].map(node => ({ node, ...place(node), r: radius(node) }));
        const byId = new Map(spots.map(spot => [spot.node.id, spot]));
        let moving = 0;
        const touched = new Set(), lanes = new Map();  // liens des nodes en mouvement : aucun ne doit passer sur un node
        bodies.forEach(({ node, ties: list }) => list.forEach(({ link, other }) => lanes.set(link, [node.id, other.id])));
        bodies.forEach((body, id) => {
            const { node } = body;
            if (!node.isConnected) return bodies.delete(id);
            if (held(node)) {
                body.vx = body.vy = 0;
                return;
            }
            const a = byId.get(id), force = { x: 0, y: 0 };
            gather(a, body.home, body.tether, force, Infinity);  // petit ensemble : le rappel entier ramène l'éclat
            spots.forEach(b => {
                if (b !== a && Math.hypot(a.x - b.x, a.y - b.y) <= REACH * (a.r + b.r)) repel(a, b, force);
            });
            body.ties.forEach(({ other, length }) => {
                const b = byId.get(other.id);
                if (!b) return;
                const d = Math.hypot(b.x - a.x, b.y - a.y) || 1, f = SPRING * (d - length);
                force.x += (f * (b.x - a.x)) / d;
                force.y += (f * (b.y - a.y)) / d;
            });
            lanes.forEach(([one, two]) => {
                if (one === id || two === id || !byId.has(one) || !byId.has(two)) return;
                clear(a, byId.get(one), byId.get(two), (spot, x, y) => {
                    if (spot !== a) return;
                    force.x += x;
                    force.y += y;
                });
            });
            body.vx = (body.vx + force.x) * DAMPING;
            body.vy = (body.vy + force.y) * DAMPING;
            const speed = Math.hypot(body.vx, body.vy);
            if (body.burst && speed <= MAX_SPEED) body.burst = false;  // l'éclat retombe : la limite de vitesse revient
            if (speed > MAX_SPEED && !body.burst) {
                body.vx *= MAX_SPEED / speed;
                body.vy *= MAX_SPEED / speed;
            }
            if (speed > CALM) {
                moving += 1;
                shift(node, body.vx, body.vy);
                body.ties.forEach(({ link }) => touched.add(link));
            }
        });
        redraw(touched);
        calm = moving ? 0 : calm + 1;
        if (bodies.size && calm < QUIET && performance.now() - born < LONGEST) {
            frame = requestAnimationFrame(step);
            return;
        }
        settle();
    }

    // Posés : chaque node sauvegardé à sa place finale, puis la transaction se ferme.
    function settle() {
        frame = 0;
        store([...bodies.values()].map(({ node }) => node));
        bodies.clear();
    }

    return { arrange };
}
