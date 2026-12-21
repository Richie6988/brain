// Guide de Nodz : un parcours de découverte en quatre étapes, tous les raccourcis (souris et clavier, avec recherche) et
// les fonctions en fiches, dans une fenêtre à onglets. Bouton « ? » du menu ou touche « ? » ; ouvert de lui-même
// à chaque entrée en invité et à la première connexion (pas sous automatisation : les bancs de navigation pilotent un
// navigateur vierge).

import { lang, langSwitch, t } from './i18n.js';
import { h } from './frames.js';

const KEY = 'gardien-guide-seen';

// Illustrations des étapes : des SVG fixes (aucune donnée de l'utilisateur), stylés par gardien.css.
const SCENE = {
    idea: '<circle cx="60" cy="44" r="20" class="n on"/><path d="M52 44h16M60 36v16" class="t"/>'
        + '<path d="M96 70l8 8m-8-8v10m0-10h10" class="p"/>',
    link: '<circle cx="34" cy="44" r="15" class="n on"/><circle cx="96" cy="30" r="12" class="n"/><circle cx="92" cy="66" r="10" class="n"/>'
        + '<path d="M48 40l36-8M47 50l35 12" class="l"/>',
    portal: '<rect x="20" y="22" width="44" height="44" rx="6" class="n"/><rect x="40" y="12" width="44" height="44" rx="6" class="n"/>'
        + '<rect x="60" y="2" width="44" height="44" rx="6" class="n on"/><circle cx="82" cy="24" r="7" class="t"/>',
    tidy: '<circle cx="22" cy="44" r="10" class="n on"/><circle cx="66" cy="20" r="8" class="n"/><circle cx="66" cy="44" r="8" class="n"/>'
        + '<circle cx="66" cy="68" r="8" class="n"/><path d="M32 44h26M30 38l28-16M30 50l28 16" class="l"/>'
        + '<path d="M92 32v24m-8-8l8 8 8-8" class="p"/>',
};

const STEPS_FR = [
    ['idea', 'Pose une idée', 'Chaque idée est un node. Double-clic dans le vide pour en créer un sous le pointeur, ou [Espace] au centre de la vue. '
        + 'Texte, image, fichier, dessin, code ou 3D : un node change de type sans perdre son texte.'],
    ['link', 'Relie tes idées', 'Tiens un node contre un autre une demi-seconde : au relâcher, ils sont reliés. Avec un node sélectionné, [Espace] '
        + 'crée un enfant relié ; avec plusieurs, il les relie. Un clic sur un lien te fait voyager à l\'autre bout.'],
    ['portal', 'Plonge dans une dimension', 'Chaque dimension est un univers à part. [Entrée] ouvre un portail : le node part détailler sa propre '
        + 'dimension, et la porte ronde en haut à gauche du node y mène. [Shift] liste les dimensions, l\'Hyperspace (le cube en haut à droite) les montre toutes à la fois.'],
    ['tidy', 'Range, invite, exporte', 'Branche, dans la barre d\'un node, range sa branche en arbre ou la replie. Inviter ouvre un salon en direct ; '
        + 'Importer / Exporter fait entrer et sortir tes cartes (Markdown, OPML, FreeMind, XMind, CSV, PDF).'],
];

