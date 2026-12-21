// Likes des nodes, comme un vote : un par personne. Clic droit sur un node : il tourne sur lui-même (Nodz) et gagne
// le like ; un second clic droit, ou un clic sur la pastille, le retire. Enregistré aussitôt.
// Ici, l'animation et la pastille : un cœur éclate au centre du node et des petits cœurs s'en échappent ; une
// pastille au coin haut droit, sous les panneaux, suit le node à chaque image (déplacement, taille). Elle ne porte un
// nombre qu'au-delà d'un like (anciens univers). Elle suit la règle d'attrape : cachée quand le node est trop petit à
// l'écran (KNOB_ROOM). Le like se lit sur l'attribut « likes » du node : un like venu d'un salon s'anime aussi.

import { show, setStyle } from './frames.js';
import { t } from './i18n.js';
import { KNOB_ROOM, shapeOf } from './nodebar.js';

const HEART = 'M12 21s-7.5-4.6-9.6-9.2C.9 8.5 2.8 4.5 6.6 4.5c2.2 0 3.9 1.3 5.4 3.2 1.5-1.9 3.2-3.2 5.4-3.2 3.8 0 5.7 4 4.2 7.3C19.5 16.4 12 21 12 21z';
const SPARKS = 8;      // petits cœurs de l'éclat
const BURST = 1100;    // ms, durée de l'éclat

const heart = className => {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('class', className);
    svg.setAttribute('aria-hidden', 'true');
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', HEART);
    svg.append(path);
    return svg;
};
const likesOf = node => parseInt(node.getAttribute('likes'), 10) || 0;

export function createLikes() {
    const layer = Object.assign(document.createElement('div'), { id: 'gardien-likes' });
    document.body.append(layer);
    const badges = new Map();  // id du node → pastille
    const liked = new Set();   // nodes à pastille

    function badge(id) {
        if (!badges.has(id)) {
            const b = Object.assign(document.createElement('button'), { type: 'button', className: 'glk-badge', title: t('lk.remove') });
            b.setAttribute('aria-label', t('lk.remove'));
            b.append(heart('glk-icon'), document.createElement('b'));
            b.addEventListener('mousedown', event => event.stopPropagation());
            b.addEventListener('click', event => {
                event.stopPropagation();
                const node = document.getElementById(id);
                if (!node) return;
                node.setAttribute('likes', 0);
                save(node);
            });
            layer.append(b);
            badges.set(id, b);
        }
        return badges.get(id);
    }

    // Centre et demi-taille à l'écran du node, ou null s'il n'est pas affiché.
    function place(node) {
        const shape = node.isConnected && node.style.display !== 'none' && !node.classList.contains('gardien-filtered') && shapeOf(node);
        if (!shape) return null;
        const r = shape.getBoundingClientRect();
        return { r, half: Math.max(r.width, r.height) / 2, x: r.left + r.width / 2, y: r.top + r.height / 2 };
    }

    (function draw() {
        badges.forEach((b, id) => { if (!liked.has(id)) { b.remove(); badges.delete(id); } });
        liked.forEach(id => {
            const node = document.getElementById(id);
            const at = node && likesOf(node) ? place(node) : null;
            const b = badge(id);
            if (!at || at.half < KNOB_ROOM || at.r.right < 0 || at.r.bottom < 0 || at.r.left > innerWidth || at.r.top > innerHeight) return show(b, false);
            const square = node.getAttribute('shape') === 'square';
            const x = square ? at.r.right : at.x + at.half * Math.SQRT1_2;
            const y = square ? at.r.top : at.y - at.half * Math.SQRT1_2;
            const n = likesOf(node) > 1 ? String(likesOf(node)) : '';
            if (b.lastChild.textContent !== n) b.lastChild.textContent = n;
            setStyle(b, 'transform', `translate(${Math.round(x)}px, ${Math.round(y)}px) translate(-50%, -50%)`);
            show(b, true);
        });
        requestAnimationFrame(draw);
    })();

    // Éclat : un grand cœur au centre du node, des petits en couronne, la pastille qui rebondit.
    function burst(node) {
        const at = place(node);
        if (!at || at.r.right < 0 || at.r.bottom < 0 || at.r.left > innerWidth || at.r.top > innerHeight) return;
        const size = Math.round(Math.min(160, Math.max(48, at.half * 1.2)));
        const box = Object.assign(document.createElement('div'), { className: 'glk-burst' });
        box.style.cssText = `left: ${Math.round(at.x)}px; top: ${Math.round(at.y)}px; --size: ${size}px;`;
        box.append(heart('glk-big'));
        for (let i = 0; i < SPARKS; i++) {
            const spark = heart('glk-spark');
            const angle = (i / SPARKS) * 2 * Math.PI - Math.PI / 2;
            const reach = size * (0.75 + 0.25 * (i % 2));
            spark.style.cssText = `--dx: ${Math.round(Math.cos(angle) * reach)}px; --dy: ${Math.round(Math.sin(angle) * reach)}px; animation-delay: ${60 + (i % 3) * 40}ms;`;
            box.append(spark);
        }
        layer.append(box);
        setTimeout(() => box.remove(), BURST);
        const b = badges.get(node.id);
        if (b) {
            b.classList.remove('bump');
            void b.offsetWidth;  // relance l'animation
            b.classList.add('bump');
        }
    }

    // Les likes se lisent sur les nodes : au chargement (pastilles) et à chaque nouveau like (éclat).
    function scan() {
        liked.clear();
        universe.querySelectorAll('.node-group[likes]').forEach(node => { if (likesOf(node) > 0) liked.add(node.id); });
    }
    new MutationObserver(records => {
        let added = false;
        for (const record of records) {
            const node = record.target;
            if (record.type === 'childList') { added ||= [...record.addedNodes].some(n => n.classList?.contains('node-group')); continue; }
            if (!node.classList?.contains('node-group')) continue;
            const before = parseInt(record.oldValue, 10) || 0;
            if (likesOf(node) > 0) liked.add(node.id); else liked.delete(node.id);
            if (likesOf(node) > before && !isLoading) burst(node);
        }
        if (added) scan();
    }).observe(universe, { subtree: true, childList: true, attributes: true, attributeFilter: ['likes'], attributeOldValue: true });
    scan();
}
