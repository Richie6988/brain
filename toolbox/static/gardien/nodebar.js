// Barre d'outils du node : une seule barre HTML au-dessus du node actif, à la place des
// barres SVG que Nodz dessine dans chaque node (masquées par gardien.css). Chaque bouton déclenche le gestionnaire
// d'origine de Nodz sur son bouton SVG : mêmes effets, même sauvegarde, même annulation. L'événement ne remonte
// pas jusqu'au node (bubbles: false) : un mousedown n'y lance ni sélection ni glissé.
//
// Node actif : celui dont on écrit le texte (mise en forme), sinon le dernier sélectionné (réglages, et outils de
// dessin ou de fichier selon son type), sinon le dessin en cours.
//
// Poignée de taille : une pastille HTML de taille constante au coin bas droit du node sélectionné ou survolé (elle
// reste tant que le pointeur est près du node). La tirer donne au node le rayon de la distance entre pointeur et
// centre ; même redimensionnement (nodeSizing) et même sauvegarde que Nodz. Elle remplace la double flèche SVG.
// Un node texte carré devient un rectangle : la poignée est à son vrai coin et règle largeur et hauteur à part
// (attribut ratio, gardé par nodeSizing et sauvegardé).

import { setStyle, show } from './frames.js';
import { dragging as gesture } from './gesture.js';
import { ICON_LAYOUT } from './disposition.js';
import { documents, VIDEO } from './documents.js';
import { MODEL } from './model3d.js';
import { t } from './i18n.js';

const TYPE = 'type', TEXT = 'text', FILE = 'file', CANVAS = 'canvas';  // barres d'outils du node (node.tools, elementsCreation.js)

// Branche (ranger en arbre, replier) et Sélection (amont, aval, tout ce qui est relié) : leurs nodes pleins en vert.
const ICON_BRANCH = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M5 8C8 8 8 3 11 3M5 8h6M5 8c3 0 3 5 6 5"/><circle class="dot" cx="3.2" cy="8" r="1.9"/>'
    + '<circle class="dot" cx="12.6" cy="3" r="1.4"/><circle class="dot" cx="12.6" cy="8" r="1.4"/><circle class="dot" cx="12.6" cy="13" r="1.4"/></svg>';
const ICON_PICK = '<svg viewBox="0 0 16 16" aria-hidden="true"><ellipse cx="8" cy="8" rx="6.6" ry="5.6" stroke-dasharray="1.8 1.9"/><path d="M5.6 9.6L8 5.6l2.4 4"/>'
    + '<circle class="dot" cx="5.6" cy="9.6" r="1.25"/><circle class="dot" cx="8" cy="5.6" r="1.25"/><circle class="dot" cx="10.4" cy="9.6" r="1.25"/></svg>';

// Les nodes reliés à `node` en remontant (parents : Node1 → Node2 = node), en descendant, ou les deux (tout ce qui lui
// est relié), de proche en proche, par les seuls liens visibles : un node masqué par les filtres coupe la chaîne (sinon
// les nodes au-delà semblaient pris sans lien).
function kin(node, way) {
    const found = new Set([node.id]), queue = [node.id];
    const links = [...document.querySelectorAll('.link:not(.gardien-filtered)')].map(l => [l.getAttribute('Node1'), l.getAttribute('Node2')]);
    while (queue.length) {
        const id = queue.shift();
        links.forEach(([parent, child]) => {
            const next = (way !== 'up' && parent === id) ? child : (way !== 'down' && child === id) ? parent : null;
            if (next && !found.has(next) && document.getElementById(next)) {
                found.add(next);
                queue.push(next);
            }
        });
    }
    found.delete(node.id);
    return [...found].map(id => document.getElementById(id));
}

const ARROWS = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 4h6v6M10 20H4v-6M20 4l-7 7M4 20l7-7"/></svg>';
const PAGE_BACK = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M10 3L5 8l5 5"/></svg>';
const PAGE_NEXT = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M6 3l5 5-5 5"/></svg>';
const WEBLINK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/></svg>';
const SPLIT = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="9" width="6" height="6" rx="1"/><path d="M9 12h3M12 5v14M12 5h3M12 12h3M12 19h3"/>'
    + '<circle cx="18" cy="5" r="2"/><circle cx="18" cy="12" r="2"/><circle cx="18" cy="19" r="2"/></svg>';
