"""API /api/v1/toolbox : ce que l'interface de /universe (toolbox/static/gardien) demande au serveur : recherche, vue de
côté, dimensions épinglées, galerie personnelle, rappels, traçabilité et filtres des nodes, import (Excel, XMind),
salons. Tout est limité au compte connecté ; en lecture, à l'univers de l'hôte d'un salon où il est admis (?room=).
"""

import html
import json
import math
import os
import re
import subprocess
import sys
import uuid
from datetime import timedelta

from django.conf import settings
from django.db import transaction
from django.db.models import Count, Q
from django.http import JsonResponse

from graph.api import api
from graph.services import ChangeError
from nodzapp.models import Layer, Link, Node

from . import demos as demo_store
from . import metrics as metric_store
from . import reminders as reminder_store
from .models import NodeTrace, Preference, PublicLink, Room
from .rooms import admit, display_name
from .visitors import shut, sweep, visitor_of


@api('GET')
def search(request, body):
    """Recherche du haut : nodes de toutes les dimensions, classés par le score de la recherche de Nodz,
    avec leur dimension et un extrait (carrousel précédent / suivant)."""
    from nodzapp.views import calculate_matching_score

    query = request.GET.get('q', '').strip()[:200]
    if not query:
        return JsonResponse({'results': []})
    metric_store.count('search')
    names = dict(Layer.objects.filter(user=request.user).values_list('layer_id', 'layer_name'))
    nodes = Node.objects.filter(user=request.user, archive=False).values(
        'node_id', 'layer__layer_id', 'text_content', 'image_content', 'file_name', 'file_text_content', 'created_at', 'modified_at')
    scored = [(calculate_matching_score(n, query), n) for n in nodes]
    results = [{'id': f"N-{n['node_id']}", 'layer': n['layer__layer_id'], 'dimension': names.get(n['layer__layer_id'], ''),
                'file': n['file_name'] or '', 'text': excerpt(n, query), 'score': score}
               for score, n in sorted(scored, key=lambda item: -item[0]) if score > 0][:200]
    return JsonResponse({'results': results})


EXCERPT = 80  # caractères d'un extrait de résultat


