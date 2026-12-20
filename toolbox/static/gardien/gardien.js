// Les ajouts à Nodz (/universe) : barre d'outils du node, Disposition, branches, filtres, import et export, salons,
// rappels, recherche, visite, vue de côté, galerie de schémas, IDE des nodes de code, sons, thème, guide.

import { createA11y } from './a11y.js';
import { createAdmin } from './admin.js';
import { createBranches } from './branches.js';
import { createBridge } from './bridge.js';
import { createCorners } from './corners.js';
import { createCutter } from './cutter.js';
import { createDataset } from './dataset.js';
import { createDemos } from './demos.js';
import { createExchange } from './exchange.js';
import { createIde } from './ide.js';
import { createDimensions } from './dimensions.js';
import { createDisposition } from './disposition.js';
import { createDropIn } from './dropin.js';
import { createEmptyHint } from './emptyhint.js';
import { createHyperlinks } from './hyperlinks.js';
import { createFilters } from './filters.js';
import { createGrab } from './grab.js';
import { createGuestBanner } from './guestbanner.js';
import { createGuide } from './guide.js';
import { createDock } from './dock.js';
import { createHistory } from './history.js';
import { createLabels } from './labels.js';
import { createLinkJump } from './linkjump.js';
import { createLinkMask } from './linkmask.js';
import { createLinkDrop } from './linkdrop.js';
import { createLikes } from './likes.js';
import { createCaptions } from './captions.js';
import { createNodebar } from './nodebar.js';
import { createPhysics } from './physics.js';
import { createMetrics } from './metrics.js';
import { createMissions } from './missions.js';
import { createNewShape } from './newshape.js';
import { createOutline } from './outline.js';
import { createPalette } from './palette.js';
import './portal.js';  // window.portalRing : l'anneau vivant des portails, que Nodz pose en créant un node
import { createReminders } from './reminders.js';
import { createRoom } from './room.js';
import { createSchemas } from './schemas.js';
import { createSearch } from './search.js';
import { createSfx } from './sfx.js';
import { createSide } from './side.js';
import { createTextFit } from './textfit.js';
import { createTheme } from './theme.js';
import { createTour } from './tour.js';
import { createWriteMode } from './writemode.js';
import { langSwitch, syncAccount, t, translateDom } from './i18n.js';

const toast = document.getElementById('gardien-toast');

// Messages courts (légendes de visite, imports, erreurs) : une carte en bas de l'écran.
function say(text, kind = '') {
    const line = document.createElement('p');
    line.className = kind;
    line.textContent = text;
    toast.append(line);
    setTimeout(() => line.classList.add('fade'), kind === 'guide' ? 6000 : 4500);
    setTimeout(() => line.remove(), kind === 'guide' ? 7000 : 5500);
    return line;
}

document.addEventListener('nodz-load-failed', () => say(t('load.failed')));

// Chaque ajout est monté à part : une panne (navigateur mobile, bibliothèque absente) éteint ce module seul, pas le
// dock ni la barre du node. L'erreur reste visible dans la console.
function part(name, make) {
    try {
        return make();
    } catch (error) {
        console.error(`gardien : ${name} n'a pas démarré`, error);
        return null;
    }
}

// Un geste commencé sur l'univers (sélection rectangle, glissé) traverse les éléments flottants (barre du node,
// lecteur de visite) : le relâcher par-dessus ne le coupe pas.
svg.addEventListener('mousedown', () => document.body.classList.add('gardien-gesture'), true);
window.addEventListener('mouseup', () => requestAnimationFrame(() => document.body.classList.remove('gardien-gesture')), true);