const PLANNED = /\.(docx|pptx|pdf|md|markdown)$/i;  // documents dont le serveur sait lire le plan (graph/extract.py)
const VISIT = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M12 2.5v4M9.8 4.7L12 2.5l2.2 2.2M12 21.5v-4M9.8 19.3l2.2 2.2 2.2-2.2M2.5 12h4M4.7 9.8L2.5 12l2.2 2.2M21.5 12h-4M19.3 9.8l2.2 2.2-2.2 2.2"/></svg>';
const DOOR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M11 4h8v16h-8M3 12h11M10 8l4 4-4 4"/></svg>';
// Types de node : une icône par type pour le menu Type (à la place de la liste déroulante du navigateur).
const TYPE_ICONS = {
    text: '<path d="M5 6h14M12 6v13M9 19h6"/>',
    image: '<rect x="3.5" y="5" width="17" height="14" rx="2"/><circle cx="9" cy="10" r="1.6"/><path d="M4.5 17.5l5-5 4 4 3-3 3.5 3.5"/>',
    file: '<path d="M7 3h7l4 4v14H7zM14 3v4h4M10 12h5M10 16h5"/>',
    canvas: '<path d="M4 20l1-4L16 5l3 3L8 19l-4 1zM14 7l3 3"/>',
    code: '<path d="M9 8l-4 4 4 4M15 8l4 4-4 4"/>',
    model3d: '<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9zM4 7.5l8 4.5 8-4.5M12 12v9"/>',
    video: '<rect x="3" y="6" width="13" height="12" rx="2"/><path d="M16 10.5l5-3v9l-5-3z"/>',
};
// 3D et Vidéo : des nodes fichier (type « file » de Nodz) que leur fichier distingue ; le menu les propose à part.
const MEDIA = { model3d: MODEL, video: VIDEO };
const ACCEPT = { file: '', model3d: '.stl,.obj,.ply,.glb', video: 'video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov,.m4v,.ogv' };
const shownType = (node, type) => (type === 'file' && Object.keys(MEDIA).find(media => MEDIA[media].test(node.getAttribute('filename') || ''))) || type;
const SPIN_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 12a8 8 0 1 1-2.3-5.6M20 4v4h-4"/><path d="M12 8l3 2v4l-3 2-3-2v-4z"/></svg>';
const RENDER_ICONS = {
    solid: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z" fill="currentColor" fill-opacity=".35"/></svg>',
    mesh: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z" fill="currentColor" fill-opacity=".35"/><path d="M4 7.5L20 16.5M20 7.5L4 16.5M12 3v18"/></svg>',
    wire: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l8 4.5v9L12 21l-8-4.5v-9zM4 7.5L20 16.5M20 7.5L4 16.5M12 3v18"/></svg>',
};
const RECENTER = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>';
const PLAY = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5l11 7-11 7z"/></svg>';
const PAUSE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14M16 5v14"/></svg>';
const typeIcon = type => `<svg viewBox="0 0 24 24" aria-hidden="true">${TYPE_ICONS[type] || TYPE_ICONS.text}</svg>`;
const CHEVRON = '<svg class="gn-chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 10l5 5 5-5"/></svg>';
const TRASH = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6"/></svg>';

const drawTool = node => sketchTool(node.querySelector('canvas'));  // outil du dessin du node (canvas.js)

// Image : le choix de fichier de Nodz (le même que son double-clic sur l'image).
function pickImage(node) {
    loadimage = true;
    const select = node.tools.type.children[0].children[0];
    select.value = 'image';
    select.dispatchEvent(new Event('change'));
}

// Retirer ne détruit rien : le node revient à son image d'attente, Ctrl+Z la remet.
function removeImage(node) {
    node.setAttribute('imagecontent', '');
    node.children[0].children[1].src = `${NODZ_BASE}/static/img/newimg${typeof dark !== 'undefined' && !dark ? '-light' : ''}.svg`;
    save(node);
}

// Le fichier reste sur le serveur (Ctrl+Z le remet) : le node oublie son nom et son aperçu.
function removeFile(node) {
    documents.forget(node);
    node.setAttribute('filename', '');
    node.setAttribute('file', '');
    save(node);
}

