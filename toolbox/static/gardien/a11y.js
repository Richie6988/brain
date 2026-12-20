// Clavier et lecteur d'écran :
// - chaque bouton du dock a un nom accessible (aria-label), le même que son libellé au survol ;
// - Tab rend le focus aux contrôles quand on mène au clavier ; le saut de zoom de Nodz reste à Tab pour qui a la
//   souris en main (bougée dans les dernières secondes), et passe aussi sur la touche 0 ;
// - Alt + flèche : d'un node sélectionné au node relié dans cette direction, qui est sélectionné et montré ; son texte
//   est lu par la zone « polite ».

import { t } from './i18n.js';
import { neighbours } from './tour.js';

const NAMES = {
    templateButton: 'dock.templates', soundButton: 'dock.sound', darkButton: 'dock.theme', fullscreenButton: 'dock.fullscreen',
    linksButton: 'dock.links', flagButton: 'dock.flag', originButton: 'dock.origin', layerButton: 'dock.dimensions',
    exportButton: 'xx.title', shareButton: 'dock.share', notificationButton: 'rem.title', profileButton: 'dock.profile',
};
const HANDS = 4000;  // ms : la souris bougée depuis moins que ça, Tab est le saut de zoom
const DIRECTIONS = { ArrowRight: 0, ArrowDown: Math.PI / 2, ArrowLeft: Math.PI, ArrowUp: -Math.PI / 2 };

export function createA11y({ bridge }) {
    const dock = document.getElementById('button-container');
    const name = () => dock?.querySelectorAll('button, input').forEach(control => {
        if (control.getAttribute('aria-label')) return;
        const key = NAMES[control.id];
        const text = key ? t(key) : control.title || control.dataset.label;
        if (text) control.setAttribute('aria-label', text);
    });
    name();
    if (dock) new MutationObserver(name).observe(dock, { childList: true, subtree: true });

    // Tab : à la souris, le saut de zoom de Nodz (keyEvents.js) ; au clavier, le focus suit son cours.
    let moved = -Infinity;
    svg.addEventListener('mousemove', () => { moved = performance.now(); }, { passive: true });
    // Un bouton cliqué garde le focus sans l'afficher (:focus-visible) : Tab y reste le saut de zoom.
    window.nodzZoomJump = () => performance.now() - moved < HANDS && !document.activeElement?.matches(':focus-visible');

    const voice = Object.assign(document.createElement('div'), { id: 'gardien-voice', className: 'gardien-sr' });
    voice.setAttribute('aria-live', 'polite');
    document.body.append(voice);

    // Un élément « role=button » qui n'est pas un bouton (crayons du profil…) s'active aussi au clavier.
    document.addEventListener('keydown', event => {
        const fake = event.target.closest?.('[role=button]:not(button)');
        if (!fake || (event.key !== 'Enter' && event.key !== ' ')) return;
        event.preventDefault();
        fake.click();
    });

    document.addEventListener('keydown', event => {
        if (!event.altKey || !(event.key in DIRECTIONS) || isTyping || selectedNodes.length !== 1) return;
        const from = selectedNodes[0];
        const centre = node => {
            const r = node.children[1].getBoundingClientRect();
            return [r.left + r.width / 2, r.top + r.height / 2];
        };
        const [x0, y0] = centre(from), want = DIRECTIONS[event.key];
        let best = null, score = Infinity;
        neighbours(from).forEach(({ id, layer }) => {
            const node = document.getElementById(id);
            if (!node || Number(layer) !== Number(layerNumber)) return;
            const [x, y] = centre(node);
            const off = Math.abs(Math.atan2(Math.sin(Math.atan2(y - y0, x - x0) - want), Math.cos(Math.atan2(y - y0, x - x0) - want)));
            const value = off + Math.hypot(x - x0, y - y0) / 4000;  // la direction d'abord, la distance départage
            if (off < Math.PI / 2 && value < score) [best, score] = [node, value];
        });
        event.preventDefault();
        event.stopImmediatePropagation();  // pas de déplacement de la vue (flèches de Nodz)
        if (!best) {
            voice.textContent = t('a11y.none');
            return;
        }
        nodeUnselection(from);
        CurrentNode(best);
        nodeSelection(best);
        showParams(best);
        bridge.perform({ op: 'focus', ref: best.id, zoom: Math.max(Number(currentZoom), 0.8) }).catch(() => {});
        voice.textContent = best.querySelector('.node-text-input')?.textContent.trim() || t('tour.emptyNode');
    }, true);
}