// États de Nodz lus par le CSS sur le body, en classes : un body:has() (#smileys[style*="flex"]…) fait recalculer le
// style de toute la page à chaque style.display écrit par le dispatcher, soit des centaines de ms par image à 1000 nodes.
const mirror = () => {
    const shown = id => document.getElementById(id)?.style.display === 'flex';
    document.body.classList.toggle('nz-smileys', shown('smileys'));
    document.body.classList.toggle('nz-templates', shown('templates'));
    document.body.classList.toggle('nz-login', !!document.getElementById('loginPopup'));
};
const watched = new MutationObserver(mirror);
watched.observe(document.body, { childList: true });
['smileys', 'templates'].forEach(id => { const el = document.getElementById(id); if (el) watched.observe(el, { attributes: true, attributeFilter: ['style'] }); });
mirror();

// Échap ferme la fenêtre de Nodz ouverte au-dessus de l'univers (galerie de modèles, profil, export, smileys,
// calendrier), comme les panneaux ajoutés ; avant, la galerie restait ouverte et couvrait le dock.
document.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return;
    const open = [...document.querySelectorAll('.overlay')].filter(o => o.style.display && o.style.display !== 'none').pop();
    if (!open) return;
    open.style.display = 'none';
    overlay = false;
});

// Filtres et barre du dock n'apparaissent qu'une fois connecté (LOGIN ou GUEST de Nodz).
const signedIn = setInterval(() => {
    if (typeof isLoggedIn === 'undefined' || !isLoggedIn) return;
    document.body.classList.add('gardien-ready');
    clearInterval(signedIn);
    syncAccount();  // la langue du compte (invité compris)
    reminders?.refresh();
    dimensions?.refresh();
    // Univers vide : l'accueil propose les univers de démonstration ; sinon le guide. Pas dans un salon : on y entre
    // pour la carte de l'hôte, room.js dit chez qui l'on est.
    if (!new URLSearchParams(location.search).has('room')) demos?.welcome(guide?.welcome);
    room?.start();  // salon du lien (?room=) ou le sien resté ouvert
    missions?.start();
    if (!document.getElementById('log')?.dataset.visitor) metrics?.start();  // un visiteur n'écrit rien sur le serveur (VisitorGate)
}, 400);

