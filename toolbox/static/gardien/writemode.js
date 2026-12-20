// Prendre un node de texte : la couronne le sélectionne (et le déplace), comme Nodz l'a toujours fait ; un clic au
// centre y écrit, le curseur là où l'on a cliqué, et appuyer au centre puis glisser le déplace aussi. Échap rend le
// texte et laisse le node sélectionné, avec sa barre d'outils (keyEvents.js). Ctrl+clic et le rectangle sélectionnent ;
// F2 écrit dans le node sélectionné.
//
// Nodz décide « couronne ou texte » avec selectionArea(event, node, 'up') (mouseEvents.js) : pour un appui au centre
// d'un node qui n'est ni sélectionné ni en écriture, on lui répond « couronne » (il le prend pour un glisser), puis on
// écrit au relâcher s'il n'a pas bougé. Le node survolé (currentNode) se lit aussi au déplacement du pointeur, et pas
// seulement quand il franchit le trait de 4 px du contour (un node apparu sous un pointeur immobile restait muet).

const textNode = node => (node.getAttribute('type') || 'text') === 'text';
const inputOf = node => node.querySelector('.node-text-input');

// Le centre du node se prend (glisser, ou écrire au clic) tant qu'il n'est ni sélectionné ni en écriture.
function grabsWhole(node) {
    return !!node && textNode(node) && node.getAttribute('lock') !== '1' && !selectedNodes.includes(node)
        && document.activeElement !== inputOf(node);
}

export function createWriteMode() {
    const nodzArea = window.selectionArea;
    let forced = null, aim = null, press = null;
    window.selectionArea = (event, node, up) => (!!event && event === forced && node === currentNode) || nodzArea(event, node, up);

    svg.addEventListener('mousedown', event => {
        forced = null;
        press = null;
        if (event.button !== 0 || event.altKey) return;
        const node = event.target.closest?.('.node-group');
        const adding = event.ctrlKey || event.shiftKey || event.metaKey;  // Ctrl+clic : sélectionner en plus, sans écrire
        aim = !adding && node && textNode(node) && selectedNodes.includes(node) ? { node, x: event.clientX, y: event.clientY, at: performance.now() } : null;
        if (!grabsWhole(node) || event.target.closest('a')) return;  // un lien du texte suit son chemin (hyperlinks.js)
        if (Object.values(node.tools || {}).some(tool => tool?.contains?.(event.target))) return;
        if (node.children[3]?.contains(event.target)) return;  // la porte du portail voyage
        if (!adding && nodzArea(event, node, 'up')) return;  // la couronne : Nodz sélectionne, comme toujours
        CurrentNode(node);
        forced = event;
        if (!adding) press = { node, x: event.clientX, y: event.clientY };
        event.preventDefault();  // pas de curseur de texte posé par le navigateur : il ira là où l'on a cliqué
    }, true);

    // Relâché sans avoir bougé : on écrit. Après Nodz (qui vient de sélectionner le node comme par son anneau).
    window.addEventListener('mouseup', event => {
        const hit = press;
        press = null;
        if (!hit || event.button !== 0 || Math.hypot(event.clientX - hit.x, event.clientY - hit.y) > 4
            || document.body.classList.contains('gardien-cutting')) return;
        setTimeout(() => write(hit.node, hit.x, hit.y));
    });

    // Survol : le node sous le pointeur devient celui de Nodz, bouton relâché seulement (un glisser garde le sien).
    svg.addEventListener('mousemove', event => {
        if (event.buttons || isSizing) return;
        const node = event.target.closest?.('.node-group');
        if (node && node !== currentNode) CurrentNode(node);
    });

    // Clic sur un node déjà sélectionné : Nodz donne le focus au texte un peu après (curseur au début) ; le curseur va
    // là où l'on a cliqué.
    document.addEventListener('focusin', event => {
        if (!aim || performance.now() - aim.at > 600 || event.target !== inputOf(aim.node)) return;
        const { x, y } = aim;
        aim = null;
        setTimeout(() => {
            const hit = document.caretRangeFromPoint?.(x, y);
            caret(event.target, hit && event.target.contains(hit.startContainer) ? hit : null);
        });
    });

    // F2 : écrire dans le node sélectionné, le curseur à la fin du texte.
    document.addEventListener('keydown', event => {
        if (event.key !== 'F2' || isTyping || selectedNodes.length !== 1) return;
        const node = selectedNodes[0], input = inputOf(node);
        if (!textNode(node) || !input || node.getAttribute('lock') === '1') return;
        event.preventDefault();
        write(node);
    });
}

// Écrire dans le node : il quitte la sélection, le texte prend le focus, le curseur au point visé ou à la fin.
function write(node, x, y) {
    const input = inputOf(node);
    if (!input || !node.isConnected) return;
    if (selectedNodes.includes(node)) nodeUnselection(node);
    CurrentNode(node);
    input.focus();
    const hit = x === undefined ? null : document.caretRangeFromPoint?.(x, y);
    caret(input, hit && input.contains(hit.startContainer) ? hit : null);
}

// Le curseur d'écriture à cet endroit, ou à la fin du texte.
function caret(input, range = null) {
    if (!range) {
        range = document.createRange();
        range.selectNodeContents(input);
        range.collapse(false);
    }
    getSelection().removeAllRanges();
    getSelection().addRange(range);
}
