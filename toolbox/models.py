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
    l'hôte fait autorité (il enregistre les gestes des invités dans son univers) ; le serveur relaie (rooms.py).
    Deux liens : token pour éditer, view_token pour regarder seulement."""

    token = models.CharField(max_length=40, unique=True, default=room_token)
    view_token = models.CharField(max_length=40, unique=True, default=room_token)  # le lien en lecture seule
    host = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='rooms')
    name = models.CharField(max_length=120, blank=True)
    closed = models.BooleanField(default=False)
    banned = models.JSONField(default=list, blank=True)  # comptes exclus par l'hôte
    created_at = models.DateTimeField(auto_now_add=True)

    @classmethod
    def opened(cls, token):
        """Le salon ouvert d'un lien, et s'il n'y donne que la lecture : (salon, lecture), (None, False) sinon."""
        room = cls.objects.filter(models.Q(token=token) | models.Q(view_token=token), closed=False).select_related('host').first()
        return room, room is not None and room.view_token == token


class Visitor(models.Model):
    """Compte jetable d'une personne entrée sans compte par le lien d'un salon (/r/<jeton>, visitors.py) : il ne voit
    que ce salon et n'écrit rien sur le serveur ; désactivé à la fermeture du salon, supprimé quand l'hôte en rouvre un."""

    user = models.OneToOneField(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='visitor')
    room = models.ForeignKey(Room, on_delete=models.CASCADE, related_name='visitors')


class NodeTrace(models.Model):
    """Qui a fait quoi dans un salon : chaque node créé, modifié ou supprimé, au nom signé de son auteur (rooms.py).
    La visite en tire le dernier auteur d'un node, le panneau du salon la liste « Activité »."""

    class Kind(models.TextChoices):
        CREATE = 'create'
        SAVE = 'save'
        DELETE = 'delete'

    owner = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='node_traces')
    node_id = models.PositiveIntegerField()
    author = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name='+')
    author_name = models.CharField(max_length=40)
    kind = models.CharField(max_length=10, choices=Kind.choices)
    at = models.DateTimeField(auto_now_add=True)

    class Meta:
        indexes = [models.Index(fields=['owner', 'node_id']), models.Index(fields=['owner', 'at'])]


def public_token():
    return secrets.token_urlsafe(32)


class PublicLink(models.Model):
    """Lien public d'une dimension (/p/<jeton>, public.py) : tout le monde la lit, sans compte ; Remixer la copie dans
    son propre compte. Retiré (revoked), le lien ne mène plus nulle part ; republier en donne un nouveau."""

    owner = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='public_links')
    layer_id = models.PositiveIntegerField()  # numéro de la dimension chez l'auteur (Layer.layer_id)
    token = models.CharField(max_length=64, unique=True, default=public_token)
    created_at = models.DateTimeField(auto_now_add=True)
    revoked = models.BooleanField(default=False)

    class Meta:
        indexes = [models.Index(fields=['owner', 'layer_id'])]

    @classmethod
    def opened(cls, token):
        return cls.objects.filter(token=token, revoked=False).select_related('owner').first()


class DailyCount(models.Model):
    """Compteur anonyme d'un geste, par jour (metrics.py) : ni compte, ni adresse, ni contenu."""

    day = models.DateField()
    event = models.CharField(max_length=40)
    count = models.PositiveIntegerField(default=0)

    class Meta:
        constraints = [models.UniqueConstraint(fields=['day', 'event'], name='daily_count_once')]


class JsError(models.Model):
    """Erreur JavaScript du navigateur, par jour (metrics.py) : « fichier:ligne message », message sans ce qu'il cite."""

    day = models.DateField()
    key = models.CharField(max_length=200)
    count = models.PositiveIntegerField(default=0)

    class Meta:
        constraints = [models.UniqueConstraint(fields=['day', 'key'], name='js_error_once')]