def excerpt(node, query):
    """Le texte du node ; pour un document sans texte, le passage qui contient le mot cherché (son nom à défaut)."""
    text = ' '.join(re.sub(r'<[^>]+>', ' ', html.unescape(node['text_content'] or '')).split())
    if text:
        return text[:EXCERPT]
    body = ' '.join((node['file_text_content'] or '').split())
    at = max((body.lower().find(word) for word in query.lower().split()), default=-1)
    if at < 0:
        return node['file_name'] or ''
    start = max(0, at - EXCERPT // 3)
    return ('…' if start else '') + body[start:start + EXCERPT].strip() + ('…' if start + EXCERPT < len(body) else '')


TRACE_LAG = timedelta(seconds=10)  # l'hôte enregistre le geste d'un invité juste après sa trace


class NotFound(ChangeError):
    status = 404


def owner_of(request):
    """L'univers lu : le sien, ou, avec ?room=<jeton>, celui de l'hôte d'un salon où l'on est admis."""
    token = request.GET.get('room')
    if not token:
        return request.user
    room, _ = admit(token, request.user)
    if room is None:
        raise NotFound('salon fermé ou introuvable')
    return room.host


@api('GET')
def node_meta(request, body):
    """Traçabilité des nodes (visite) : création, dernière modification et dernier auteur. Le dernier auteur est
    celui de la dernière trace d'un salon (NodeTrace), sauf si le node a été modifié depuis : alors son propriétaire.
    Avec ?room=<jeton>, l'univers de l'hôte du salon."""
    owner = owner_of(request)
    numbers = [int(r[2:]) for r in request.GET.get('ids', '').split(',')[:300] if r.startswith('N-') and r[2:].isdigit()]
    me = display_name(owner)
    last = {n: (name, at) for n, name, at in NodeTrace.objects.filter(owner=owner, node_id__in=numbers).exclude(kind=NodeTrace.Kind.DELETE)
            .order_by('at', 'pk').values_list('node_id', 'author_name', 'at')}
    nodes = {}
    for node_id, created, modified in Node.objects.filter(user=owner, node_id__in=numbers).values_list('node_id', 'created_at', 'modified_at'):
        name, at = last.get(node_id, (me, None))
        nodes[f'N-{node_id}'] = {'created': created.isoformat(), 'modified': modified.isoformat(),
                                 'author': name if at and modified <= at + TRACE_LAG else me}
    return JsonResponse({'nodes': nodes})


@api('GET')
def activity(request, body):
    """Les 50 derniers gestes tracés dans les salons d'un univers (le sien, ou avec ?room=<jeton> celui de l'hôte)."""
    owner = owner_of(request)
    rows = NodeTrace.objects.filter(owner=owner).order_by('-at', '-pk')[:50]
    return JsonResponse({'activity': [{'node': f'N-{r.node_id}', 'author': r.author_name, 'kind': r.kind, 'at': r.at.isoformat()} for r in rows]})


@api('GET')
def node_index(request, body):
    """Filtres de toutes les dimensions : dates, dimension et début du texte de chaque node, et noms des dimensions."""
    nodes = Node.objects.filter(user=request.user, archive=False).values_list(
        'node_id', 'created_at', 'modified_at', 'layer__layer_id', 'text_content', 'file_name')
    plain = lambda t: ' '.join(re.sub(r'<[^>]+>', ' ', html.unescape(t or '')).split())[:300]  # la recherche par mot-clé
    return JsonResponse({
        'nodes': {f'N-{i}': {'created': c.timestamp(), 'modified': m.timestamp(), 'layer': layer, 'text': plain(text or name)}
                  for i, c, m, layer, text, name in nodes},
        'layers': dict(Layer.objects.filter(user=request.user).values_list('layer_id', 'layer_name')),
    })


@api('GET', 'POST')
def reminders(request, body):
    """Rappels de toutes les dimensions (GET) ; POST {ref, at} pose ou déplace le rappel d'un node, at vide le retire.
    L'heure est celle de l'humain (le calendrier de Nodz l'écrit ainsi)."""
    if request.method == 'POST':
        try:
            when = reminder_store.parse(body.get('at')) if body.get('at') else None
            reminder_store.put(request.user, body.get('ref'), when)
        except reminder_store.ReminderError as e:
            return JsonResponse({'error': str(e)}, status=400)
    return JsonResponse({'reminders': reminder_store.listing(request.user)})


SIDE_NODES = 4000  # nodes au plus dans la vue de côté


@api('GET')
def side(request, body):
    """Vue de côté de l'univers : tous les nodes de toutes les dimensions, en léger (dimension, position, couleur, forme,
    début du texte), les liens de chaque dimension et les portails entre nodes (champ quantum de Nodz)."""
    nodes = list(Node.objects.filter(user=request.user, archive=False).order_by('layer__layer_id', 'node_id').values(
        'node_id', 'layer__layer_id', 'x_coordinate', 'y_coordinate', 'color', 'shape', 'radius', 'type', 'text_content', 'file_name',
        'image_content', 'quantum')[:SIDE_NODES])
    ids = {f"N-{n['node_id']}" for n in nodes}
    portals = set()
    for n in nodes:
        try:
            targets = json.loads(n['quantum'] or '[]')
        except json.JSONDecodeError:
            targets = []
        for target in targets if isinstance(targets, list) else []:
            other = str(target.get('node') or '') if isinstance(target, dict) else ''
            other = other if other.startswith('N-') else f'N-{other}'
            if other in ids and other != f"N-{n['node_id']}":
                portals.add(tuple(sorted((f"N-{n['node_id']}", other))))
    links = [[a, b] for a, b in Link.objects.filter(user=request.user, archive=False).values_list('linkA', 'linkB') if a in ids and b in ids]
    return JsonResponse({
        'layers': [{'id': i, 'name': name} for i, name in Layer.objects.filter(user=request.user).order_by('layer_id').values_list('layer_id', 'layer_name')],
        'nodes': [{'id': f"N-{n['node_id']}", 'layer': n['layer__layer_id'], 'x': round(n['x_coordinate']), 'y': round(n['y_coordinate']),
                   'color': n['color'], 'shape': n['shape'], 'radius': round(n['radius'] or 0), 'type': n['type'],
                   # l'image telle que Nodz la charge (src du node) ; un fichier par son nom, comme sa carte
                   **({'image': n['image_content']} if n['type'] == 'image' and n['image_content'] else {}),
                   **({'file': n['file_name']} if n['type'] == 'file' and n['file_name'] else {}),
                   'html': (n['text_content'] or html.escape(n['file_name'] or ''))[:3000],  # son propre texte, rendu comme Nodz le rend
                   'text': ' '.join(re.sub(r'<[^>]+>', ' ', html.unescape(n['text_content'] or n['file_name'] or '')).split())[:60]} for n in nodes],
        'links': links,
        'portals': [list(p) for p in sorted(portals)],
    })


def _listed(text):
    """Champ JSON de liste de Nodz (links, siblings, quantum), vide ou abîmé compris."""
    try:
        value = json.loads(text or '[]')
    except json.JSONDecodeError:
        return []
    return value if isinstance(value, list) else []


@api('POST')
@transaction.atomic
def move(request, body):
    """Hyperspace : un node change de dimension, à la hauteur `y`. Un lien ne traverse pas les dimensions : chacun de ses
    liens devient un portail entre lui et l'ancien voisin (le lien est archivé, comme une suppression de Nodz) ; rien
    de la relation n'est perdu. Ses portails suivent : leur autre bout pointe vers sa nouvelle dimension."""
    ref, number, y = body.get('ref'), body.get('layer'), body.get('y')
    if not isinstance(ref, str) or not re.fullmatch(r'N-\d+', ref):
        raise ChangeError('ref : identifiant de node (N-12)')
    if not isinstance(number, int) or isinstance(number, bool):
        raise ChangeError('layer : numéro de dimension')
    if not isinstance(y, (int, float)) or isinstance(y, bool) or not math.isfinite(y):
        raise ChangeError('y : nombre')
    node = Node.objects.select_for_update().filter(user=request.user, node_id=int(ref[2:]), archive=False).select_related('layer').first()
    target = Layer.objects.filter(user=request.user, layer_id=number).first()
    if not node or not target:
        raise ChangeError('node ou dimension introuvable')
    if node.layer_id == target.id:
        raise ChangeError('le node est déjà dans cette dimension')
    mine = lambda other: Node.objects.select_for_update().filter(user=request.user, node_id=int(other[2:])).first() if re.fullmatch(r'N-\d+', other) else None
    origin, portals, cut = str(node.layer.layer_id), _listed(node.quantum), []
    # Les portails existants : leur autre bout pointe désormais vers la nouvelle dimension.
    for entry in portals:
        other = mine(str(entry.get('node', ''))) if isinstance(entry, dict) else None
        if other:
            other.quantum = json.dumps([{**e, 'layer': str(number)} if isinstance(e, dict) and e.get('node') == ref else e for e in _listed(other.quantum)])
            other.save(update_fields=['quantum'])
    # Chaque lien devient un portail des deux côtés.
    for link in Link.objects.filter(user=request.user, archive=False, layer=node.layer).filter(Q(linkA=ref) | Q(linkB=ref)):
        name = f'L-{link.link_id}'
        far = link.linkB if link.linkA == ref else link.linkA
        link.archive = True
        link.save(update_fields=['archive'])
        other = mine(far)
        if other:
            other.links = json.dumps([i for i in _listed(other.links) if i != name])
            other.siblings = json.dumps([i for i in _listed(other.siblings) if i != ref])
            theirs = _listed(other.quantum)
            if not any(isinstance(e, dict) and e.get('node') == ref for e in theirs):
                other.quantum = json.dumps(theirs + [{'node': ref, 'layer': str(number)}])
            other.save(update_fields=['links', 'siblings', 'quantum'])
        if not any(isinstance(e, dict) and e.get('node') == far for e in portals):
            portals.append({'node': far, 'layer': origin})
        cut.append([ref, far])
    node.links = node.siblings = '[]'  # un lien ne vit que dans sa dimension : tous sont devenus des portails
    node.quantum = json.dumps(portals)
    node.layer = target
    node.y_coordinate = float(y)
    node.save(update_fields=['links', 'siblings', 'quantum', 'layer', 'y_coordinate'])
    return JsonResponse({'portals': cut})


@api('POST')
@transaction.atomic
def portal(request, body):
    """Hyperspace : un portail entre deux nodes de dimensions différentes, comme ceux qu'ouvre un déplacement. Chacun
    gagne une entrée `quantum` vers l'autre ; un portail déjà là n'est pas doublé."""
    refs = [body.get('a'), body.get('b')]
    if not all(isinstance(ref, str) and re.fullmatch(r'N-\d+', ref) for ref in refs) or refs[0] == refs[1]:
        raise ChangeError('a, b : deux identifiants de node (N-12)')
    found = {f'N-{n.node_id}': n for n in Node.objects.select_for_update().filter(
        user=request.user, archive=False, node_id__in=[int(ref[2:]) for ref in refs]).select_related('layer')}
    if len(found) != 2:
        raise ChangeError('node introuvable')
    a, b = found[refs[0]], found[refs[1]]
    if a.layer_id == b.layer_id:
        raise ChangeError('les deux nodes sont dans la même dimension : un lien les relie')
    made = False
    for one, other in ((a, b), (b, a)):
        entries = _listed(one.quantum)
        if not any(isinstance(e, dict) and e.get('node') == f'N-{other.node_id}' for e in entries):
            one.quantum = json.dumps(entries + [{'node': f'N-{other.node_id}', 'layer': str(other.layer.layer_id)}])
            one.save(update_fields=['quantum'])
            made = True
    return JsonResponse({'made': made})


@api('GET', 'PATCH')
def dimensions(request, body):
    """Liste des dimensions : épinglées (gardées sur le serveur) et nombre de nodes de chacune."""
    prefs, _ = Preference.objects.get_or_create(owner=request.user)
    if request.method == 'PATCH':
        pinned = body.get('pinned') if isinstance(body, dict) else None
        if not isinstance(pinned, list) or not all(isinstance(i, int) for i in pinned):
            raise ChangeError('pinned : liste de numéros de dimension')
        mine = set(Layer.objects.filter(user=request.user).values_list('layer_id', flat=True))
        prefs.pinned_layers = [i for i in dict.fromkeys(pinned) if i in mine][:50]
        prefs.save(update_fields=['pinned_layers'])
    counts = dict(Node.objects.filter(user=request.user, archive=False).values_list('layer__layer_id').annotate(n=Count('id')))
    return JsonResponse({'pinned': prefs.pinned_layers, 'counts': {str(k): v for k, v in counts.items()}})


GALLERY_MAX = 60  # modèles personnels par compte
GALLERY_NODES = 200
HEX = re.compile(r'^#[0-9a-fA-F]{3,8}$')


def gallery_model(body):
    """Un modèle de la galerie fait d'une sélection : nodes (position relative, texte, couleur, forme, rayon) et liens."""
    name = str(body.get('name') or '').strip()[:60]
    nodes, links = body.get('nodes'), body.get('links') or []
    if not name:
        raise ChangeError('nom du modèle requis')
    if not isinstance(nodes, list) or not 0 < len(nodes) <= GALLERY_NODES or not isinstance(links, list):
        raise ChangeError(f'de 1 à {GALLERY_NODES} nodes')
    kept = []
    for n in nodes:
        if not isinstance(n, dict) or not all(isinstance(n.get(k), (int, float)) for k in ('x', 'y')):
            raise ChangeError('node : x et y requis')
        color = str(n.get('color') or '')
        kept.append({'x': round(float(n['x']), 1), 'y': round(float(n['y']), 1), 'text': str(n.get('text') or '')[:4000],
                     'color': color if HEX.match(color) else '', 'shape': n.get('shape') if n.get('shape') in ('square', 'none') else '',
                     'radius': min(600.0, max(20.0, float(n['radius']))) if isinstance(n.get('radius'), (int, float)) else 60.0})
    pairs = [[a, b] for a, b in (l for l in links if isinstance(l, list) and len(l) == 2)
             if isinstance(a, int) and isinstance(b, int) and 0 <= a < len(kept) and 0 <= b < len(kept) and a != b][:GALLERY_NODES * 2]
    return {'id': uuid.uuid4().hex[:12], 'name': name, 'nodes': kept, 'links': pairs}


@api('GET', 'POST', 'DELETE')
def gallery(request, body):
    """Modèles personnels de la galerie : liste, ajout (une sélection de nodes et ses liens), retrait (?id=)."""
    prefs, _ = Preference.objects.get_or_create(owner=request.user)
    if request.method == 'POST':
        if len(prefs.gallery) >= GALLERY_MAX:
            raise ChangeError(f'{GALLERY_MAX} modèles au plus : retires-en un')
        prefs.gallery = [*prefs.gallery, gallery_model(body if isinstance(body, dict) else {})]
        prefs.save(update_fields=['gallery'])
    elif request.method == 'DELETE':
        prefs.gallery = [m for m in prefs.gallery if m.get('id') != request.GET.get('id')]
        prefs.save(update_fields=['gallery'])
    return JsonResponse({'models': prefs.gallery})


@api('GET', 'POST')
def demos(request, body):
    """Univers de démonstration (demos.py) : GET les liste (et dit si le compte est encore vide, pour l'accueil) ;
    POST {key, lang} pose l'univers dans de nouvelles dimensions et rend la première, où la vue entre."""
    lang = body.get('lang') if isinstance(body, dict) and body.get('lang') in ('fr', 'en') else request.GET.get('lang', 'fr')
    if request.method == 'POST':
        key = body.get('key') if isinstance(body, dict) else None
        if key not in demo_store.BY_KEY:
            raise ChangeError('univers de démonstration inconnu')
        return JsonResponse({'layer': demo_store.plant(request.user, key, lang)})
    return JsonResponse({'demos': demo_store.catalogue(lang if lang in ('fr', 'en') else 'fr'),
                         'empty': not Node.objects.filter(user=request.user, archive=False).exists()})


MAX_SHEET_ROWS, MAX_SHEET_COLUMNS = 2000, 40


@api('POST')
def dataset(request, body):
    """Lignes d'un classeur Excel envoyé pour l'import de dataset (dataset.js) : la première feuille, sa première
    ligne comme en-têtes, des valeurs en texte. Rien n'est gardé sur le serveur."""
    upload = request.FILES.get('file')
    if upload is None or upload.size > 10 * 1024 * 1024:
        raise ChangeError('classeur requis (10 Mo au plus)')
    from openpyxl import load_workbook

    try:
        sheet = load_workbook(upload, read_only=True, data_only=True).worksheets[0]
        raw = [row[:MAX_SHEET_COLUMNS] for row in sheet.iter_rows(values_only=True, max_row=MAX_SHEET_ROWS + 1)]
    except Exception as e:  # tout fichier illisible (zip abîmé, format inattendu) : la raison à l'humain
        raise ChangeError(f'classeur illisible : {type(e).__name__}') from None
    filled = lambda row: [i for i, v in enumerate(row) if v not in (None, '')]
    raw = [row for row in raw if filled(row)]
    if not raw:
        return JsonResponse({'rows': []})
    width = max(filled(row)[-1] for row in raw) + 1  # les colonnes vides du bord de la feuille ne comptent pas
    head = [str(h).strip() if h not in (None, '') else f'colonne {i + 1}' for i, h in enumerate((list(raw[0]) + [None] * width)[:width])]
    text = lambda v: '' if v is None else v.isoformat(sep=' ') if hasattr(v, 'isoformat') else str(v)
    return JsonResponse({'rows': [dict(zip(head, map(text, (list(row) + [None] * width)[:width]))) for row in raw[1:]]})


MAX_TOPICS = 2000


def _xmind_tree(archive):
    """L'arbre de la première feuille d'un fichier XMind : XMind 8 et plus récent (content.json), ou l'ancien format
    (content.xml) ; {text, kids}, 2000 sujets au plus."""
    import zipfile
    from xml.etree import ElementTree

    count = [0]

    def topic(text, kids):
        count[0] += 1
        return {'text': str(text or '')[:500], 'kids': kids if count[0] < MAX_TOPICS else []}

    with zipfile.ZipFile(archive) as zf:
        names = set(zf.namelist())
        if 'content.json' in names:
            def walk(t):
                return topic(t.get('title'), [walk(k) for k in ((t.get('children') or {}).get('attached') or [])][:MAX_TOPICS])
            sheets = json.loads(zf.read('content.json'))
            return walk((sheets[0] if isinstance(sheets, list) else sheets)['rootTopic'])
        root = ElementTree.fromstring(zf.read('content.xml'))
        local = lambda el: el.tag.rsplit('}', 1)[-1]

        def walk_xml(el):
            title = next((c.text for c in el if local(c) == 'title'), '')
            kids = [t for c in el if local(c) == 'children' for topics in c if local(topics) == 'topics'
                    and topics.get('type', 'attached') == 'attached' for t in topics if local(t) == 'topic']
            return topic(title, [walk_xml(k) for k in kids][:MAX_TOPICS])
        first = next(el for el in root.iter() if local(el) == 'topic')
        return walk_xml(first)


@api('POST')
def outline(request, body):
    """Carte XMind envoyée pour l'import (dataset.js) : son arbre, rien n'est gardé sur le serveur."""
    upload = request.FILES.get('file')
    if upload is None or upload.size > 20 * 1024 * 1024:
        raise ChangeError('fichier XMind requis (20 Mo au plus)')
    try:
        return JsonResponse({'tree': _xmind_tree(upload)})
    except Exception as e:  # archive abîmée, format inconnu : la raison à l'humain
        raise ChangeError(f'fichier XMind illisible : {type(e).__name__}') from None


@api('GET')
def headings(request, body):
    """« Éclater en nodes » (dataset.js) : le plan du document d'un de ses nodes, ?id=N-12 ; rien n'est modifié."""
    from graph.extract import headings as plan

    ref = request.GET.get('id', '')
    node = Node.objects.filter(user=request.user, node_id=int(ref[2:]) if ref[:2] == 'N-' and ref[2:].isdigit() else -1).first()
    if node is None or not node.file:
        raise NotFound('node document introuvable')
    try:
        kids = plan(node.file.path)
    except Exception as e:  # fichier abîmé ou protégé : la raison à l'humain
        raise ChangeError(f'document illisible : {type(e).__name__}') from None
    return JsonResponse({'kids': kids})


@api('GET', 'POST', 'DELETE')
def rooms(request, body):
    """Le salon de l'humain (un seul à la fois) : GET le rend s'il est ouvert, POST l'ouvre (ou le renomme), DELETE
    le ferme ; les liens d'accès sont r/<token> et, en lecture seule, r/<view_token> (visitors.py : avec ou sans compte)."""
    room = Room.objects.filter(host=request.user, closed=False).first()
    if request.method == 'POST':
        name = str(body.get('name') or '')[:120]
        if room is None:
            sweep(request.user)
            room = Room.objects.create(host=request.user, name=name)
        elif name:
            Room.objects.filter(pk=room.pk).update(name=name)
            room.name = name
    elif request.method == 'DELETE' and room:
        shut(room.pk)
        room = None
    return JsonResponse({'room': room and {'token': room.token, 'view_token': room.view_token, 'name': room.name}})


@api('POST')
def metrics(request, body):
    """Compteurs anonymes des gestes du navigateur (metrics.js), {counts: {geste: nombre}} : seulement les gestes connus."""
    counts = body.get('counts') if isinstance(body, dict) else None
    for event, n in (counts.items() if isinstance(counts, dict) else []):
        if isinstance(n, int):
            metric_store.count(event, n)
    return JsonResponse({})


@api('POST')
def jserror(request, body):
    """Une erreur JavaScript du navigateur (metrics.js) : comptée par jour, message nettoyé (metrics.error_key)."""
    body = body if isinstance(body, dict) else {}
    metric_store.error(body.get('message'), body.get('source'), body.get('line'))
    return JsonResponse({})


@api('GET', 'POST', 'DELETE')
def public(request, body):
    """Lien public d'une de ses dimensions (public.py) : GET ?layer=N le rend s'il existe, POST {layer} le crée (ou rend
    celui qui existe), DELETE ?layer=N le retire : l'adresse ne mène plus nulle part."""
    number = (body or {}).get('layer') if request.method == 'POST' else request.GET.get('layer')
    try:
        number = int(number)
    except (TypeError, ValueError):
        raise ChangeError('dimension requise') from None
    if not Layer.objects.filter(user=request.user, layer_id=number).exists():
        raise NotFound('dimension introuvable')
    links = PublicLink.objects.filter(owner=request.user, layer_id=number, revoked=False)
    if request.method == 'DELETE':
        links.update(revoked=True)
    elif request.method == 'POST' and not links.exists():
        PublicLink.objects.create(owner=request.user, layer_id=number)
        metric_store.count('publish')
    link = links.first()
    return JsonResponse({'token': link.token if link else None})


@api('GET')
def room(request, body, token):
    """Un salon, vu par qui veut y entrer : son nom, son hôte ; introuvable s'il est fermé ou si l'on en est exclu."""
    found, reader = admit(token, request.user)
    if found is None:
        return JsonResponse({'error': 'salon fermé ou introuvable'}, status=404)
    mine = found.host_id == request.user.pk
    return JsonResponse({'name': found.name, 'host': display_name(found.host), 'mine': mine,
                         'visitor': visitor_of(request.user) is not None, 'reader': reader})


# Compte invité gardé : l'invité donne une adresse et un mot de passe, le même compte (ses nodes, ses dimensions)
# devient le sien. Seulement un compte invité (guestN@nodz.com), jamais un visiteur de salon ni un vrai compte.
GUEST_EMAIL = re.compile(r'^guest\d+@nodz\.com$')


@api('POST')
def claim(request, body):
    from django.contrib.auth import get_user_model, password_validation, update_session_auth_hash
    from django.core.exceptions import ValidationError
    from django.core.validators import validate_email

    from .rooms import pseudo

    user = request.user
    if settings.NODZ_PRIVATE or not GUEST_EMAIL.match(user.email or '') or visitor_of(user) is not None:
        return JsonResponse({'error': 'réservé à un compte invité'}, status=403)
    email = str(body.get('email') or '').strip().lower()
    password = str(body.get('password') or '')
    try:
        validate_email(email)
    except ValidationError:
        raise ChangeError('adresse e-mail invalide')
    if GUEST_EMAIL.match(email) or get_user_model().objects.filter(email__iexact=email).exclude(pk=user.pk).exists():
        raise ChangeError('adresse déjà utilisée')
    try:
        password_validation.validate_password(password, user)
    except ValidationError as error:
        raise ChangeError(' '.join(error.messages))
    user.email = email
    user.username = pseudo(body.get('name'), user.username)
    user.set_password(password)
    user.save(update_fields=['email', 'username', 'password'])
    update_session_auth_hash(request, user)  # la session continue avec le nouveau mot de passe
    return JsonResponse({'ok': True, 'name': user.username})


# Liens locaux des nodes (gardien/hyperlinks.js) : Nodz sur le poste ouvre un fichier ou un dossier avec l'application
# du système. Jamais en ligne : DEBUG (le mode local), une requête du poste lui-même, sans proxy ni tunnel devant.
LOOPBACK = ('127.0.0.1', '::1')
PROGRAMS = re.compile(r'\.(exe|com|bat|cmd|msi|msc|ps1|psm1|vbs|vbe|js|jse|wsf|wsh|scr|pif|cpl|hta|jar|lnk|url|reg|'
                      r'sh|bash|zsh|fish|command|tool|app|run|bin|appimage|desktop|deb|rpm|py|pyw|pl|rb)$', re.I)


def on_this_machine(request):
    return (settings.DEBUG and request.META.get('REMOTE_ADDR') in LOOPBACK
            and 'HTTP_X_FORWARDED_FOR' not in request.META and 'HTTP_CF_CONNECTING_IP' not in request.META)


def system_open(path):
    if sys.platform.startswith('win'):
        os.startfile(path)  # noqa: S606 (chemin vérifié : existe, pas un programme)
    else:
        subprocess.Popen(['open' if sys.platform == 'darwin' else 'xdg-open', path],
                         stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, start_new_session=True)


@api('POST')
def open_local(request, body):
    """Ouvre le fichier ou le dossier d'un lien local, sur le poste où Nodz tourne. Les programmes et scripts ne
    s'ouvrent pas d'un clic (un texte collé pourrait en désigner un) : 'program'."""
    if not on_this_machine(request):
        return JsonResponse({'error': 'local'}, status=403)
    raw = str(body.get('path') or '') if isinstance(body, dict) else ''
    path = os.path.realpath(os.path.expanduser(raw.strip())) if raw.strip() else ''
    if not path or not os.path.exists(path):
        return JsonResponse({'error': 'absent'}, status=404)
    executable = os.name == 'posix' and os.access(path, os.X_OK)  # un script sans extension (Linux, macOS)
    if PROGRAMS.search(path) or (os.path.isfile(path) and executable):  # .app (macOS) est un dossier qui se lance
        return JsonResponse({'error': 'program'}, status=403)
    try:
        system_open(path)
    except OSError:  # pas d'application d'ouverture sur ce système (xdg-open absent…)
        return JsonResponse({'error': 'opener'}, status=500)
    return JsonResponse({'opened': path})
