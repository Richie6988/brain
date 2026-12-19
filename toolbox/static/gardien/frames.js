// Élément DOM : h('button', { class: 'x', onclick: f }, enfant…) ; les attributs on* deviennent des écouteurs.
export function h(tag, attrs = {}, ...children) {
    const node = document.createElement(tag);
    Object.entries(attrs).forEach(([k, v]) => {
        if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
        else if (k === 'dataset') Object.assign(node.dataset, v);
        else if (v !== false && v != null) node.setAttribute(k, v === true ? '' : v);
    });
    node.append(...children.flat().filter(c => c != null && c !== false));
    return node;
}

// Écritures des boucles d'image (poignée, barre du node, pastilles) : seulement quand la valeur change. Réécrire
// à l'identique hidden ou un style relançait le calcul du style de toute la page à chaque image, même au repos.
const written = new WeakMap();
export function show(el, visible) {
    if (el.hidden === visible) el.hidden = !visible;
}
export function setStyle(el, prop, value) {
    const last = written.get(el) || written.set(el, {}).get(el);
    if (last[prop] === value) return;
    last[prop] = value;
    el.style.setProperty(prop, value);
}