const TOOLS = {
    params: [
        { kind: 'type', group: TYPE, index: 0, title: t('nb.type') },
        { icon: 'colorpicking', title: t('nb.color'), group: TYPE, index: 2, on: 'mousedown' },
        { icon: node => ({ square: 'square', none: 'hide' })[node.getAttribute('shape')] || 'circle', title: t('nb.shape'), group: TYPE, index: 5, on: 'click' },
        { icon: 'calendar', title: t('nb.reminder'), group: TYPE, index: 6, on: 'click' },
        { icon: node => (node.getAttribute('lock') === '1' ? 'lock' : 'unlock'), title: t('nb.lock'), group: TYPE, index: 7, on: 'click' },
        { icon: 'layer', title: t('nb.portal'), group: TYPE, index: 8, on: 'click' },
        // le node est un portail : y entrer (comme sa porte, portal.js)
        { kind: 'do', svg: DOOR, title: t('nb.enter'), when: node => node.children[3]?.style.display === 'block',
            run: node => node.querySelector('.portal-door')?.click() },
        // la visite part de ce node (tour.js, par gardien.js)
        { kind: 'do', svg: VISIT, title: t('g.visit'), when: () => selectedNodes.length === 1,
            run: node => document.dispatchEvent(new CustomEvent('gardien-visit', { detail: { node } })) },
        { kind: 'menu', menu: 'branch', svg: ICON_BRANCH, title: t('nb.branch'), when: node => kin(node, 'down').length },  // une branche : des enfants
        { kind: 'menu', menu: 'pick', svg: ICON_PICK, title: t('nb.pick'), when: node => kin(node, 'all').length },  // rien de relié : rien à sélectionner
        { kind: 'menu', menu: 'layout', svg: ICON_LAYOUT, title: t('nb.layout'), when: () => selectedNodes.length > 1 },  // ranger la sélection
    ],
    // En écriture, le type d'abord : un node neuf naît texte, on le change sans quitter le texte (Échap, sélection).
    kind: [{ kind: 'type', group: TYPE, index: 0, title: t('nb.type') }],
    text: [
        { icon: 'bold', title: t('nb.bold'), group: TEXT, index: 0, on: 'mousedown' },
        { icon: 'italic', title: t('nb.italic'), group: TEXT, index: 1, on: 'mousedown' },
        { icon: 'underline', title: t('nb.underline'), group: TEXT, index: 2, on: 'mousedown' },
        { kind: 'font', step: -1, label: 'A−', title: t('nb.smaller'), group: TEXT, index: 3 },
        { kind: 'font', step: 1, label: 'A+', title: t('nb.bigger'), group: TEXT, index: 3 },
        { kind: 'family', label: 'Aa', title: t('nb.font') },
        { icon: 'colorpicking', title: t('nb.textColor'), group: TEXT, index: 4, on: 'mousedown' },
        { icon: 'smiley', title: t('nb.emoji'), group: TEXT, index: 5, on: 'mousedown' },
        // lien web ou chemin local (hyperlinks.js), ajouté à la fin du texte
        { kind: 'do', svg: WEBLINK, title: t('nb.weblink'), run: node => document.dispatchEvent(new CustomEvent('gardien-weblink', { detail: { node } })) },
    ],
    canvas: [  // ligne, cercle et gomme restent actifs (appuyés) jusqu'au prochain appui (canvas.js)
        { icon: 'line', title: t('nb.line'), group: CANVAS, index: 4, on: 'mousedown', pressed: node => drawTool(node) === 'line' },
        { icon: 'circle', title: t('nb.circle'), group: CANVAS, index: 5, on: 'mousedown', pressed: node => drawTool(node) === 'circle' },
        { icon: 'eraser', title: t('nb.eraser'), group: CANVAS, index: 0, on: 'mousedown', pressed: node => drawTool(node) === 'eraser' },
        { icon: 'undo', title: t('nb.undo'), group: CANVAS, index: 2, on: 'mousedown' },
        { icon: 'redo', title: t('nb.redo'), group: CANVAS, index: 1, on: 'mousedown' },
        { icon: 'eraseall', title: t('nb.clear'), group: CANVAS, index: 3, on: 'mousedown' },
        { icon: 'colorpicking', title: t('nb.strokeColor'), group: CANVAS, index: 7, on: 'click' },
        { kind: 'size', title: t('nb.size'), group: CANVAS, index: 6 },
    ],
    code: [  // nodes de code : l'IDE (ide.js) s'ouvre par un événement
        { kind: 'action', action: 'ide', label: '</> IDE', title: t('nb.ide') },
        { kind: 'action', action: 'run', label: '▶', title: t('nb.run') },
    ],
    image: [  // changer ou retirer l'image déjà chargée (Nodz ne le permettait que par double-clic)
        { kind: 'do', icon: 'newimg', title: t('nb.changeImage'), run: pickImage },
        { kind: 'do', svg: TRASH, title: t('nb.removeImage'), run: removeImage },
    ],
    file: [  // document : ses pages (ou sa lecture), sa vue en grand (documents.js), puis le fichier lui-même
        { kind: 'do', svg: node => (documents.video(node)?.paused === false ? PAUSE : PLAY), title: t('nb.play'), when: node => documents.video(node),
            run: node => documents.toggle(documents.video(node)) },
        // modèle 3D (model3d.js) : rotation automatique, rendu (plein, maillage, fil de fer), vue d'origine
        { kind: 'do', svg: SPIN_ICON, title: t('nb.spin'), when: node => documents.model(node), pressed: node => documents.model(node)?.spin,
            run: node => documents.model(node).spinToggle() },
        { kind: 'do', svg: node => RENDER_ICONS[documents.model(node)?.mode] || RENDER_ICONS.solid, title: node => t('nb.render', { mode: t(`m3.${documents.model(node)?.mode || 'solid'}`) }),
            when: node => documents.model(node), run: node => documents.model(node).cycle() },
        { kind: 'do', svg: RECENTER, title: t('nb.recenter'), when: node => documents.model(node), run: node => documents.model(node).reset() },
        { kind: 'do', svg: PAGE_BACK, title: t('doc.prev'), when: node => documents.pages(node) > 1, run: node => documents.turn(node, -1) },
        { kind: 'do', svg: PAGE_NEXT, title: t('doc.next'), when: node => documents.pages(node) > 1, run: node => documents.turn(node, 1) },
        { kind: 'do', svg: ARROWS, title: t('doc.open'), when: node => documents.has(node), run: node => documents.open(node) },
        { kind: 'do', svg: SPLIT, title: t('doc.split'), when: node => PLANNED.test(node.getAttribute('filename') || ''),
            run: node => document.dispatchEvent(new CustomEvent('gardien-split', { detail: { node } })) },
        { icon: 'upload', title: t('nb.upload'), group: FILE, index: 0, on: 'mousedown', pick: 'div' },
        { icon: 'download', title: t('nb.download'), group: FILE, index: 1, on: 'mousedown', pick: 'div' },
        { kind: 'do', svg: TRASH, title: t('nb.removeFile'), run: removeFile },
    ],
};

