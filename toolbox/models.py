"""Réglages d'interface d'un compte et salons multijoueurs de /universe."""

import secrets

from django.conf import settings
from django.db import models


class Preference(models.Model):
    """Réglages d'interface d'un compte, gardés sur le serveur : dimensions épinglées, modèles personnels de la galerie."""

    owner = models.OneToOneField(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='nodz_preference')
    pinned_layers = models.JSONField(default=list, blank=True)  # numéros de dimension (layer_id), dans l'ordre d'épinglage
    gallery = models.JSONField(default=list, blank=True)  # [{id, name, nodes: [{x, y, text, color, shape, radius}], links: [[i, j]]}]


def room_token():
    return secrets.token_urlsafe(16)


class Room(models.Model):
    """Salon multijoueur : l'univers de l'hôte ouvert en direct à d'autres comptes, par un lien. Le navigateur de
    l'hôte fait autorité (il enregistre les gestes des invités dans son univers) ; le serveur relaie (rooms.py)."""

    token = models.CharField(max_length=40, unique=True, default=room_token)
    host = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='rooms')
    name = models.CharField(max_length=120, blank=True)
    closed = models.BooleanField(default=False)
    banned = models.JSONField(default=list, blank=True)  # comptes exclus par l'hôte
    created_at = models.DateTimeField(auto_now_add=True)


class Visitor(models.Model):
    """Compte jetable d'une personne entrée sans compte par le lien d'un salon (/r/<jeton>, visitors.py) : il ne voit
    que ce salon et n'écrit rien sur le serveur ; désactivé à la fermeture du salon, supprimé quand l'hôte en rouvre un."""

    user = models.OneToOneField(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='visitor')
    room = models.ForeignKey(Room, on_delete=models.CASCADE, related_name='visitors')
