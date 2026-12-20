// Modèles 3D des nodes : STL, OBJ, PLY et GLB, dessinés par three.js (static/vendor/three-0.170.0, chargé au premier
// modèle, par la table d'import de universe.html).
// Sobre : un seul contexte WebGL pour tous les nodes. Il dessine à la demande (chargement, geste, taille changée,
// rotation automatique d'un node visible) puis copie l'image dans le canevas du node ; rien ne tourne sinon.
// Au centre du node : glisser tourne le modèle, Maj+glisser le déplace, la molette zoome quand le node est sélectionné
// (sinon elle reste à l'univers) ; la couronne sélectionne et déplace le node. Double-clic ou Agrandir : la vue en grand,
// avec ses rendus (plein, maillage, fil de fer), ses vues, sa couleur, une capture et les mesures du maillage.

import { t } from './i18n.js';

const VENDOR = `${NODZ_BASE}/static/vendor/three-0.170.0/addons`;
export const MODEL = /\.(stl|obj|ply|glb)$/i;
const MAX_PIXELS = 1024;  // côté maximal de l'image d'un node
const SHARPEN = 250;      // ms après le dernier cran de molette : les nodes trop flous sont redessinés
const SPIN = 0.6;         // radians par seconde en rotation automatique
const FOV = 35;
const COLOR = '#b89af2';
export const MODES = ['solid', 'mesh', 'wire'];

let lib = null;
const library = () => (lib ??= Promise.all([
    import('three'),
    import(`${VENDOR}/loaders/STLLoader.js`),
    import(`${VENDOR}/loaders/OBJLoader.js`),
    import(`${VENDOR}/loaders/PLYLoader.js`),
    import(`${VENDOR}/loaders/GLTFLoader.js`),
    import(`${VENDOR}/controls/OrbitControls.js`),
]).then(([THREE, stl, obj, ply, gltf, orbit]) => ({ THREE, ...stl, ...obj, ...ply, ...gltf, ...orbit })));

// Le contexte WebGL commun, hors de la page ; perdu (pilote, veille), il est refait au dessin suivant.
let shared = null;
function renderer(L) {
    if (!shared) {
        shared = new L.THREE.WebGLRenderer({ antialias: true, alpha: true });
        shared.setPixelRatio(1);
        shared.domElement.addEventListener('webglcontextlost', () => { shared = null; }, { once: true });
    }
    return shared;
}

