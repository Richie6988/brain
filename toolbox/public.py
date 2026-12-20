"""Lien public d'une dimension. /p/<jeton> la montre à tout le monde, sans compte et en lecture seule : une page à part
(public.html, public.js), qui ne touche ni à l'univers de l'auteur ni à ses autres dimensions. Remixer (POST
/p/<jeton>/remix) en pose une copie dans son propre compte, en nouvelle dimension ; sans compte, un compte invité est
créé. Le texte venu de l'auteur passe par sanitize.clean, une image n'est gardée qu'en data:image, un lien retiré
donne 404 ; rien ne s'écrit chez l'auteur."""

import json
import re

from django.conf import settings
from django.db import transaction
from django.http import Http404
from django.shortcuts import redirect, render
from django.urls import reverse
from django.views.decorators.http import require_GET, require_POST

from nodzapp.models import Layer, Link, Node, Param

from . import metrics
from .demos import free_numbers
from .models import PublicLink
from .names import english_request
from .rooms import display_name
from .sanitize import clean
from .visitors import visitor_of

IMAGE = re.compile(r'^data:image/(png|jpe?g|gif|webp);base64,[A-Za-z0-9+/=\s]+$')
COLOR = re.compile(r'^(#[0-9a-fA-F]{3,8}|rgba?\([\d.,\s%]+\))$')
REF = re.compile(r'^N-(\d+)$')


def shared(token):
    """Le lien ouvert et sa dimension ; 404 sinon (retiré, inconnu, dimension supprimée)."""
    link = PublicLink.opened(token)
    layer = link and Layer.objects.filter(user=link.owner, layer_id=link.layer_id).first()
    if layer is None:
        raise Http404('Lien retiré ou introuvable.')
    return link, layer


def sketch(value):
    """Les traits d'un dessin, seulement de forme valide (comme parseSketch de canvas.js)."""
    try:
        ops = json.loads(value or '[]')
    except ValueError:
        return []
    point = lambda p: isinstance(p, dict) and all(isinstance(p.get(k), (int, float)) for k in ('x', 'y'))
    return [op for op in ops if isinstance(op, dict) and (
        (op.get('type') == 'path' and isinstance(op.get('points'), list) and op['points'] and all(map(point, op['points'])))
        or (op.get('type') == 'circle' and isinstance(op.get('center'), list) and op['center'] and point(op['center'][0])
            and isinstance(op.get('radius'), (int, float))))] if isinstance(ops, list) else []


def contents(layer):
    """Nodes et liens de la dimension, nettoyés : ce que la page montre et ce que Remixer copie."""
    nodes = list(Node.objects.filter(user=layer.user, layer=layer, archive=False).order_by('node_id'))
    present = {node.node_id for node in nodes}
    pairs = []
    for a, b in Link.objects.filter(user=layer.user, layer=layer, archive=False).values_list('linkA', 'linkB'):
        ends = REF.match(a or ''), REF.match(b or '')
        if all(ends) and {int(ends[0][1]), int(ends[1][1])} <= present:
            pairs.append((int(ends[0][1]), int(ends[1][1])))
    return nodes, pairs


def shown(node):
    image = str(node.image_content or '')
    return {'id': node.node_id, 'x': node.x_coordinate, 'y': node.y_coordinate, 'r': node.radius or 60, 'ratio': node.ratio,
            'shape': node.shape if node.shape in ('circle', 'square', 'none') else 'circle',
            'color': node.color if COLOR.match(node.color or '') else '#33FF99', 'type': node.type,
            'text': clean(node.text_content), 'image': image if IMAGE.match(image) else '', 'file': node.file_name or ''}


@require_GET
def page(request, token):
    link, layer = shared(token)
    nodes, pairs = contents(layer)
    response = render(request, 'toolbox/public.html', {
        'name': layer.layer_name, 'author': display_name(link.owner), 'token': token, 'english': english_request(request),
        'remix': visitor_of(request.user) is None and (request.user.is_authenticated or not settings.NODZ_PRIVATE),
        'data': {'nodes': [shown(node) for node in nodes], 'links': pairs}})
    # Le contenu vient d'un autre compte : rien d'exécutable, aucune ressource hors du site, jamais dans un cadre.
    response['Content-Security-Policy'] = ("default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; "
                                           "script-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'")
    response['X-Robots-Tag'] = 'noindex'
    return response


@require_POST
def remix(request, token):
    _, layer = shared(token)
    if visitor_of(request.user) or (not request.user.is_authenticated and settings.NODZ_PRIVATE):
        raise Http404('Remixer demande un compte.')
    if not request.user.is_authenticated:
        from nodzapp.views import create_guest

        create_guest(request)
    copy(request.user, layer)
    metrics.count('remix')
    return redirect(reverse('universe'))


@transaction.atomic
def copy(user, layer):
    """Pose la dimension dans le compte de `user`, après ses dimensions, et y place sa vue (Param.layer). Les fichiers
    sont partagés par référence (jamais supprimés par Nodz) ; rappels, likes, verrous et portails ne suivent pas."""
    nodes, pairs = contents(layer)
    param, next_node, next_link, next_layer = free_numbers(user)
    mine = Layer.objects.create(user=user, layer_id=next_layer, layer_name=layer.layer_name)
    ids = {node.node_id: next_node + i for i, node in enumerate(nodes)}
    own_links = {i: [] for i in ids.values()}
    neighbours = {i: [] for i in ids.values()}
    rows = []
    for k, (a, b) in enumerate(pairs):
        number = next_link + k
        rows.append(Link(user=user, link_id=number, linkA=f'N-{ids[a]}', linkB=f'N-{ids[b]}', layer=mine))
        for end, other in ((ids[a], ids[b]), (ids[b], ids[a])):
            own_links[end].append(f'L-{number}')
            neighbours[end].append(f'N-{other}')
    image = lambda node: str(node.image_content or '') if IMAGE.match(str(node.image_content or '')) else ''
    Node.objects.bulk_create([Node(
        user=user, node_id=ids[node.node_id], layer=mine, x_coordinate=node.x_coordinate, y_coordinate=node.y_coordinate,
        rank=node.rank, type=node.type, color=node.color if COLOR.match(node.color or '') else '#33FF99',
        shape=node.shape if node.shape in ('circle', 'square', 'none') else 'circle', radius=node.radius, ratio=node.ratio,
        links=json.dumps(own_links[ids[node.node_id]]), siblings=json.dumps(neighbours[ids[node.node_id]]), quantum='[]',
        text_content=clean(node.text_content), image_content=image(node), canvas_content=json.dumps(sketch(node.canvas_content)),
        file_name=node.file_name or '', file=node.file.name if node.file else None,
        preview=node.preview.name if node.preview else None, file_text_content=node.file_text_content or '', notification='',
    ) for node in nodes])
    Link.objects.bulk_create(rows)
    Param.objects.filter(pk=param.pk).update(layer=mine.layer_id, nodecounter=next_node + len(nodes) - 1,
                                             linkcounter=next_link + len(pairs) - 1, layercounter=mine.layer_id)
    return mine.layer_id
