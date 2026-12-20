// Le nom du fichier dans le bas d'un node document : on reconnaît « rapport.pdf » sans l'ouvrir, et l'on sait d'où
// vient ce que la recherche a trouvé. La légende reste dans le node et suit sa taille à l'écran : elle rapetisse au
// dézoom au lieu de déborder, et se cache quand elle deviendrait illisible.

import { show, setStyle } from './frames.js';
import { shapeOf } from './nodebar.js';

const SCAN = 500;    // ms entre deux relevés des nodes document (les positions, elles, suivent chaque image)
const FONT = 12;     // px, taille de la légende sur un grand node
const SCALE = 0.13;  // taille de la légende rapportée au rayon du node à l'écran
const MIN = 6;       // px sous lesquels la légende est illisible : cachée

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
            const radius = r ? Math.min(r.width, r.height) / 2 : 0;
            const font = Math.round(Math.min(FONT, radius * SCALE) * 2) / 2;
            if (!r || font < MIN || r.right < 0 || r.bottom < 0 || r.left > innerWidth || r.top > innerHeight) {
                show(tag, false);
                continue;
            }
            const name = node.getAttribute('filename');
            if (tag.textContent !== name) tag.textContent = tag.title = name;
            // Contre le bord bas, dans l'espace que l'aperçu laisse libre ; un cercle borne la largeur à sa corde.
            const inset = font * 1.1 + radius * 0.05;
            const square = node.getAttribute('shape') === 'square';
            const y = r.bottom - inset;
            const chord = 2 * Math.sqrt(Math.max(0, radius ** 2 - (radius - inset) ** 2));
            setStyle(tag, 'font-size', `${font}px`);
            setStyle(tag, 'max-width', `${Math.round(square ? r.width * 0.88 : chord * 0.92)}px`);
            setStyle(tag, 'transform', `translate(${Math.round(r.left + r.width / 2)}px, ${Math.round(y)}px) translate(-50%, -50%)`);
            show(tag, true);
        }
        requestAnimationFrame(draw);
    })();
}
