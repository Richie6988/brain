"""Commentaires des nodes (comments.js) : un fil par node, dans l'univers de son propriétaire. Hors salon, le
propriétaire écrit par l'API ; dans un salon, chacun écrit par le relais (rooms.py), qui signe l'auteur, et lit par
l'API avec le jeton du salon. Texte brut, nettoyé ici, jamais rendu en HTML par la page."""

import re

from django.db.models import Count, Q
from django.http import JsonResponse

from graph.api import api
from graph.services import ChangeError

from .models import Comment

LONGEST = 1000
MENTION = re.compile(r'@([\w.-]{1,24})')


class NotFound(ChangeError):
    status = 404


def note(text):
    """Texte d'un commentaire : sans caractère de contrôle (retours à la ligne gardés), LONGEST caractères au plus."""
    return re.sub(r'[\x00-\x09\x0b-\x1f\x7f]', '', str(text or '')).strip()[:LONGEST]


def node_number(ref):
    ref = str(ref or '')
    return int(ref[2:]) if ref.startswith('N-') and ref[2:].isdigit() else None


def write(owner, node, author, name, text):
    """Le commentaire enregistré, ou None si le node ou le texte manque."""
    number, text = node_number(node), note(text)
    if number is None or not text:
        return None
    return Comment.objects.create(owner=owner, node_id=number, author=author, author_name=name[:40], text=text,
                                  mentions=sorted(set(MENTION.findall(text))))


def described(comment, me=None):
    return {'id': comment.pk, 'node': f'N-{comment.node_id}', 'author': comment.author_name, 'author_id': comment.author_id,
            'text': comment.text, 'mentions': comment.mentions, 'created': comment.created.isoformat(),
            'mine': me is not None and me.pk in (comment.author_id, comment.owner_id)}


def owner_of(request):
    """L'univers lu : le sien, ou, avec ?room=<jeton>, celui de l'hôte d'un salon où l'on est admis."""
    from .rooms import admit  # rooms.py écrit aussi les commentaires : import au besoin, sans cycle
    token = request.GET.get('room')
    if not token:
        return request.user
    room, _ = admit(token, request.user)
    if room is None:
        raise NotFound('salon fermé ou introuvable')
    return room.host


@api('GET', 'POST', 'DELETE')
def comments(request, body):
    """GET ?node=N-x : le fil du node ; sans node : le nombre de commentaires de chaque node. POST {node, text} : écrire
    dans son univers. DELETE ?id= : effacer un commentaire de son univers, ou le sien."""
    if request.method == 'POST':
        from .rooms import display_name
        comment = write(request.user, body.get('node'), request.user, display_name(request.user), body.get('text'))
        if comment is None:
            raise ChangeError('commentaire : node et texte requis')
        return JsonResponse({'comment': described(comment, request.user)})
    if request.method == 'DELETE':
        number = request.GET.get('id', '')
        if not number.isdigit():
            raise ChangeError('commentaire : id requis')
        Comment.objects.filter(Q(owner=request.user) | Q(author=request.user), pk=int(number)).delete()
        return JsonResponse({'ok': True})
    owner = owner_of(request)
    number = node_number(request.GET.get('node'))
    if number is not None:
        return JsonResponse({'comments': [described(c, request.user) for c in Comment.objects.filter(owner=owner, node_id=number)]})
    counts = Comment.objects.filter(owner=owner).values('node_id').annotate(n=Count('pk'))
    return JsonResponse({'counts': {f"N-{row['node_id']}": row['n'] for row in counts}})
