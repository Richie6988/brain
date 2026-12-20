"""Visiteurs d'un salon : le lien /r/<jeton> ouvre le salon à quelqu'un sans compte. La porte (GET) montre le salon et
un bouton ; entrer (POST, jamais un simple aperçu de lien) crée un compte jetable lié au salon (Visitor), le connecte et
le mène au salon. Un visiteur ne voit que ce salon et n'écrit rien sur le serveur (VisitorGate). À la fermeture du salon
son compte est désactivé, puis supprimé quand l'hôte ouvre un nouveau salon."""

import re
import secrets

from django.conf import settings

from django.contrib.auth import get_user_model, login, logout
from django.http import HttpResponse, HttpResponseForbidden, HttpResponseNotFound
from django.shortcuts import redirect, render
from django.urls import reverse

from nodzapp.models import Layer, Param

from .models import PublicLink, Room, Visitor
from .names import english_request, friendly

READ = {'GET', 'HEAD', 'OPTIONS'}
READ_POST = {'/loading/', '/logout/'}  # lectures de Nodz faites en POST (sa propre dimension vide), et la sortie
DOOR = re.compile(r'^/r/([^/]+)$')
PUBLIC = re.compile(r'^/p/([^/]+)$')  # lien public d'une dimension (public.py) : sa page, jamais Remixer


def visitor_of(user):
    return getattr(user, 'visitor', None) if user.is_authenticated else None


def door(request, token):
    room, reader = Room.opened(token)
    if room is None:
        return HttpResponseNotFound('Salon fermé ou introuvable. / Room closed or not found.', content_type='text/plain; charset=utf-8')
    target = f"{reverse('universe')}?room={token}"
    visitor = visitor_of(request.user)
    if request.user.is_authenticated and (visitor is None or visitor.room_id == room.pk):
        return redirect(target)
    if request.method != 'POST':
        from .rooms import display_name
        return render(request, 'toolbox/door.html', {'room': room, 'host': display_name(room.host), 'english': english_request(request), 'reader': reader})
    if visitor:
        logout(request)
    user = get_user_model().objects.create_user(email=f'visiteur-{secrets.token_hex(8)}@visiteur.nodz',
                                                username=friendly('visitor', english_request(request)))
    Param.objects.create(user=user)
    Layer.objects.create(user=user, layer_id=1, layer_name='Home')
    Visitor.objects.create(user=user, room=room)
    login(request, user, backend='django.contrib.auth.backends.ModelBackend')
    return redirect(target)


def shut(room):
    """Ferme le salon ; ses visiteurs perdent aussitôt leur session (compte inactif)."""
    Room.objects.filter(pk=room).update(closed=True)
    get_user_model().objects.filter(visitor__room_id=room).update(is_active=False)


def sweep(host):
    """À l'ouverture d'un salon : les comptes visiteurs des salons fermés de cet hôte disparaissent."""
    get_user_model().objects.filter(visitor__room__host=host, visitor__room__closed=True).delete()


class VisitorGate:
    """Un visiteur lit (page, statiques, salon) mais n'écrit rien ; l'administration lui est fermée."""

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        if visitor_of(request.user) and (request.path_info.startswith('/admin/')
                                         or (request.method not in READ and request.path_info not in READ_POST)):
            return HttpResponseForbidden('{"error": "visiteur : lecture seule"}', content_type='application/json')
        return self.get_response(request)


class TunnelGate:
    """Nodz local ouvert au web (deploy/share.sh, NODZ_SHARE) : une requête venue du tunnel (Cf-Connecting-Ip ou
    X-Forwarded-For) n'atteint que la porte d'un salon ouvert ou la page d'un lien public, puis, en visiteur, la page et
    ses lectures. Le reste : 404 en texte simple. Ses erreurs ne sont jamais les pages détaillées de DEBUG (Nodz local
    tourne en DEBUG)."""

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        if not settings.NODZ_SHARE or not ('HTTP_CF_CONNECTING_IP' in request.META or 'HTTP_X_FORWARDED_FOR' in request.META):
            return self.get_response(request)
        if not self.allowed(request):
            return HttpResponse('Introuvable. / Not found.', status=404, content_type='text/plain; charset=utf-8')
        response = self.get_response(request)
        if response.status_code >= 400 and response.get('Content-Type', '').startswith('text/html'):
            return HttpResponse(f'Erreur {response.status_code}.', status=response.status_code, content_type='text/plain; charset=utf-8')
        return response

    @staticmethod
    def allowed(request):
        path = request.path_info
        door = DOOR.match(path)
        if door:
            return Room.opened(door.group(1))[0] is not None
        shared = PUBLIC.match(path)
        if shared:
            return request.method in READ and PublicLink.opened(shared.group(1)) is not None
        if path.startswith('/static/'):
            return True
        return visitor_of(request.user) is not None and (
            path in ('/', '/universe') or path in READ_POST or (path.startswith('/api/v1/') and request.method in READ))

