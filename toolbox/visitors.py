"""Visiteurs d'un salon : le lien /r/<jeton> ouvre le salon à quelqu'un sans compte. La porte (GET) montre le salon et
un bouton ; entrer (POST, jamais un simple aperçu de lien) crée un compte jetable lié au salon (Visitor), le connecte et
le mène au salon. Un visiteur ne voit que ce salon et n'écrit rien sur le serveur (VisitorGate). À la fermeture du salon
son compte est désactivé, puis supprimé quand l'hôte ouvre un nouveau salon."""

import secrets

from django.contrib.auth import get_user_model, login, logout
from django.http import HttpResponseForbidden, HttpResponseNotFound
from django.shortcuts import redirect, render
from django.urls import reverse

from nodzapp.models import Layer, Param

from .models import Room, Visitor

READ = {'GET', 'HEAD', 'OPTIONS'}
READ_POST = {'/loading/', '/logout/'}  # lectures de Nodz faites en POST (sa propre dimension vide), et la sortie


def visitor_of(user):
    return getattr(user, 'visitor', None) if user.is_authenticated else None


def door(request, token):
    room = Room.objects.filter(token=token, closed=False).select_related('host').first()
    if room is None:
        return HttpResponseNotFound('Salon fermé ou introuvable. / Room closed or not found.', content_type='text/plain; charset=utf-8')
    target = f"{reverse('universe')}?room={token}"
    visitor = visitor_of(request.user)
    if request.user.is_authenticated and (visitor is None or visitor.room_id == room.pk):
        return redirect(target)
    if request.method != 'POST':
        from .rooms import display_name
        english = not request.headers.get('Accept-Language', 'fr').lower().startswith('fr')
        return render(request, 'toolbox/door.html', {'room': room, 'host': display_name(room.host), 'english': english})
    if visitor:
        logout(request)
    user = get_user_model().objects.create_user(email=f'visiteur-{secrets.token_hex(8)}@visiteur.nodz',
                                                username=f'Visiteur {100 + secrets.randbelow(900)}')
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