// Polices du bouton « Aa » : servies par Nodz (nodzapp/static/css/fonts.css), même rendu sur toute machine.
const FAMILIES = [
    ['Cascadia Code', "'Cascadia Code', monospace"],
    ['Inter', "Inter, system-ui, sans-serif"],
    ['Lora', "Lora, serif"],
    ['Caveat', "Caveat, cursive"],
    ['Courier Prime', "'Courier Prime', monospace"],
    ['Bebas Neue', "'Bebas Neue', sans-serif"],
];

const img = name => `${NODZ_BASE}/static/img/${name}${typeof dark !== 'undefined' && !dark ? '-light' : ''}.svg`;
const fire = (element, type) => element?.dispatchEvent(new MouseEvent(type, { bubbles: false, cancelable: true }));

// Demi-taille à l'écran (px) sous laquelle un node ne porte pas de poignée de taille : vu de loin, la poignée de 28 px
// couvrirait le node et le glisser l'attraperait à sa place. On zoome pour redimensionner.
export const KNOB_ROOM = 40;

export function shapeOf(node) {
    return node.getAttribute('shape') === 'square' ? node.children[2] : node.children[1];
}

function createSizer() {
    const knob = document.createElement('button');
    knob.type = 'button';
    knob.id = 'gardien-sizer';
    knob.setAttribute('aria-label', t('nb.knob'));  // pas d'infobulle : le geste parle de lui-même
    knob.hidden = true;
    knob.innerHTML = ARROWS;
    document.body.append(knob);
    let node = null, dragging = false, pointer = [0, 0], press = null;
    document.addEventListener('pointermove', event => { pointer = [event.clientX, event.clientY]; }, true);

    const center = target => {
        const r = shapeOf(target).getBoundingClientRect();
        return [r.left + r.width / 2, r.top + r.height / 2, r.width / 2, r.height / 2];
    };
    const near = target => {
        const [cx, cy, halfW, halfH] = center(target);
        return Math.hypot(pointer[0] - cx, pointer[1] - cy) < Math.max(halfW, halfH) + 48;
    };
    const rectangle = target => target.getAttribute('shape') === 'square' && target.getAttribute('type') === 'text';
    function candidate() {
        if (dragging) return node;
        if ((typeof isDragging !== 'undefined' && isDragging) || gesture()) return null;
        const selected = typeof selectedNodes !== 'undefined' && selectedNodes.length === 1 ? selectedNodes[0] : null;
        const hovered = typeof currentNode !== 'undefined' ? currentNode : null;
        const target = [selected, hovered, node].find(n => n?.isConnected && n.getAttribute('lock') !== '1' && (n === selected || near(n)));
        return document.activeElement?.isContentEditable && document.activeElement.closest('.node-group') === target ? null : target;
    }

    knob.addEventListener('pointerdown', event => {
        if (!node) return;
        event.preventDefault();
        event.stopPropagation();
        dragging = true;
        press = { x: event.clientX, y: event.clientY, at: performance.now() };
        knob.setPointerCapture(event.pointerId);
        document.body.classList.add('gardien-sizing');
    });
    knob.addEventListener('pointermove', event => {
        if (!dragging) return;
        const [cx, cy] = center(node);
        if (rectangle(node)) {  // largeur et hauteur à part : le rectangle mesure (w + 30) × (h + 30)
            const w = Math.max(60, (2 * Math.abs(event.clientX - cx)) / currentZoom - 30);
            const h = Math.max(20, (2 * Math.abs(event.clientY - cy)) / currentZoom - 30);
            node.setAttribute('ratio', (w / h).toFixed(4));
            nodeSizing(node, w, h);
            return;
        }
        const radius = Math.max(20, Math.hypot(event.clientX - cx, event.clientY - cy) / currentZoom);  // rayon en unités de Nodz
        nodeSizing(node, radius * Math.SQRT2, radius * Math.SQRT2);
    });
    // Un clic sans glisser sur la poignée est signalé à gardien.js (vu de haut, il descend en travelling jusqu'au node).
    const release = event => {
        if (!dragging) return;
        dragging = false;
        document.body.classList.remove('gardien-sizing');
        save(node);
        if (event.type === 'pointerup' && Math.hypot(event.clientX - press.x, event.clientY - press.y) <= 4 && performance.now() - press.at <= 400) {
            document.dispatchEvent(new CustomEvent('gardien-node-click', { detail: { node } }));
        }
    };
    knob.addEventListener('pointerup', release);
    knob.addEventListener('pointercancel', release);

    (function follow() {
        node = candidate();
        const [cx, cy, halfW, halfH] = node ? center(node) : [];
        if (!node || (typeof admin !== 'undefined' && admin) || (!dragging && Math.max(halfW, halfH) < KNOB_ROOM)) {
            show(knob, false);
        } else {
            const square = node.getAttribute('shape') === 'square';  // bas droit du carré ou du rectangle, sinon du cercle
            const [dx, dy] = square ? [halfW, halfH] : [halfW * Math.SQRT1_2, halfH * Math.SQRT1_2];
            show(knob, true);
            setStyle(knob, 'transform', `translate(${Math.round(cx + dx - 14)}px, ${Math.round(cy + dy - 14)}px)`);
            setStyle(knob, '--c', node.getAttribute('color') || '#b89af2');
        }
        requestAnimationFrame(follow);
    })();
}