function material(L, geometry, color) {
    const colored = !!geometry.attributes.color;
    // Décalage de profondeur : les traits du maillage, posés à la même profondeur, passent devant les faces.
    return new L.THREE.MeshStandardMaterial({ color: colored ? '#ffffff' : color, vertexColors: colored, metalness: 0.1, roughness: 0.6,
        side: L.THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
}

// Le fichier lu en objet three.js ; les STL et PLY (CAO, Z vers le haut) sont redressés.
async function parse(L, blob, name) {
    const ext = name.split('.').pop().toLowerCase(), data = await blob.arrayBuffer();
    if (ext === 'stl' || ext === 'ply') {
        const geometry = (ext === 'stl' ? new L.STLLoader() : new L.PLYLoader()).parse(data);
        // Les normales des STL sont souvent nulles ou fausses à l'export : on les recalcule toujours.
        if (ext === 'stl' || !geometry.attributes.normal) geometry.computeVertexNormals();
        const mesh = new L.THREE.Mesh(geometry, material(L, geometry, COLOR));
        mesh.rotation.x = -Math.PI / 2;
        return { object: mesh, owned: true };
    }
    if (ext === 'obj') {
        const group = new L.OBJLoader().parse(new TextDecoder().decode(data));
        group.traverse(o => {
            if (!o.isMesh) return;
            if (!o.geometry.attributes.normal) o.geometry.computeVertexNormals();
            o.material = material(L, o.geometry, COLOR);
        });
        return { object: group, owned: true };
    }
    return { object: (await new L.GLTFLoader().parseAsync(data, '')).scene, owned: false };
}

const meshes = root => {
    const list = [];
    root.traverse(o => { if (o.isMesh && !o.userData.lines) list.push(o); });  // pas les traits du maillage (setMode)
    return list;
};
const materials = root => meshes(root).flatMap(mesh => [].concat(mesh.material));

// Le modèle prêt à montrer : centré, ramené à une taille commune, éclairé par une lampe qui suit la caméra.
function stage(L, object) {
    const { THREE } = L;
    const scene = new THREE.Scene(), pivot = new THREE.Group(), holder = new THREE.Group();
    holder.add(object);
    const box = new THREE.Box3().setFromObject(holder), size = box.getSize(new THREE.Vector3());
    object.position.sub(box.getCenter(new THREE.Vector3()));
    pivot.add(holder);
    pivot.scale.setScalar(2 / (Math.max(size.x, size.y, size.z) || 1));
    scene.add(pivot, new THREE.HemisphereLight('#ffffff', '#3a4256', 1.6));
    const camera = new THREE.PerspectiveCamera(FOV, 1, 0.01, 200);
    const lamp = new THREE.DirectionalLight('#ffffff', 2.2);
    lamp.position.set(1, 1.5, 2);
    camera.add(lamp);
    scene.add(camera);
    const radius = new THREE.Box3().setFromObject(pivot).getBoundingSphere(new THREE.Sphere()).radius;
    const triangles = meshes(object).reduce((sum, mesh) => sum + (mesh.geometry.index ? mesh.geometry.index.count : mesh.geometry.attributes.position.count) / 3, 0);
    return { scene, pivot, camera, radius, size, triangles };
}

// Vue : orbite (theta autour de l'axe vertical, phi depuis le haut), distance et point visé.
const VIEWS = { iso: [Math.PI / 4, Math.PI / 3], front: [0, Math.PI / 2], top: [0, 0.0001], side: [Math.PI / 2, Math.PI / 2] };
function preset(model, name = 'iso') {
    const [theta, phi] = VIEWS[name];
    return { theta, phi, distance: model.radius / Math.sin((FOV / 2) * Math.PI / 180) * 1.08, target: new model.L.THREE.Vector3() };
}
function aim(camera, view) {
    const { theta, phi, distance, target } = view;
    camera.position.set(target.x + distance * Math.sin(phi) * Math.sin(theta), target.y + distance * Math.cos(phi),
        target.z + distance * Math.sin(phi) * Math.cos(theta));
    camera.lookAt(target);
}
// Vue relue d'une caméra (après la vue en grand).
function read(view, camera, target) {
    const offset = camera.position.clone().sub(target);
    view.distance = offset.length();
    view.phi = Math.acos(Math.max(-1, Math.min(1, offset.y / view.distance)));
    view.theta = Math.atan2(offset.x, offset.z);
    view.target.copy(target);
}

// Rendus : plein (lissé) ; maillage (facettes à plat, chaque triangle tracé en sombre par-dessus) ; fil de fer (les
// triangles seuls, en traits clairs, sans faces). Les traits sont une copie de chaque maillage en fil de fer, qui
// partage sa géométrie : posés au premier besoin. Leur opacité suit la place qu'a chaque triangle à l'écran : nets
// quand on zoome, ils s'effacent sur un modèle dense vu de loin (sinon des milliers de traits noircissent le maillage
// et le fil de fer n'est plus qu'une tache) ; le fil de fer prend alors un air de radiographie.
const LINES = { mesh: ['#0b1220', 0.55, 0.04], wire: [null, 0.9, 0.08] };
const ROOM = 60;  // px² par triangle à l'écran à partir desquels les traits sont à pleine opacité
function setMode(L, model, mode) {
    model.mode = mode;
    if (mode !== 'solid' && !model.lined) {
        model.lined = true;
        meshes(model.object).forEach(mesh => {
            const lines = new L.THREE.Mesh(mesh.geometry, new L.THREE.MeshBasicMaterial({ wireframe: true, transparent: true, depthWrite: false }));
            lines.userData.lines = true;
            mesh.add(lines);
        });
    }
    materials(model.object).forEach(m => {
        m.visible = mode !== 'wire';
        if (m.flatShading !== (mode === 'mesh')) {
            m.flatShading = mode === 'mesh';
            m.needsUpdate = true;
        }
    });
    paintLines(model);
}
// pixels : hauteur de l'image ; distance : de la caméra au point visé.
function paintLines(model, pixels = model.pixels || 256, distance = model.view.distance) {
    const [color, full, least] = LINES[model.mode] || [];
    const seen = (pixels / 2) * model.radius / (distance * Math.tan((FOV / 2) * Math.PI / 180));  // rayon à l'écran, px
    const room = (Math.PI * seen * seen) / Math.max(1, model.triangles / 2);  // la moitié des triangles fait face
    const opacity = full && Math.max(least, full * Math.min(1, room / ROOM));
    meshes(model.object).forEach(mesh => mesh.children.forEach(child => {
        if (!child.userData.lines) return;
        child.visible = !!opacity;
        if (opacity) Object.assign(child.material, { opacity }).color.set(color || model.color);
    }));
}

function setColor(model, color) {
    model.color = color;
    if (model.owned) materials(model.object).forEach(m => { if (!m.vertexColors) m.color.set(color); });
    paintLines(model);  // le fil de fer prend la couleur choisie
}

const models = new Set();  // modèles affichés
let spinning = 0;

function visible(canvas) {
    const r = canvas.getBoundingClientRect();
    return r.width > 2 && r.right > 0 && r.bottom > 0 && r.left < innerWidth && r.top < innerHeight;
}

// L'image du node, à sa taille à l'écran (deux fois plus fine pour un node caché, qu'on n'attend pas).
function paint(model) {
    if (model.gone) return;
    const shown = model.canvas.getBoundingClientRect().width;
    const side = Math.min(MAX_PIXELS, Math.max(128, Math.round((shown || 256) * devicePixelRatio)));
    if (model.canvas.width !== side) model.canvas.width = model.canvas.height = side;
    const gl = renderer(model.L);
    gl.setSize(side, side, false);
    model.camera.aspect = 1;
    model.camera.updateProjectionMatrix();
    aim(model.camera, model.view);
    paintLines(model, side);
    gl.render(model.scene, model.camera);
    const ctx = model.canvas.getContext('2d');
    ctx.clearRect(0, 0, side, side);
    ctx.drawImage(gl.domElement, 0, 0);
    model.pixels = side;
}

const pending = new Set();
function ask(model) {
    if (!pending.size) requestAnimationFrame(() => { pending.forEach(paint); pending.clear(); });
    pending.add(model);
}

// Rotation automatique : une seule boucle, qui s'arrête quand plus rien ne tourne ; un node hors de l'écran attend.
let last = 0;
function spinLoop(now) {
    if (!spinning) return;
    const step = last ? Math.min(0.1, (now - last) / 1000) * SPIN : 0;
    last = now;
    models.forEach(model => {
        if (!model.spin) return;
        model.view.theta += step;
        if (visible(model.canvas)) paint(model);
    });
    requestAnimationFrame(spinLoop);
}
function setSpin(model, on) {
    if (model.spin === on) return;
    model.spin = on;
    spinning += on ? 1 : -1;
    if (on && spinning === 1) {
        last = 0;
        requestAnimationFrame(spinLoop);
    }
}

// Un node trop flou après un zoom de l'univers est redessiné à sa nouvelle taille.
let timer = 0;
addEventListener('wheel', () => {
    clearTimeout(timer);
    timer = setTimeout(() => models.forEach(model => {
        if (visible(model.canvas) && Math.min(MAX_PIXELS, model.canvas.getBoundingClientRect().width * devicePixelRatio) > model.pixels * 1.3) ask(model);
    }), SHARPEN);
}, { passive: true });

// Gestes au centre du node : tourner, déplacer, zoomer.
function rotate(view, dx, dy) {
    view.theta -= dx * 0.01;
    view.phi = Math.min(Math.PI - 0.001, Math.max(0.001, view.phi - dy * 0.01));
}
function pan(model, dx, dy, pixels) {
    const { THREE } = model.L, scale = (2 * model.view.distance * Math.tan((FOV / 2) * Math.PI / 180)) / pixels;
    aim(model.camera, model.view);
    const right = new THREE.Vector3().setFromMatrixColumn(model.camera.matrix, 0), up = new THREE.Vector3().setFromMatrixColumn(model.camera.matrix, 1);
    model.view.target.addScaledVector(right, -dx * scale).addScaledVector(up, dy * scale);
}
function zoom(view, deltaY) {
    view.distance = Math.min(60, Math.max(0.2, view.distance * Math.exp(deltaY * 0.0015)));
}

function listen(model, central) {
    const { node, canvas } = model, signal = model.abort.signal;
    node.addEventListener('mousedown', event => {
        if (event.button !== 0 || event.ctrlKey || event.metaKey || !central(event)) return;
        event.preventDefault();
        event.stopPropagation();  // ni glisser du node, ni sélection rectangle
        let x = event.clientX, y = event.clientY;
        const moving = !event.shiftKey;
        const move = e => {
            const dx = e.clientX - x, dy = e.clientY - y;
            x = e.clientX;
            y = e.clientY;
            if (moving) rotate(model.view, dx, dy);
            else pan(model, dx, dy, canvas.getBoundingClientRect().width || 1);
            ask(model);
        };
        document.addEventListener('mousemove', move, { signal });
        document.addEventListener('mouseup', () => document.removeEventListener('mousemove', move), { once: true, signal });
    }, { capture: true, signal });
    // La molette zoome le modèle d'un node sélectionné ; sinon elle reste à l'univers.
    addEventListener('wheel', event => {
        if (!selectedNodes.includes(node) || !node.contains(event.target) || !central(event)) return;
        event.preventDefault();
        event.stopImmediatePropagation();
        zoom(model.view, event.deltaY);
        ask(model);
    }, { capture: true, passive: false, signal });
    new ResizeObserver(() => ask(model)).observe(canvas);
}

// La vue en grand : son propre contexte WebGL (fermé avec elle), les commandes d'orbite de three.js et les réglages.
let big = null;
function openBig(model) {
    big?.close();
    const { L } = model, { THREE } = L;
    const root = Object.assign(document.createElement('div'), { id: 'gardien-model' });
    root.innerHTML = `<div class="gm-panel" role="dialog" aria-modal="true"><header><b class="gm-kind"></b><span class="gm-name"></span>
        <span class="gm-seg" role="group"></span><label class="gm-color"><input type="color"></label>
        <button type="button" class="gm-btn gm-spin"></button><span class="gm-seg gm-views" role="group"></span>
        <button type="button" class="gm-btn gm-shot"></button><a class="gm-btn gm-down"></a>
        <button type="button" class="gm-btn gm-close">×</button></header><div class="gm-body"><canvas></canvas><p class="gm-info"></p></div></div>`;
    document.body.append(root);
    const $ = selector => root.querySelector(selector);
    const panel = $('.gm-panel'), canvas = $('canvas'), body = $('.gm-body');
    panel.setAttribute('aria-label', model.name);
    $('.gm-kind').textContent = model.name.split('.').pop().toUpperCase();
    $('.gm-name').textContent = model.name;
    $('.gm-close').title = t('m3.close');
    const gl = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
    gl.setPixelRatio(Math.min(2, devicePixelRatio));
    const camera = new THREE.PerspectiveCamera(FOV, 1, 0.01, 200);
    const lamp = new THREE.DirectionalLight('#ffffff', 2.2);
    lamp.position.set(1, 1.5, 2);
    camera.add(lamp);
    model.scene.add(camera);
    aim(camera, model.view);
    const controls = new L.OrbitControls(camera, canvas);
    controls.target.copy(model.view.target);
    controls.update();
    const draw = () => {
        paintLines(model, gl.domElement.height, camera.position.distanceTo(controls.target));
        gl.render(model.scene, camera);
    };
    controls.addEventListener('change', draw);
    const size = () => {
        const r = body.getBoundingClientRect();
        gl.setSize(r.width, r.height, false);
        camera.aspect = r.width / (r.height || 1);
        camera.updateProjectionMatrix();
        draw();
    };
    const resize = new ResizeObserver(size);
    resize.observe(body);

    const modes = MODES.map(mode => Object.assign(document.createElement('button'), { type: 'button', className: 'gm-btn', textContent: t(`m3.${mode}`) }));
    const sync = () => modes.forEach((b, i) => b.setAttribute('aria-pressed', String(MODES[i] === model.mode)));
    modes.forEach((b, i) => b.addEventListener('click', () => { setMode(L, model, MODES[i]); sync(); draw(); }));
    $('.gm-seg').append(...modes);
    sync();
    const color = $('.gm-color input');
    $('.gm-color').hidden = !model.owned;
    $('.gm-color').title = t('m3.color');
    color.value = model.color;
    color.addEventListener('input', () => { setColor(model, color.value); draw(); });
    const spin = $('.gm-spin');
    spin.textContent = t('m3.spin');
    let turning = model.spin;
    spin.setAttribute('aria-pressed', String(turning));
    let frame = 0;
    const turn = () => {
        if (!turning) return;
        controls.autoRotate = true;
        controls.update();
        frame = requestAnimationFrame(turn);
    };
    spin.addEventListener('click', () => {
        turning = !turning;
        spin.setAttribute('aria-pressed', String(turning));
        controls.autoRotate = turning;
        if (turning) turn();
        else cancelAnimationFrame(frame);
    });
    $('.gm-views').append(...[...Object.keys(VIEWS), 'reset'].map(name => {
        const b = Object.assign(document.createElement('button'), { type: 'button', className: 'gm-btn', textContent: t(`m3.${name}`) });
        b.addEventListener('click', () => {
            aim(camera, preset(model, name === 'reset' ? 'iso' : name));
            controls.target.set(0, 0, 0);
            controls.update();
            draw();
        });
        return b;
    }));
    const shot = $('.gm-shot');
    shot.textContent = t('m3.shot');
    shot.addEventListener('click', () => {
        draw();
        const a = Object.assign(document.createElement('a'), { href: canvas.toDataURL('image/png'), download: `${model.name.replace(/\.[^.]+$/, '')}.png` });
        a.click();
    });
    const down = $('.gm-down');
    down.textContent = t('m3.download');
    down.href = URL.createObjectURL(model.blob);
    down.download = model.name;
    const s = model.size, unit = v => (Math.round(v * 100) / 100).toLocaleString();
    $('.gm-info').textContent = `${t('m3.tris', { n: Math.round(model.triangles).toLocaleString() })} · ${unit(s.x)} × ${unit(s.y)} × ${unit(s.z)} · ${t('m3.hint')}`;

    const close = () => {
        cancelAnimationFrame(frame);
        read(model.view, camera, controls.target);  // le node reprend la vue laissée en grand
        controls.dispose();
        resize.disconnect();
        model.scene.remove(camera);
        gl.dispose();
        gl.forceContextLoss();
        URL.revokeObjectURL(down.href);
        removeEventListener('keydown', escape, true);
        root.remove();
        big = null;
        model.node.isConnected && ask(model);
    };
    const escape = event => {
        if (event.key !== 'Escape') return;
        event.stopPropagation();
        close();
    };
    addEventListener('keydown', escape, true);
    $('.gm-close').addEventListener('click', close);
    root.addEventListener('mousedown', event => { if (event.target === root) close(); });
    big = { close, model };
    size();
    $('.gm-close').focus();
}

// Le modèle dans le cadre (box) d'un node document ; central(event) dit si un appui est au centre du node.
export async function viewModel(node, box, blob, name, central) {
    let L;
    try {
        L = await library();
    } catch {
        throw new Error('three.js indisponible');
    }
    const { object, owned } = await parse(L, blob, name);
    const staged = stage(L, object);
    const canvas = Object.assign(document.createElement('canvas'), { className: 'gd-model' });
    const model = { L, node, canvas, blob, name, object, owned, ...staged, mode: 'solid', color: COLOR, spin: false, pixels: 0,
        abort: new AbortController() };
    model.view = preset(model);
    box.replaceChildren(canvas);
    models.add(model);
    listen(model, central);
    paint(model);
    return {
        get mode() { return model.mode; },
        get spin() { return model.spin; },
        cycle() {
            setMode(L, model, MODES[(MODES.indexOf(model.mode) + 1) % MODES.length]);
            ask(model);
        },
        spinToggle() { setSpin(model, !model.spin); ask(model); },
        reset() { model.view = preset(model); ask(model); },
        open() { openBig(model); },
        dispose() {
            if (big?.model === model) big.close();
            model.gone = true;
            setSpin(model, false);
            model.abort.abort();
            models.delete(model);
            meshes(model.object).forEach(mesh => {
                mesh.geometry.dispose();
                [].concat(mesh.material).forEach(m => m.dispose());
                mesh.children.forEach(child => { child.geometry?.dispose(); child.material?.dispose(); });
            });
        },
    };
}