// Raccourcis : [touche] devient une touche en relief.
const SHORTCUTS_FR = [
    ['Créer', [
        ['Double-clic dans le vide', 'Créer un node sous le pointeur'],
        ['[Espace]', 'Créer un node au centre ; un node sélectionné : un enfant relié ; plusieurs : les relier'],
        ['Tenir un node contre un autre', 'Au relâcher (0,5 s), les deux sont reliés'],
        ['[Entrée]', 'Ouvrir un portail : le node sélectionné part dans une nouvelle dimension'],
        ['Poignée du node', 'Redimensionner (largeur et hauteur pour un rectangle)'],
        ['Forme, dans le dock', 'Forme des prochains nodes : cercle, carré ou sans contour (un clic passe à la suivante)'],
    ]],
    ['Naviguer', [
        ['Molette', 'Zoomer sur le pointeur'],
        ['[Shift] + molette', 'Faire défiler'],
        ['Glisser le vide', 'Déplacer l\'univers'],
        ['Pavé tactile', 'Deux doigts : déplacer ; pincer : zoomer'],
        ['Double-clic sur un node', 'Le centrer et zoomer dessus'],
        ['Clic sur un lien', 'Voyager jusqu\'au node de l\'autre bout'],
        ['[Tab] ou [0]', 'Saut de zoom : vue d\'ensemble, puis retour (Tab : souris en main ; au clavier, Tab parcourt les boutons)'],
        ['[Alt] + [←] [↑] [→] [↓]', 'Du node sélectionné au node relié dans cette direction'],
        ['[←] [↑] [→] [↓]', 'Déplacer la vue'],
        ['[Shift]', 'Liste des dimensions'],
        ['[Ctrl]+[F]', 'Recherche dans toutes les dimensions'],
        ['[Ctrl]+[K]', 'Palette : toute commande, dimension ou node, au clavier'],
        ['[Alt]+[P]', 'Plan de la dimension : les nodes en arborescence, au clavier'],
    ]],
    ['Sélectionner et éditer', [
        ['Clic sur la couronne d\'un node', 'Le sélectionner (barre d\'outils) ; glisser la couronne le déplace'],
        ['Clic au centre d\'un node', 'Écrire dedans, le curseur là où l\'on clique ; [Échap] le laisse sélectionné'],
        ['Glisser un node', 'Le déplacer, avec toute la sélection'],
        ['[Ctrl] + glisser le vide', 'Sélection rectangle'],
        ['[Ctrl]+[A]', 'Tout sélectionner'],
        ['[Ctrl]+[C] [Ctrl]+[X] [Ctrl]+[V]', 'Copier, couper, coller'],
        ['[X] + glisser', 'Couper les liens que le trait traverse (ou Ciseaux, quittés par un clic droit ou un double-clic) ; un seul Ctrl+Z recoud le geste'],
        ['[Suppr]', 'Supprimer la sélection'],
        ['[Ctrl]+[Z] [Ctrl]+[Y]', 'Annuler, rétablir (tout geste, même un envoi dans une autre dimension)'],
        ['[Échap]', 'Rendre le texte : le node reste sélectionné ; fermer un panneau'],
        ['[?]', 'Ce guide'],
    ]],
    ['Visite', [
        ['Visite : [←] [↑] [→] [↓] [Retour arrière] [Échap]', 'Prendre la flèche de cette direction, revenir, arrêter'],
    ]],
];

