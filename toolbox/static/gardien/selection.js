// Sélection non destructrice : Nodz peint la forme d'un node sélectionné en jaune épais (classe selectednode), et
// une sélection multiple efface toute la palette. Ici, la forme garde la couleur et l'épaisseur du node ; un halo
// jaune (gardien.css) dit qu'il est sélectionné. Tous les chemins de Nodz passent par la classe : on la suit.
// Un node sans forme (shape none) garde le trait jaune : c'est alors la seule trace de sa sélection.

const NORMAL = '4px';  // épaisseur du trait d'un node (nodeUnselection, elementsCreation.js)

function keep(shape) {
    const node = shape.closest('.node-group');
    if (!node || node.getAttribute('shape') === 'none' || shape.getAttribute('class') !== 'selectednode') return;
    const color = node.getAttribute('color');
    // seulement s'il le faut : chaque écriture du style relance l'observateur
    if (shape.style.stroke !== color) shape.style.stroke = color;
    if (shape.style.strokeWidth !== NORMAL) shape.style.strokeWidth = NORMAL;
}

export function createSelection() {
    new MutationObserver(changes => changes.forEach(change => keep(change.target)))
        .observe(svg, { subtree: true, attributes: true, attributeFilter: ['class', 'style'] });
}
