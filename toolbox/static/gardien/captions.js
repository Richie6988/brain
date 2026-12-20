// Le nom du fichier sous l'aperçu d'un node document : on reconnaît « rapport.pdf » sans l'ouvrir, et l'on sait d'où
// vient ce que la recherche a trouvé. Vu de loin (node plus petit que la règle d'attrape, KNOB_ROOM), la légende passe
// en petit ; elle ne se cache que pour un node réduit à un point.

import { show, setStyle } from './frames.js';
import { KNOB_ROOM, shapeOf } from './nodebar.js';

const SCAN = 500;  // ms entre deux relevés des nodes document (les positions, elles, suivent chaque image)
const GAP = 6;     // px entre le bas du node et la légende
const DOT = 8;     // px de rayon à l'écran sous lesquels le node n'est qu'un point : pas de légende

export function createCaptions() {
    const layer = Object.assign(document.createElement('div'), { id: 'gardien-captions' });
    document.body.append(layer);
    const tags = new Map();  // node → légende
    let nodes = [];

    setInterval(() => {
        nodes = [...document.querySelectorAll('.node-group[type="file"][filename]:not([filename=""])')];
        tags.forEach((tag, node) => { if (!nodes.includes(node)) { tag.remove(); tags.delete(node); } });
    }, SCAN);

    (function draw() {
        for (const node of nodes) {
            let tag = tags.get(node);
            if (!tag) {
                tag = Object.assign(document.createElement('span'), { className: 'gcap' });
                layer.append(tag);
                tags.set(node, tag);
            }
            const shape = node.isConnected && node.style.display !== 'none' && !node.classList.contains('gardien-filtered') && shapeOf(node);
            const r = shape ? shape.getBoundingClientRect() : null;  // shape vaut false pour un node caché : ?. ne l'arrête pas
            const radius = r ? Math.max(r.width, r.height) / 2 : 0;
            if (!r || radius < DOT || r.right < 0 || r.bottom < 0 || r.left > innerWidth || r.top > innerHeight) {
                show(tag, false);
                continue;
            }
            const name = node.getAttribute('filename');
            if (tag.textContent !== name) tag.textContent = tag.title = name;
            tag.classList.toggle('far', radius < KNOB_ROOM);
            setStyle(tag, 'max-width', `${Math.round(Math.max(r.width, 160))}px`);
            setStyle(tag, 'transform', `translate(${Math.round(r.left + r.width / 2)}px, ${Math.round(r.bottom + GAP)}px) translateX(-50%)`);
            show(tag, true);
        }
        requestAnimationFrame(draw);
    })();
}