const CARDS_FR = [
    ['Barre d\'un node', 'Changer de dimension : son portail ; Ouvrir le portail : y entrer ; Visite : partir de ce node ; Branche pour ranger sa branche en arbre ou la replier ; Sélection pour sélectionner sa lignée : '
        + 'Amont (ses parents), Aval (ses enfants) ou Tout ce qui lui est relié.'],
    ['Visite', 'Bouton de la barre du node : de grosses flèches entourent le node sélectionné, une par lien. Survole-en une : l\'aperçu en haut '
        + 'montre le node où elle mène ; clique : la caméra y glisse. Un clic sur un autre node en fait le centre.'],
    ['Disposition', 'Bouton de la barre du node, avec deux nodes sélectionnés ou plus : Arbre, Nuage, Ligne, Colonne, Grille ou Répulsion. '
        + 'Le rangement est enregistré, chaque node compte pour sa vraie taille (image, document), un seul Ctrl+Z revient.'],
    ['Documents', 'Un node Fichier montre son PDF, Word, Excel ou PowerPoint dans le node, à la forme de sa page ; ‹ › de sa barre tournent '
        + 'les pages. Double-clic ou Agrandir : la vue en grand (Échap la ferme). La recherche ouvre la page qui contient le mot.'],
    ['Dessin', 'Au centre d\'un node Dessin, on dessine ; sa couronne le sélectionne et le déplace. Trait, Cercle et Gomme restent '
        + 'actifs (appuyés) jusqu\'au prochain appui ; Annuler, Rétablir et Tout effacer valent pour ce dessin, Ctrl+Z aussi.'],
    ['3D', 'Le menu Type propose 3D (STL, OBJ, PLY, GLB). Au centre du node : glisser tourne le modèle, Maj+glisser le déplace, '
        + 'la molette zoome quand le node est sélectionné. Sa barre : rotation automatique, rendu plein, maillage ou fil de fer, vue '
        + "d'origine. Double-clic : grande vue avec vues 3/4, face, dessus, côté, couleur et capture PNG."],
    ['Vidéo', 'Le menu Type propose Vidéo (mp4, webm, mov) : un clic au centre du node lance ou arrête la lecture, sa barre '
        + 'aussi ; plein écran par double-clic ou Agrandir.'],
    ['Liens', 'Une adresse web ou un chemin de ce poste (C:\\…, /home/…) écrit dans un node devient un lien ; le bouton Lien de la barre '
        + 'de texte en ajoute un. Un clic l\'ouvre (pendant la saisie : [Ctrl] + clic) : le web dans un onglet, un fichier ou un dossier '
        + 'avec son application quand Nodz tourne sur ce poste ; en ligne, le chemin est copié.'],
    ['Hyperspace', 'Le cube en haut à droite : chaque dimension devient une colonne. Un clic sur un node y voyage ; glisser un node '
        + 'vers une autre colonne le change de dimension, ses liens deviennent des portails. [Ctrl] + clic sur deux nodes de '
        + 'dimensions différentes, puis Relier par un portail. Échap ou le cube : retour.'],
    ['Importer / Exporter', 'Bouton du dock : une carte (Markdown, OPML, FreeMind, XMind) se pose en arbre, un tableau (CSV, Excel, JSON) '
        + 'en nodes, un CSV (ou un JSON) exporté par Nodz redonne ses nodes et ses liens, images, dessins et code compris, et les documents donnés en données ou par une adresse web ; avec une colonne dimension, chaque dimension est recréée et un lien entre deux dimensions devient un portail ; la sélection, la dimension ou les filtres repartent en CSV, '
        + 'Markdown, OPML, FreeMind ou PDF. Plus court : dépose (ou colle) sur la toile un fichier, une image ou une adresse web, '
        + 'le bon node naît là. Un node Word, PowerPoint, PDF ou Markdown s\'éclate en nodes depuis sa barre : son plan en arbre.'],
    ['Salon', 'Bouton Inviter du dock : ta dimension s\'ouvre par un lien. Curseurs et gestes en direct, tout s\'enregistre chez toi ; '
        + 'Suivre cale ta caméra sur celle d\'un autre, l\'hôte peut exclure. L\'hôte lance aussi un minuteur, vu de tous, et un vote : '
        + 'N voix chacun, un clic sur un node vote, Maj+clic reprend ; le classement peut rester dans la carte.'],
    ['Lien public', 'Panneau Inviter, Lien public : la dimension ouverte se lit par un lien, sans compte et en lecture seule. Qui l\'ouvre '
        + 'peut la Remixer : une copie dans son propre univers. Retirer le lien le rend inutilisable.'],
    ['Rappels', 'Bouton Rappel d\'un node : compte à rebours sur le node, notification '
        + 'à l\'échéance, et la cloche du dock les liste tous.'],
    ['Code', 'Un clic sur un node de code l\'édite sur place, [Ctrl] + [Entrée] l\'exécute, Échap ou un clic à côté l\'enregistre. '
        + 'Python a l\'environnement de l\'univers : ses paquets importés s\'installent seuls. Reliés, les nodes de code forment une chaîne '
        + 'et un node de sortie se recalcule.'],
];

const STEPS_EN = [
    ['idea', 'Drop an idea', 'Every idea is a node. Double-click empty space to create one under the pointer, or [Space] at the center of the view. '
        + 'Text, image, file, drawing, code or 3D: a node changes type without losing its text.'],
    ['link', 'Link your ideas', 'Hold a node against another for half a second: on release, they are linked. With a node selected, [Space] '
        + 'creates a linked child; with several, it links them. A click on a link takes you to the other end.'],
    ['portal', 'Dive into a dimension', 'Each dimension is a universe of its own. [Enter] opens a portal: the node goes on to detail its own '
        + 'dimension, and the round door at the node\'s top left leads there. [Shift] lists the dimensions, the Hyperspace (the cube at the top right) shows them all at once.'],
    ['tidy', 'Tidy, invite, export', 'Branch, in a node\'s toolbar, tidies its branch into a tree or folds it. Invite opens a live room; '
        + 'Import / Export brings your maps in and out (Markdown, OPML, FreeMind, XMind, CSV, PDF).'],
];