const metrics = part('metrics', () => createMetrics());  // compteurs anonymes et erreurs JavaScript (onglet Usage de l'administrateur)
const branches = part('branches', () => createBranches({ say }));  // replier, ranger en arbre (menu Branche de la barre d'outils du node)
const filters = part('filters', () => createFilters());  // filtres de toutes les dimensions, au-dessus du dock
const dimensions = part('dimensions', () => createDimensions());  // recherche, épinglées et nombre de nodes dans la liste des dimensions
part('nodebar', () => createNodebar({ onBranch: (node, anchor) => branches?.open(node, anchor), onLayout: anchor => disposition?.open(anchor) }));  // barre d'outils du node, à la place des barres SVG de Nodz
part('writemode', () => createWriteMode());  // un clic : écrire ; glisser : déplacer ; Échap : sélectionné
part('grab', () => createGrab());  // zone de saisie du node allumée au survol
part('textfit', () => createTextFit());  // le texte d'un node n'est jamais rogné : le node grandit juste assez
part('corners', () => createCorners());  // le nombre des indicateurs de coin sursaute quand il change
part('labels', () => createLabels());  // libellés d'icônes au style HYPERSPACE, à la place des infobulles
translateDom();  // textes des gabarits (profil, liste des dimensions, export) dans la langue choisie
document.getElementById('pf-lang')?.append(langSwitch());  // bascule FR | EN du profil
part('theme', () => createTheme());  // bouton jour / nuit : Nuit ou Ardoise (gris-bleu sombre), plus d'univers blanc
const sfx = part('sfx', () => createSfx());  // effets sonores des gestes : création, lien, suppression, portail…
const guide = part('guide', () => createGuide());  // présentation et tous les contrôles : bouton « ? » du menu, touche « ? »
part('linkdrop', () => createLinkDrop());  // un node tenu contre un autre une demi-seconde s'y relie au relâcher
part('linkjump', () => createLinkJump());  // près d'un lien, une grosse flèche (style de la visite) y voyage d'un clic
part('linkmask', () => createLinkMask());  // la part d'un lien qui passe sous un node est cachée, le node reste transparent
part('admin', () => createAdmin({ say }));  // console du bouton administrateur Utilisateurs
const bridge = part('bridge', () => createBridge());
const reminders = part('reminders', () => createReminders({ bridge, say, sfx }));  // rappels : compte à rebours, notifications, panneau de la cloche
const tour = part('tour', () => createTour({ bridge, say }));
part('a11y', () => createA11y({ bridge }));  // noms accessibles du dock, Tab rendu au focus, Alt + flèches de node en node
// Visite : bouton du dock, à partir du node sélectionné (le dernier d'une multisélection).
document.addEventListener('gardien-visit', event => tour?.start(event.detail.node));  // bouton Visite de la barre du node
const room = part('room', () => createRoom({ bridge, say }));  // salons multijoueur : bouton Inviter, curseurs, gestes en direct
part('likes', () => createLikes());  // clic droit sur un node : un like, son éclat de cœurs et sa pastille
part('captions', () => createCaptions());  // le nom du fichier sous l'aperçu des nodes document
const dataset = part('dataset', () => createDataset({ bridge, say, onDone: refs => {
    metrics?.count('import');
    bridge.perform({ op: 'frame', refs });
} }));  // import de cartes et de tableaux
part('exchange', () => createExchange({ dataset, filters, say, onExport: () => metrics?.count('export') }));
part('dropin', () => createDropIn({ bridge, dataset, say }));  // déposer ou coller fichiers, images, adresses sur la toile  // bouton Export du dock : tout l'import et l'export
part('search', () => createSearch({ bridge, say }));  // recherche du dock : toutes les dimensions, compteur x / y, résultat allumé
part('schemas', () => createSchemas({ bridge }));  // galerie de modèles : schémas faits de nodes et de liens
const demos = part('demos', () => createDemos({ bridge, guide, say, onImport: () => dataset?.pick() }));  // univers de démonstration : galerie et accueil
part('emptyhint', () => createEmptyHint());  // toile vide : le premier geste au centre
part('guestbanner', () => createGuestBanner({ say }));  // invité : garder son univers en compte, sur place
part('hyperlinks', () => createHyperlinks({ say }));  // liens web et chemins locaux dans le texte des nodes
const ide = part('ide', () => createIde({ say, bridge }));  // IDE des nodes de code, exécution dans le navigateur
part('side', () => createSide({ bridge, say, filters }));  // vue de côté : X = numéro de dimension, Y = Y
// Ctrl+Z / Ctrl+Y sur tout geste, du clavier ou de la souris. Une suppression (pas un envoi dans une autre dimension)
// le dit, avec la touche pour revenir en arrière.
const timeline = part('history', () => createHistory({ onGesture: (kind, n, moving) => {
    sfx?.play(kind);
    // Un geste d'ici (touche, clic) : pas une suppression reçue d'un salon (message du socket).
    const here = window.event instanceof KeyboardEvent || window.event instanceof MouseEvent;
    if (kind === 'delete' && !moving && here) say(t(n > 1 ? 'g.deletedMany' : 'g.deleted', { n }));
    if (here && (kind === 'create' || kind === 'link')) {
        missions?.done(kind === 'create' ? 'node' : 'link');
        metrics?.count(kind === 'create' ? 'node' : 'link');
    }
} }));
// Ouvrir une dimension (portail, Entrée sur un node) : l'arpège du passage.
const nodzNewLayer = window.createNewLayer;
window.createNewLayer = (...args) => {
    sfx?.play('portal');
    return nodzNewLayer(...args);
};
const physics = part('physics', () => createPhysics({ timeline }));
// Disposition : la sélection rangée pour de bon en arbre, nuage, ligne, colonne, grille, ou écartée par Répulsion
const disposition = part('disposition', () => createDisposition({ bridge, say, onRepel: nodes => {
    sfx?.play('arrange');
    physics?.arrange(nodes)?.then(() => bridge.perform({ op: 'frame', refs: nodes.map(node => node.id) }));  // gros ensemble : cadré une fois posé
} }));
part('cutter', () => createCutter({ timeline }));  // X maintenu ou Ciseaux : un trait tranche les liens qu'il traverse
const missions = part('missions', () => createMissions({ say, onDone: (step, all) => {
    metrics?.count(`mission.${step}`);
    if (all) metrics?.count('mission.all');
} }));  // cinq premiers gestes, pastille en bas à gauche
part('newshape', () => createNewShape({ bridge }));  // forme des prochains nodes, à côté du style des liens
part('dock', () => createDock());  // après tous les boutons ajoutés au dock : ses groupes et son menu « Plus »
const outline = part('outline', () => createOutline({ bridge }));  // Alt+P : plan de la dimension, en arborescence accessible
part('palette', () => createPalette({ bridge, disposition, extra: () => (outline ? [[t('ol.name'), outline.toggle, 'Alt+P']] : []) }));  // Ctrl+K : commandes, dimensions et nodes au clavier

