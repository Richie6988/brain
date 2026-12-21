// Portail d'un node : une porte des étoiles autour de lui. Un anneau sombre bordé de lilas, une couronne intérieure
// graduée qui tourne lentement, huit chevrons et un horizon bleu qui scintille entre l'anneau et le node. La porte,
// une pastille posée sur l'anneau en haut à gauche (la place du neuvième chevron ; le coin haut droit est aux likes et
// aux branches repliées), prend seule le clic de Nodz
// (voyage) ; à son survol, les chevrons s'allument l'un après l'autre, comme une composition. L'anneau ne prend pas
// la souris : la couronne du node reste à la sélection. Nodz appelle window.portalRing() au premier affichage du
// portail (showPortal) ; son contenu remplace l'ancienne porte.

let count = 0;

const CHEVRONS = 8;   // tous les 40°, à partir de la porte (-45°) : la porte est le neuvième
const DOOR = -45;     // degrés depuis le haut, dans le sens des aiguilles
const TICKS = 45;     // graduations de la couronne tournante
const SPIN = 60;      // s par tour de la couronne
const SHIMMER = 3.2;  // s par battement de l'horizon

// Les animations continues (rotation, scintillement) passent par SMIL et non par CSS : une animation CSS de transform
// donnait à l'anneau sa propre couche composée, les textes qui le recouvrent en prenaient une aussi, et Chromium
// agrandissait ces couches au zoom sans les redessiner (texte flou jusqu'au prochain repeint). Elles ne s'attachent
// qu'aux portails affichés : chaque node porte une porte, presque toujours cachée, et des centaines d'animations
// tournaient pour rien (une image de glissé passait de 17 à 50 ms à 300 nodes).
const MOTIONS = {
    spin: { tag: 'animateTransform', attributeName: 'transform', type: 'rotate', from: '0', to: '360', dur: `${SPIN}s` },
    shimmer: { tag: 'animate', attributeName: 'opacity', values: '0.55;1;0.55', dur: `${SHIMMER}s`, calcMode: 'spline',
        keyTimes: '0;0.5;1', keySplines: '0.45 0 0.55 1;0.45 0 0.55 1' },
};

// Une fois par seconde : les portes affichées (node à portail, à l'écran) s'animent, les autres se figent.
function wake() {
    document.querySelectorAll('.node-group .pr [data-motion]').forEach(part => {
        const node = part.closest('.node-group');
        const shown = node.style.display !== 'none' && node.children[3]?.style.display === 'block';
        if (shown && !part.querySelector('animate, animateTransform')) {
            const { tag, ...attributes } = MOTIONS[part.dataset.motion];
            const motion = document.createElementNS('http://www.w3.org/2000/svg', tag);
            Object.entries({ ...attributes, repeatCount: 'indefinite' }).forEach(([k, v]) => motion.setAttribute(k, v));
            part.append(motion);
            motion.beginElement?.();
        } else if (!shown) {
            part.querySelector('animate, animateTransform')?.remove();
        }
    });
}
setInterval(wake, 1000);

const TICK_MARKS = Array.from({ length: TICKS }, (_, i) => {
    const a = (i / TICKS) * 2 * Math.PI, long = i % 5 === 0, r0 = long ? 56.8 : 57.6, r1 = 59.4;
    const at = r => `${(r * Math.sin(a)).toFixed(2)} ${(-r * Math.cos(a)).toFixed(2)}`;
    return `M${at(r0)}L${at(r1)}`;
}).join('');

// Un chevron : un V posé sur l'anneau, pointe vers le centre, tourné de `angle` degrés depuis le haut.
const chevron = (angle, i) => `<path class="pr-chev" style="--i:${i}" transform="rotate(${angle})" d="M-5 -67.5L0 -59.5L5 -67.5H2.6L0 -63.4L-2.6 -67.5Z"/>`;

window.portalRing = () => {
    const id = `portal-horizon-${++count}`;
    return `<svg class="pr" viewBox="-66 -66 132 132" aria-hidden="true">
<defs><radialGradient id="${id}" gradientUnits="userSpaceOnUse" cx="0" cy="0" r="56">
<stop offset="0.86" stop-color="#1E90FF" stop-opacity="0"/><stop offset="0.94" stop-color="#1E90FF" stop-opacity="0.55"/>
<stop offset="1" stop-color="#8cc4ff" stop-opacity="0.9"/></radialGradient></defs>
<circle class="pr-horizon" r="56" fill="url(#${id})" data-motion="shimmer"/>
<circle class="pr-band" r="60.5"/><circle class="pr-edge" r="64.6"/><circle class="pr-edge" r="56.3"/>
<g class="pr-dial"><path d="${TICK_MARKS}" data-motion="spin"/></g>
<g class="pr-chevrons">${Array.from({ length: CHEVRONS }, (_, i) => chevron(DOOR + 40 * (i + 1), i)).join('')}</g>
<g class="pr-door" transform="translate(-45 -45)"><circle r="10.5"/><path d="M-0.5 -5.5h5.5v11h-5.5M-6 0h6.5M-2.5 -3.5l3.5 3.5-3.5 3.5"/></g></svg>`;
};

const stop = event => { if (event.target.closest?.('.pr-door')) event.stopPropagation(); };
document.addEventListener('pointerdown', stop, true);
document.addEventListener('mousedown', stop, true);