const SHORTCUTS_EN = [
    ['Create', [
        ['Double-click empty space', 'Create a node under the pointer'],
        ['[Space]', 'Create a node at the center; one node selected: a linked child; several: link them'],
        ['Hold a node against another', 'On release (0.5 s), the two are linked'],
        ['[Enter]', 'Open a portal: the selected node moves into a new dimension'],
        ['Node handle', 'Resize (width and height for a rectangle)'],
        ['Shape, in the dock', 'Shape of the next nodes: circle, square or no outline (a click moves to the next)'],
    ]],
    ['Navigate', [
        ['Wheel', 'Zoom on the pointer'],
        ['[Shift] + wheel', 'Scroll'],
        ['Drag empty space', 'Move the universe'],
        ['Touchpad', 'Two fingers: move; pinch: zoom'],
        ['Double-click a node', 'Center and zoom on it'],
        ['Click a link', 'Travel to the node at the other end'],
        ['[Tab] or [0]', 'Zoom jump: overview, then back (Tab: mouse in hand; with the keyboard, Tab moves through the buttons)'],
        ['[Alt] + [←] [↑] [→] [↓]', 'From the selected node to the linked node in that direction'],
        ['[←] [↑] [→] [↓]', 'Move the view'],
        ['[Shift]', 'List of dimensions'],
        ['[Ctrl]+[F]', 'Search all dimensions'],
        ['[Ctrl]+[K]', 'Palette: any command, dimension or node, from the keyboard'],
        ['[Alt]+[P]', 'Outline of the dimension: the nodes as a tree, from the keyboard'],
    ]],
    ['Select and edit', [
        ['Click a node\'s ring', 'Select it (toolbar); drag the ring to move it'],
        ['Click the center of a node', 'Write in it, the cursor where you click; [Esc] leaves it selected'],
        ['Drag a node', 'Move it, with the whole selection'],
        ['[Ctrl] + drag empty space', 'Rectangle selection'],
        ['[Ctrl]+[A]', 'Select all'],
        ['[Ctrl]+[C] [Ctrl]+[X] [Ctrl]+[V]', 'Copy, cut, paste'],
        ['[X] + drag', 'Cut the links the stroke crosses (or Scissors, left with a right-click or a double-click); a single Ctrl+Z stitches the gesture back'],
        ['[Delete]', 'Delete the selection'],
        ['[Ctrl]+[Z] [Ctrl]+[Y]', 'Undo, redo (any gesture, even sending nodes to another dimension)'],
        ['[Esc]', 'Leave the text: the node stays selected; close a panel'],
        ['[?]', 'This guide'],
    ]],
    ['Tour', [
        ['Tour: [←] [↑] [→] [↓] [Backspace] [Esc]', 'Take the arrow in that direction, go back, stop'],
    ]],
];