// Maj, Espace, Suppr, Tab, Ctrl+Z… sont des raccourcis de Nodz tant qu'on n'écrit pas. Écrire, c'est avoir le focus
// dans un champ, où qu'il soit (recherche, panneaux, IDE), pas seulement dans le texte d'un node.
const EDITABLE = 'textarea, select, [contenteditable=""], [contenteditable="true"], .cm-editor, '
    + 'input:not([type=checkbox], [type=radio], [type=range], [type=button], [type=submit], [type=color], [type=file])';
const editable = element => !!element?.closest?.(EDITABLE);
document.addEventListener('focusin', event => { if (editable(event.target)) isTyping = true; });
document.addEventListener('focusout', event => { if (editable(event.target) && !editable(event.relatedTarget)) isTyping = false; });
// Un clic dans le texte déjà en cours d'écriture remet isTyping à faux (Nodz) sans changer le focus : Maj ouvrait
// alors la liste des dimensions. Un clic dans le texte d'un node, c'est écrire (après les écouteurs de Nodz).
document.addEventListener('mouseup', event => {
    if (event.target.closest?.('.node-group [contenteditable="true"]')) setTimeout(() => { if (editable(document.activeElement)) isTyping = true; });
}, true);

// Un clic (sans glisser) sur un node : vu de haut, on y descend en travelling ; de près, un node de code ouvre son
// IDE. Vu de haut, un clic sur sa poignée de taille descend aussi. Les autres outils gardent leur clic (couleur, type…).
const ALTITUDE = 0.45;  // zoom sous lequel on est « en altitude »
let press = null;
svg.addEventListener('pointerdown', event => {
    const node = event.target.closest?.('.node-group');
    const tool = node && Object.values(node.tools || {}).some(t => t?.contains?.(event.target));
    press = event.button === 0 && node && !tool && !event.ctrlKey && !event.shiftKey
        ? { node, x: event.clientX, y: event.clientY, at: performance.now(), high: Number(currentZoom) < ALTITUDE } : null;
}, true);
svg.addEventListener('pointerup', event => {
    const target = press;
    press = null;
    if (!target || Math.hypot(event.clientX - target.x, event.clientY - target.y) > 5 || performance.now() - target.at > 400) return;
    clickNode(target.node, target.high, [event.clientX, event.clientY]);
}, true);
document.addEventListener('gardien-node-click', ({ detail }) => { if (Number(currentZoom) < ALTITUDE) clickNode(detail.node, true); });
function clickNode(node, high, at) {
    if (high) bridge.perform({ op: 'focus', ref: node.id, zoom: 1 }).catch(() => {});
    else if (node.getAttribute('type') === 'code') ide?.open(node, at).catch(error => say(t('g.ide', { error: error.message }), 'error'));
}
