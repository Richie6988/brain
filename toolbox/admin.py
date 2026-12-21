"""Console Utilisateurs du compte administrateur (bouton « Users » du compte staff) : comptes, nodes, droit
administrateur ; onglet Usage : métriques anonymes et erreurs JavaScript (metrics.py).
"""

from django.contrib.auth import get_user_model
from django.db.models import Count
from django.http import JsonResponse

from graph.api import api
from graph.services import ChangeError
from nodzapp.models import Node

from . import metrics


class Forbidden(ChangeError):
    status = 403


class NotFound(ChangeError):
    status = 404


def staff(request):
    if not request.user.is_staff:
        raise Forbidden('réservé aux administrateurs')


def user_to_dict(u, nodes):
    return {'id': u.pk, 'email': u.email, 'username': u.username, 'country': u.country or '',
            'joined': u.date_joined.date().isoformat(), 'last_login': u.last_login.isoformat() if u.last_login else None,
            'staff': u.is_staff, 'nodes': nodes.get(u.pk, 0)}


def user_rows(ids=None):
    users = get_user_model().objects.order_by('-date_joined')
    if ids is not None:
        users = users.filter(pk__in=ids)
    nodes = dict(Node.objects.filter(archive=False).values_list('user').annotate(n=Count('id')))
    return [user_to_dict(u, nodes) for u in users]


@api('GET')
def users(request, body):
    staff(request)
    return JsonResponse({'users': user_rows(), 'me': request.user.pk})


@api('GET')
def usage(request, body):
    staff(request)
    return JsonResponse(metrics.usage())


@api('PATCH')
def user_detail(request, body, user_id):
    """Droit administrateur d'un compte (jamais le sien)."""
    staff(request)
    user = get_user_model().objects.filter(pk=user_id).first()
    if user is None:
        raise NotFound('compte introuvable')
    if 'staff' in body:
        if user.pk == request.user.pk:
            raise ChangeError('tu ne peux pas changer ton propre droit administrateur')
        user.is_staff = bool(body['staff'])
        user.save(update_fields=['is_staff'])
    return JsonResponse({'user': user_rows([user.pk])[0]})