const CARDS_EN = [
    ['Node toolbar', 'Change dimension: its portal; Open the portal: go in; Tour: start from this node; Branch to tidy its branch into a tree or fold it; Selection to select its lineage: '
        + 'Upstream (its parents), Downstream (its children) or Everything linked to it.'],
    ['Tour', 'Node toolbar button: big arrows surround the selected node, one per link. Hover one: the preview at the top '
        + 'shows the node it leads to; click: the camera glides there. A click on another node makes it the center.'],
    ['Layout', 'Node toolbar button, with two or more selected nodes: Tree, Cloud, Row, Column, Grid or Repulsion. '
        + 'The arrangement is saved, each node counts at its real size (image, document), a single Ctrl+Z goes back.'],
    ['Documents', 'A File node shows its PDF, Word, Excel or PowerPoint inside the node, shaped like its page; ‹ › in its toolbar turn '
        + 'the pages. Double-click or Enlarge: the large view (Esc closes it). Search opens the page that holds the word.'],
    ['Drawing', 'In the centre of a Drawing node you draw; its ring selects and moves it. Line, Circle and Eraser stay active '
        + '(pressed) until pressed again; Undo, Redo and Clear apply to that drawing, and so does Ctrl+Z.'],
    ['3D', 'The Type menu offers 3D (STL, OBJ, PLY, GLB). In the middle of the node: drag rotates the model, Shift+drag pans it, '
        + 'the wheel zooms while the node is selected. Its toolbar: auto rotation, solid, mesh or wireframe rendering, home '
        + 'view. Double-click: large view with 3/4, front, top and side views, color and PNG capture.'],
    ['Video', 'The Type menu offers Video (mp4, webm, mov): a click in the middle of the node plays or pauses it, so does its '
        + 'toolbar; full screen by double-click or Enlarge.'],
    ['Links', 'A web address or a path on this computer (C:\\…, /home/…) typed in a node becomes a link; the Link button of the text '
        + 'toolbar adds one. A click opens it (while typing: [Ctrl] + click): the web in a tab, a file or folder with its application '
        + 'when Nodz runs on this computer; online, the path is copied.'],
    ['Hyperspace', 'The cube at the top right: each dimension becomes a column. A click on a node travels there; dragging a node '
        + 'to another column moves it to that dimension, its links become portals. [Ctrl] + click two nodes of different '
        + 'dimensions, then Link with a portal. Esc or the cube: back.'],
    ['Import / Export', 'Dock button: a map (Markdown, OPML, FreeMind, XMind) lands as a tree, a table (CSV, Excel, JSON) '
        + 'as nodes, a CSV (or JSON) exported by Nodz restores its nodes and links, images, drawings and code included, and documents given as data or a web address; with a dimension column, each dimension is recreated and a link between two dimensions becomes a portal; the selection, the dimension or the filters go out as CSV, '
        + 'Markdown, OPML, FreeMind or PDF. Quicker: drop (or paste) a file, an image or a web address on the canvas, '
        + 'the right node appears there. A Word, PowerPoint, PDF or Markdown node splits into nodes from its toolbar: its outline as a tree.'],
    ['Room', 'Invite button in the dock: your dimension opens with a link. Live cursors and gestures, everything is saved on your side; '
        + 'Follow locks your camera on someone else\'s, the host can remove people. The host can also start a timer, seen by all, and a vote: '
        + 'N votes each, click a node to vote, Shift+click takes it back; the ranking can stay in the map.'],
    ['Public link', 'Invite panel, Public link: the open dimension can be read through a link, without an account and read only. Whoever '
        + 'opens it can Remix it: a copy in their own universe. Removing the link makes it useless.'],
    ['Reminders', 'A node\'s Reminder button: countdown on the node, notification '
        + 'when due, and the dock bell lists them all.'],
    ['Code', 'Click a code node to edit it in place, [Ctrl] + [Enter] runs it, Esc or a click beside it saves. '
        + 'Python uses the universe\'s environment: imported packages install themselves. Linked together, code nodes form a chain '
        + 'and an output node recomputes.'],
];

const [STEPS, SHORTCUTS, CARDS] = lang() === 'en' ? [STEPS_EN, SHORTCUTS_EN, CARDS_EN] : [STEPS_FR, SHORTCUTS_FR, CARDS_FR];

const scene = markup => {
    const box = h('span', { class: 'gg-scene', 'aria-hidden': 'true' });
    box.innerHTML = `<svg viewBox="0 0 124 88" fill="none" stroke-linecap="round" stroke-linejoin="round">${markup}</svg>`;
    return box;
};
// « [Ctrl]+[Z] et du texte » : les crochets deviennent des touches, le reste reste du texte.
const keys = text => text.split(/(\[[^\]]+\])/).filter(Boolean).map(part =>
    part.startsWith('[') ? h('kbd', {}, part.slice(1, -1)) : part);

