// Forme des prochains nodes, choisie dans le dock à côté du style des liens : cercle, carré ou sans. Un clic passe à la
// suivante ; le choix est gardé par navigateur. Elle s'applique aux nodes que l'on crée d'un geste (double-clic, Espace,
// enfant, palette). Un node chargé, collé ou posé par un module (galerie, import) garde sa forme.

import { t } from './i18n.js';

const KEY = 'gardien-new-shape';
const ORDER = ['circle', 'square', 'none'];

export function createNewShape({ bridge }) {
    const links = document.getElementById('linksButton');
    if (!links || !bridge) return;
    let shape = 'circle';
    try { if (ORDER.includes(localStorage.getItem(KEY))) shape = localStorage.getItem(KEY); } catch { /* stockage indisponible */ }

    const button = Object.assign(document.createElement('button'), { type: 'button', className: 'menuBtn', id: 'shapeButton' });
    links.after(button);
    function paint() {
        button.dataset.shape = shape;
        const label = t('dock.shape', { shape: t(`dock.shape.${shape}`) });
        button.title = label;
        button.setAttribute('aria-label', label);
    }
    paint();
    button.addEventListener('click', () => {
        shape = ORDER[(ORDER.indexOf(shape) + 1) % ORDER.length];
        try { localStorage.setItem(KEY, shape); } catch { /* stockage indisponible */ }
        paint();
    });

    // Un collage pose la forme du node copié juste après l'avoir créé : on la voit passer et on la laisse. Les relevés
    // peuvent partir avant la vérification (une seule notification pour tous les observateurs de la page) : on les garde.
    const touched = new WeakSet();
    const keep = records => records.forEach(record => touched.add(record.target));
    const watch = new MutationObserver(keep);
    watch.observe(universe, { subtree: true, attributes: true, attributeFilter: ['shape'] });
    const inner = window.createNode;
    window.createNode = function (...args) {
        const node = inner(...args);
        if (shape === 'circle' || args[2] !== undefined || isLoading || bridge.making()) return node;
        touched.delete(node);
        queueMicrotask(() => {
            keep(watch.takeRecords());
            if (touched.has(node) || !node.isConnected) return;
            const active = document.activeElement;  // l'écriture qui s'ouvre sur le node neuf continue
            bridge.shape(node, shape);
            if (active !== document.activeElement) active?.focus?.({ preventScroll: true });
        });
        return node;
    };
}