export function createNodebar({ onBranch, onLayout }) {
    createSizer();
    const bar = document.createElement('div');
    bar.id = 'gardien-nodebar';
    bar.hidden = true;
    document.body.append(bar);
    bar.addEventListener('mousedown', event => {
        if (!event.target.closest('input')) event.preventDefault();  // le texte du node garde le focus
        event.stopPropagation();
    });
    // Menu « Sélection » : remplace la sélection par le node et sa lignée choisie.
    const pickMenu = Object.assign(document.createElement('div'), { id: 'gardien-pick', className: 'nz-panel', hidden: true });
    document.body.append(pickMenu);
    pickMenu.addEventListener('mousedown', event => event.preventDefault());
    // Menu Type ouvert : un appui ailleurs le ferme.
    document.addEventListener('mousedown', event => bar.querySelectorAll('.gn-type').forEach(wrap => {
        if (wrap.contains(event.target)) return;
        wrap.querySelector('.gn-menu').hidden = true;
        wrap.querySelector('.gn-type-btn').setAttribute('aria-expanded', 'false');
    }), true);
    document.addEventListener('mousedown', event => {
        if (!pickMenu.contains(event.target) && !bar.contains(event.target)) pickMenu.hidden = true;
    }, true);
    // Sélectionner le node et tous ses parents, ses enfants ou tout ce qui lui est relié, rien d'autre : une sélection
    // précédente est remplacée.
    const extend = (way, node) => {
        if (!node.isConnected) return;
        if (document.activeElement?.isContentEditable) document.activeElement.blur();
        const family = [node, ...kin(node, way)];
        [...selectedNodes].forEach(n => { if (!family.includes(n)) nodeUnselection(n); });
        family.forEach(n => { if (!selectedNodes.includes(n)) nodeSelection(n); });
    };
    const openPick = (node, anchor) => {
        pickMenu.replaceChildren(...[['up', `▲ ${t('pick.up')}`, t('pick.upTitle')],
            ['down', `▼ ${t('pick.down')}`, t('pick.downTitle')], ['all', t('pick.all'), t('pick.allTitle')]]
            .map(([way, label, title]) => {
                const count = kin(node, way).length;
                return Object.assign(document.createElement('button'), { type: 'button', textContent: `${label} (${count})`, title, disabled: !count,
                    onclick: () => { pickMenu.hidden = true; extend(way, node); } });
            }));
        pickMenu.style.left = `${Math.min(innerWidth - 190, anchor.left)}px`;
        pickMenu.style.top = `${anchor.bottom + 6}px`;
        pickMenu.hidden = false;
    };
    let drawn = null;  // dernier dessin touché : ses outils restent sous la main pendant qu'on dessine
    let key = '';
    const SIZES = [1, 2, 4, 6, 7];  // XS, S, M, L, XL : les tailles de la liste de Nodz
    const fontSize = new WeakMap();  // rang de la taille courante par node (M par défaut)

    document.addEventListener('mousedown', event => {
        if (bar.contains(event.target)) return;
        const node = event.target.closest?.('.node-group');
        drawn = node?.getAttribute('type') === 'canvas' ? node : null;
    }, true);

    const editing = () => (document.activeElement?.isContentEditable ? document.activeElement.closest('.node-group') : null);
    // Plusieurs nodes sélectionnés : la barre du node (forme, couleur, verrou…), même si le dernier cliqué a son texte en
    // édition ; la barre de texte ne vaut que pour un node seul.
    // Plusieurs nodes (Ctrl+A, lasso) : la barre se pose sur celui le plus près du centre de l'écran, choisi une fois
    // par sélection, pas sur le dernier de la liste, qui peut être hors champ.
    let central = { key: '', node: null };
    const nearCenter = () => {
        const key = `${selectedNodes.length}|${selectedNodes[0]?.id}|${selectedNodes[selectedNodes.length - 1]?.id}`;
        if (central.key === key && central.node?.isConnected) return central.node;
        let best = null, distance = Infinity;
        selectedNodes.forEach(node => {
            const r = node.children[1]?.getBoundingClientRect();
            if (!r) return;
            const d = Math.hypot(r.left + r.width / 2 - innerWidth / 2, r.top + r.height / 2 - innerHeight / 2);
            if (d < distance) [best, distance] = [node, d];
        });
        central = { key, node: best };
        return best;
    };
    const active = () => {
        const many = typeof selectedNodes !== 'undefined' && selectedNodes.length > 1;
        const node = many ? null : editing();
        if (node) return [node, ['kind', 'text']];
        const selected = many ? nearCenter() : typeof selectedNodes !== 'undefined' && selectedNodes.length ? selectedNodes[0] : null;
        const target = selected?.isConnected ? selected : drawn?.isConnected ? drawn : null;
        if (!target) return [null, []];
        const extra = { canvas: 'canvas', file: 'file', code: 'code', image: 'image' }[target.getAttribute('type')];
        return [target, ['params', ...(extra ? [extra] : [])]];
    };
    const source = (node, tool) => {
        const holder = node.tools?.[tool.group]?.children[tool.index];
        return tool.pick === 'div' ? holder?.querySelector('div') : holder?.querySelector(tool.kind === 'size' ? 'input' : tool.kind ? 'select' : 'img');
    };

    function button(node, tool) {
        const b = document.createElement('button');
        b.type = 'button';
        b.title = tool.title;
        if (tool.label) b.textContent = tool.label;
        else b.style.backgroundImage = `url("${img(typeof tool.icon === 'function' ? tool.icon(node) : tool.icon)}")`;
        if (tool.pressed) b.setAttribute('aria-pressed', String(tool.pressed(node)));
        b.addEventListener('click', () => {
            const element = source(node, tool);
            if (tool.kind === 'font') {  // la liste de tailles de Nodz : sélection gardée, puis nouvelle taille
                const rank = Math.min(SIZES.length - 1, Math.max(0, (fontSize.get(node) ?? 2) + tool.step));
                fontSize.set(node, rank);
                fire(element, 'mousedown');
                element.value = String(SIZES[rank]);
                element.dispatchEvent(new Event('change'));
                return;
            }
            fire(element, tool.on);
            if (tool.on === 'click' || tool.kind || tool.pressed) key = '';  // forme, verrou, outil de dessin : l'icône change
        });
        return b;
    }

    // Choix de police : menu HTML sous la barre ; le texte garde le focus (la barre retient le mousedown), la police
    // s'applique à la sélection comme le gras (execCommand, balise font face), Nodz l'enregistre en quittant le node.
    function family() {
        const wrap = Object.assign(document.createElement('span'), { className: 'gn-family' });
        const b = Object.assign(document.createElement('button'), { type: 'button', title: t('nb.font'), textContent: 'Aa' });
        const menu = Object.assign(document.createElement('div'), { className: 'gn-menu', hidden: true });
        FAMILIES.forEach(([name, stack]) => {
            const item = Object.assign(document.createElement('button'), { type: 'button', textContent: name, title: name });
            item.style.fontFamily = stack;
            item.addEventListener('click', () => {
                document.execCommand('fontName', false, stack);
                menu.hidden = true;
            });
            menu.append(item);
        });
        b.addEventListener('click', () => { menu.hidden = !menu.hidden; });
        wrap.append(b, menu);
        return wrap;
    }

    // Type du node : un bouton (icône, nom, chevron) et son menu, mêmes types que la liste de Nodz, qu'il pilote.
    function typeMenu(node, element, tool) {
        const wrap = Object.assign(document.createElement('span'), { className: 'gn-type' });
        const current = shownType(node, element.value);
        const b = Object.assign(document.createElement('button'), { type: 'button', className: 'gn-type-btn', title: tool.title, disabled: element.disabled });
        b.innerHTML = `${typeIcon(current)}<span></span>${CHEVRON}`;
        b.querySelector('span').textContent = t(`type.${current}`);
        b.setAttribute('aria-haspopup', 'menu');
        b.setAttribute('aria-expanded', 'false');
        const menu = Object.assign(document.createElement('div'), { className: 'gn-menu', hidden: true });
        menu.setAttribute('role', 'menu');
        const types = [...element.options].flatMap(option => (option.value === 'file' ? ['file', ...Object.keys(MEDIA)] : [option.value]));
        const items = types.map(type => {
            const item = Object.assign(document.createElement('button'), { type: 'button', tabIndex: -1 });
            item.innerHTML = `${typeIcon(type)}<span></span>`;
            item.querySelector('span').textContent = t(`type.${type}`);  // Texte, Image, Document, 3D, Vidéo, Dessin, Code
            item.setAttribute('role', 'menuitemradio');
            item.setAttribute('aria-checked', String(type === current));
            item.addEventListener('click', () => {
                close();
                if (type === current) return;
                const file = type in ACCEPT, value = file ? 'file' : type;
                const switched = element.value !== value, empty = !node.getAttribute('filename');
                // le choix de fichier filtré (.stl, vidéos) : le filtre ne vaut que pour ce choix
                const input = node.tools[FILE].children[0].querySelector('input');
                input.accept = ACCEPT[type] ?? '';
                if (switched) {
                    element.value = value;
                    element.dispatchEvent(new Event('change'));  // Nodz ouvre lui-même le choix d'un node sans fichier
                }
                if (file && !(switched && empty) && (type !== 'file' || !switched)) input.click();
                input.accept = '';
                // Nodz vide la sélection en changeant de type : le node reste choisi, ses outils (IDE…) apparaissent
                if (!selectedNodes.includes(node)) nodeSelection(node);
                key = '';
            });
            return item;
        });
        menu.append(...items);
        const open = keyboard => {  // ouvert au clavier : le focus entre dans le menu ; à la souris, le texte du node le garde
            menu.hidden = false;
            b.setAttribute('aria-expanded', 'true');
            if (keyboard) (items.find(item => item.getAttribute('aria-checked') === 'true') || items[0])?.focus({ preventScroll: true });
        };
        const close = () => {
            menu.hidden = true;
            b.setAttribute('aria-expanded', 'false');
        };
        b.addEventListener('click', event => (menu.hidden ? open(event.detail === 0) : close()));
        b.addEventListener('keydown', event => {
            if (event.key === 'Enter' || event.key === ' ') event.stopPropagation();  // le clic du bouton, pas la touche de Nodz
            if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
            event.preventDefault();
            open(true);
        });
        menu.addEventListener('keydown', event => {
            const at = items.indexOf(document.activeElement);
            if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
                event.preventDefault();
                items[(at + (event.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length].focus({ preventScroll: true });
            } else if (event.key === 'Escape') {
                close();
                b.focus({ preventScroll: true });
            } else if (event.key !== 'Enter' && event.key !== ' ') return;  // Entrée, Espace : le clic de l'élément
            event.stopPropagation();  // pas de raccourci de Nodz depuis le menu
        });
        menu.addEventListener('focusout', event => { if (!wrap.contains(event.relatedTarget)) close(); });
        wrap.append(b, menu);
        return wrap;
    }

    function control(node, tool) {
        if (tool.kind === 'family') return family();
        if (tool.kind === 'do') {
            const b = Object.assign(document.createElement('button'), { type: 'button', title: typeof tool.title === 'function' ? tool.title(node) : tool.title });
            if (tool.svg) b.innerHTML = typeof tool.svg === 'function' ? tool.svg(node) : tool.svg;
            else b.style.backgroundImage = `url("${img(tool.icon)}")`;
            if (tool.pressed) b.setAttribute('aria-pressed', String(!!tool.pressed(node)));
            b.addEventListener('click', () => { tool.run(node); key = ''; });
            return b;
        }
        if (tool.kind === 'menu') {  // Branche, Sélection et Disposition : un appui ouvre le menu, un second le referme
            const b = Object.assign(document.createElement('button'), { type: 'button', title: tool.title, innerHTML: tool.svg });
            b.addEventListener('click', () => {
                const menus = { branch: document.getElementById('gardien-branch'), pick: pickMenu, layout: document.getElementById('gardien-layout') };
                const open = menus[tool.menu]?.hidden === false;
                Object.values(menus).forEach(menu => { if (menu) menu.hidden = true; });
                if (open) return;
                const anchor = b.getBoundingClientRect();
                if (tool.menu === 'branch') onBranch(node, anchor);
                else if (tool.menu === 'layout') onLayout(anchor);
                else openPick(node, anchor);
            });
            return b;
        }
        if (tool.kind === 'action') {
            const b = Object.assign(document.createElement('button'), { type: 'button', title: tool.title, textContent: tool.label, className: 'gn-action' });
            b.addEventListener('click', () => document.dispatchEvent(new CustomEvent('gardien-code', { detail: { node, action: tool.action } })));
            return b;
        }
        const element = source(node, tool);
        if (tool.kind === 'type') return typeMenu(node, element, tool);
        if (tool.kind === 'size') {
            const range = Object.assign(document.createElement('input'), { type: 'range', min: element.min, max: element.max, value: element.value, title: tool.title });
            range.addEventListener('input', () => {
                element.value = range.value;
                element.dispatchEvent(new Event('input'));
            });
            return range;
        }
        return button(node, tool);
    }

    function render(node, modes) {
        const next = `${node.id}|${modes}|${node.getAttribute('shape')}|${node.getAttribute('lock')}|${node.getAttribute('type')}|${node.getAttribute('type') === 'canvas' && drawTool(node)}|${node.getAttribute('filename')}|${node.getAttribute('links')}|${typeof dark !== 'undefined' && dark}|${selectedNodes.length > 1}|${documents.page(node)}/${documents.pages(node)}|${documents.video(node)?.paused}|${documents.model(node)?.mode}${documents.model(node)?.spin}`;
        if (next === key) return;
        key = next;
        bar.replaceChildren(...modes.flatMap((mode, i) => [
            ...(i ? [Object.assign(document.createElement('span'), { className: 'sep' })] : []),
            ...TOOLS[mode].filter(tool => (['family', 'action', 'do', 'menu'].includes(tool.kind) || source(node, tool)) && (!tool.when || tool.when(node)))
                .map(tool => control(node, tool)),
        ]));
    }

    // La barre se pose 12 px au-dessus du node, sinon dessous : jamais hors de l'écran, ni sur le cube ou le dock.
    function free(x, y, w, h) {
        if (y < 8 || y + h > innerHeight - 8) return false;
        return !['gardien-cube', 'button-container'].some(id => {
            const o = document.getElementById(id)?.getBoundingClientRect();
            return o && o.width && x < o.right && x + w > o.left && y < o.bottom && y + h > o.top;
        });
    }

    (function follow() {
        const [node, modes] = (typeof admin !== 'undefined' && admin) || gesture() ? [null, []] : active();
        if (!node) {
            show(bar, false);
            key = '';
        } else {
            render(node, modes);
            show(bar, true);
            const shape = node.getAttribute('shape') === 'square' ? node.children[2] : node.children[1];
            const r = (shape || node).getBoundingClientRect();
            const [w, h] = [bar.offsetWidth, bar.offsetHeight];
            const x = Math.min(Math.max(8, r.left + r.width / 2 - w / 2), innerWidth - w - 8);
            const above = r.top - h - 12;
            const y = [above, r.bottom + 12].find(y => free(x, y, w, h)) ?? Math.min(Math.max(8, above), innerHeight - h - 8);
            setStyle(bar, 'transform', `translate(${Math.round(x)}px, ${Math.round(y)}px)`);
        }
        wheel();
        requestAnimationFrame(follow);
    })();

    // Roue des couleurs ouverte : Nodz la cale sur le node à l'ouverture seulement. Le node grandit ensuite (texte,
    // taille, glissé) et elle restait plus petite, décalée vers le haut à gauche : elle suit ici son cercle.
    function wheel() {
        const ring = typeof colorWheelfo !== 'undefined' && colorWheelfo.getAttribute('visibility') === 'visible'
            && typeof currentNode !== 'undefined' && currentNode?.isConnected ? currentNode.children[1] : null;
        if (!ring) return;
        const r = ring.getBoundingClientRect();
        const size = Math.round(r.width);
        if (size !== Number(colorWheelfo.getAttribute('width'))) {
            colorWheelfo.setAttribute('width', size);
            colorWheelfo.setAttribute('height', size);
            picker.setSize(size);
        }
        const at = `translate(${Math.round(r.left)}, ${Math.round(r.top)})`;
        if (colorWheelfo.getAttribute('transform') !== at) colorWheelfo.setAttribute('transform', at);
    }
}