export function createGuide() {
    let step = 0;
    const dots = h('div', { class: 'gg-dots' }, STEPS.map((s, i) => h('button', { type: 'button', 'aria-label': t('guide.stepN', { n: i + 1 }), onclick: () => go(i) })));
    const stage = h('div', { class: 'gg-stage' });
    const prev = h('button', { type: 'button', class: 'gg-ghost', onclick: () => go(step - 1) }, t('guide.prev'));
    const next = h('button', { type: 'button', class: 'gg-primary', onclick: () => (step < STEPS.length - 1 ? go(step + 1) : close()) });
    const discover = h('div', { class: 'gg-discover' }, stage, h('footer', {}, dots, h('div', { class: 'gg-nav' }, prev, next)));

    const search = h('input', { type: 'search', class: 'gg-search', placeholder: t('guide.search'), 'aria-label': t('guide.searchLabel'),
        oninput: () => filter(search.value) });
    const groups = SHORTCUTS.map(([title, rows]) => h('section', { class: 'gg-group' }, h('h3', {}, title),
        rows.map(([combo, text]) => h('div', { class: 'gg-row', dataset: { find: `${combo} ${text}`.toLowerCase() } },
            h('span', { class: 'gg-keys' }, keys(combo)), h('span', {}, text)))));
    const empty = h('p', { class: 'gg-empty', hidden: true }, t('guide.none'));
    const shortcuts = h('div', { class: 'gg-shortcuts' }, search, h('div', { class: 'gg-groups' }, groups), empty);

    const cards = h('div', { class: 'gg-cards' }, CARDS.map(([title, text]) => h('article', {}, h('h3', {}, title), h('p', {}, text))));

    const tabs = [['discover', t('guide.discover'), discover], ['keys', t('guide.keys'), shortcuts], ['features', t('guide.features'), cards]];
    const panels = Object.fromEntries(tabs.map(([key, , body]) => [key, h('section', { class: 'gg-panel', dataset: { panel: key } }, body)]));
    const nav = h('nav', { class: 'gg-tabs', role: 'tablist' }, tabs.map(([key, label]) =>
        h('button', { type: 'button', role: 'tab', dataset: { tab: key }, onclick: () => show(key) }, label)));
    const windowEl = h('div', { class: 'gg-window', role: 'dialog', 'aria-label': t('guide.title'), tabindex: '-1' },
        h('header', {}, h('h2', {}, t('guide.name')), nav, langSwitch('gg-lang'), h('button', { type: 'button', class: 'nz-x gg-x', title: t('guide.close'), 'aria-label': t('guide.close'), onclick: close })),
        Object.values(panels));
    const modal = h('div', { class: 'gl-modal', hidden: true, onmousedown: event => { if (event.target === modal) close(); } }, windowEl);
    modal.addEventListener('keydown', event => {
        event.stopPropagation();  // pas de raccourci de Nodz derrière le guide
        if (event.key === 'Escape') close();
        else if (!panels.discover.hidden && event.target !== search && (event.key === 'ArrowRight' || event.key === 'ArrowLeft')) {
            go(step + (event.key === 'ArrowRight' ? 1 : -1));
        }
    });
    document.body.append(modal);

    function go(i) {
        step = Math.max(0, Math.min(STEPS.length - 1, i));
        const [art, title, text] = STEPS[step];
        stage.replaceChildren(scene(SCENE[art]),
            h('div', { class: 'gg-copy' }, h('small', {}, t('guide.stepOf', { n: step + 1, total: STEPS.length })), h('h3', {}, title), h('p', {}, keys(text))));
        stage.classList.remove('gg-in');
        void stage.offsetWidth;  // relance l'animation d'entrée
        stage.classList.add('gg-in');
        dots.querySelectorAll('button').forEach((b, k) => b.classList.toggle('on', k === step));
        prev.disabled = step === 0;
        next.textContent = step < STEPS.length - 1 ? t('guide.next') : t('guide.go');
    }
    function filter(query) {
        const q = query.trim().toLowerCase();
        groups.forEach(group => {
            const rows = [...group.querySelectorAll('.gg-row')];
            rows.forEach(row => { row.hidden = Boolean(q) && !row.dataset.find.includes(q); });
            group.hidden = rows.every(row => row.hidden);
        });
        empty.hidden = groups.some(group => !group.hidden);
    }
    function show(key) {
        nav.querySelectorAll('button').forEach(b => b.setAttribute('aria-selected', String(b.dataset.tab === key)));
        Object.entries(panels).forEach(([k, panel]) => { panel.hidden = k !== key; });
    }
    function open(key = 'discover') {
        go(0);
        show(key);
        modal.hidden = false;
        windowEl.focus();  // la fenêtre, pas « Suivant » : sinon son anneau de focus restait affiché jusqu'au premier clic
        try {
            localStorage.setItem(KEY, '1');
        } catch { /* stockage indisponible */ }
    }
    function close() {
        modal.hidden = true;
    }

    const button = Object.assign(document.createElement('button'), { type: 'button', className: 'menuBtn', id: 'guideButton', title: t('guide.name') });
    document.getElementById('profileButton')?.before(button);
    button.addEventListener('click', () => open());
    document.addEventListener('keydown', event => {
        if (event.key !== '?' || !modal.hidden || isTyping || event.target.closest?.('input, textarea, [contenteditable]')) return;
        event.preventDefault();
        open();
    });

    // Une fois connecté : à la première visite dans ce navigateur.
    function welcome() {
        let seen = true;
        try {
            seen = localStorage.getItem(KEY) === '1';
        } catch { /* stockage indisponible : pas d'ouverture d'office */ }
        if (!seen && !navigator.webdriver) open();  // un invité reprend sa session : pas le guide à chaque rechargement
    }
    return { open, welcome };
}
