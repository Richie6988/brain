"""Salons multijoueur (room.js) : un relais WebSocket par salon. Le serveur n'écrit rien dans les univers : le
navigateur de l'hôte applique et enregistre les gestes des invités. Il vérifie l'accès (compte connecté, salon ouvert,
pas exclu), signe chaque message de l'identité de son auteur (jamais celle qu'il prétend) et réserve à l'hôte l'état
de l'univers, l'exclusion, le rassemblement et la fermeture. Entré par le lien de lecture, on ne fait que se montrer (READER). Chacun choisit son pseudo et son avatar (au branchement, puis par « profile ») :
le serveur nettoie le pseudo, n'accepte qu'un avatar de la liste, et garde seul l'identifiant et la marque d'hôte.
"""

import re
from urllib.parse import parse_qs

from channels.db import database_sync_to_async
from channels.generic.websocket import AsyncJsonWebsocketConsumer

from nodzapp.models import Node

from . import comments, visitors
from .models import NodeTrace, Room, Visitor

RELAYED = {'hello', 'state', 'save', 'delete', 'type', 'cursor', 'view', 'kick', 'close', 'profile', 'gather', 'comment'}
HOST_ONLY = {'state', 'kick', 'close', 'gather'}
READER = {'hello', 'cursor', 'view', 'profile'}  # entré par le lien de lecture : il se montre, il ne change rien


AVATARS = {'fox', 'owl', 'cat', 'bot', 'star', 'leaf', 'wave', 'flame'}  # dessinés par room.js
NAME = 24


def display_name(user):
    return (user.username or user.email.split('@')[0])[:40]


def pseudo(value, fallback):
    """Pseudo choisi : sans caractère de contrôle, espaces resserrés, NAME caractères au plus ; vide, celui du compte."""
    text = ' '.join(re.sub(r'[\x00-\x1f\x7f]', '', str(value or '')).split())[:NAME]
    return text or fallback


def avatar(value):
    return value if value in AVATARS else None


def admit(token, user):
    """Le salon de ce lien s'il accueille ce compte (ouvert, pas exclu ; un visiteur : le sien) : (salon, lecture seule)."""
    room, reader = Room.opened(token)
    if room is None or (room.host_id != user.pk and user.pk in room.banned):
        return None, False
    guest_of = Visitor.objects.filter(user=user).values_list('room_id', flat=True).first()
    if guest_of not in (None, room.pk):  # un visiteur : son salon seulement
        return None, False
    return room, reader and room.host_id != user.pk


enter = database_sync_to_async(admit)


@database_sync_to_async
def ban(room_id, user_id):
    room = Room.objects.get(pk=room_id)
    if user_id not in room.banned:
        room.banned = [*room.banned, user_id]
        room.save(update_fields=['banned'])


shut = database_sync_to_async(visitors.shut)


@database_sync_to_async
def trace(owner, user, name, host, kind, data):
    """Qui a fait quoi : les nodes d'une sauvegarde ou d'une suppression relayée, au nom signé de leur auteur. Une
    suppression d'un node verrouillé par un autre que l'hôte n'est pas tracée : l'hôte la refuse (room.js)."""
    numbers = {int(d['id']) for d in data if isinstance(d, dict) and str(d.get('id', '')).isdigit()} if isinstance(data, list) else set()
    if not numbers:
        return
    if kind == 'delete':
        kept = set() if host else set(Node.objects.filter(user_id=owner, node_id__in=numbers, lock=True).values_list('node_id', flat=True))
        rows = [(n, NodeTrace.Kind.DELETE) for n in numbers - kept]
    else:
        known = set(Node.objects.filter(user_id=owner, node_id__in=numbers).values_list('node_id', flat=True))
        known |= set(NodeTrace.objects.filter(owner_id=owner, node_id__in=numbers).values_list('node_id', flat=True))
        rows = [(n, NodeTrace.Kind.SAVE if n in known else NodeTrace.Kind.CREATE) for n in numbers]
    NodeTrace.objects.bulk_create([NodeTrace(owner_id=owner, node_id=n, author=user, author_name=name, kind=k) for n, k in rows])


@database_sync_to_async
def comment(room_id, user, name, node, text):
    """Un commentaire dans l'univers de l'hôte, au nom signé de son auteur : ce qu'en reçoit le salon, ou None."""
    written = comments.write(Room.objects.get(pk=room_id).host, node, user, name, text)
    return written and comments.described(written)


class RoomConsumer(AsyncJsonWebsocketConsumer):
    async def connect(self):
        user = self.scope.get('user')
        self.group = None
        if not user or not user.is_authenticated:
            return await self.close(code=4401)
        room, self.reader = await enter(self.scope['url_route']['kwargs']['token'], user)
        if room is None:
            return await self.close(code=4403)
        self.room_id, self.owner, self.host = room.pk, room.host_id, room.host_id == user.pk
        chosen = parse_qs(self.scope.get('query_string', b'').decode())
        self.who = {'id': user.pk, 'name': pseudo((chosen.get('name') or [''])[0], display_name(user)), 'host': self.host,
                    'avatar': avatar((chosen.get('avatar') or [''])[0]), 'reader': self.reader}
        self.group = f'room_{room.pk}'
        await self.channel_layer.group_add(self.group, self.channel_name)
        await self.accept()
        await self.send_json({'t': 'welcome', 'me': self.who, 'room': {'name': room.name, 'host': display_name(room.host)}})
        await self.share({'t': 'join'})

    async def disconnect(self, code):
        if self.group:
            await self.share({'t': 'leave'})
            await self.channel_layer.group_discard(self.group, self.channel_name)

    async def receive_json(self, content, **kwargs):
        kind = content.get('t') if isinstance(content, dict) else None
        if kind not in RELAYED or (kind in HOST_ONLY and not self.host) or (self.reader and kind not in READER):
            return
        if kind == 'kick':
            if not isinstance(content.get('user'), int) or content['user'] == self.who['id']:
                return
            await ban(self.room_id, content['user'])
        elif kind in ('save', 'delete') and 'to' not in content:  # un renvoi ciblé de l'hôte n'est pas un geste
            await trace(self.owner, self.scope['user'], self.who['name'], self.host, kind, content.get('data'))
        elif kind == 'close':
            await shut(self.room_id)
        elif kind == 'comment':  # enregistré ici, puis le salon reçoit le commentaire tel qu'écrit (texte nettoyé)
            written = await comment(self.room_id, self.scope['user'], self.who['name'], content.get('node'), content.get('text'))
            if written is None:
                return
            content = {'t': 'comment', 'comment': written}
            await self.send_json({**content, 'from': self.who})  # son auteur aussi : il l'affiche avec son numéro
        elif kind == 'profile':  # nouveau pseudo ou avatar : la signature suit, le message ne porte rien d'autre
            self.who = {**self.who, 'name': pseudo(content.get('name'), self.who['name']), 'avatar': avatar(content.get('avatar'))}
            content = {'t': 'profile'}
        await self.share(content)

    async def share(self, content):
        await self.channel_layer.group_send(self.group, {'type': 'relay', 'sender': self.channel_name,
                                                         'message': {**content, 'from': self.who}})

    async def relay(self, event):
        message = event['message']
        if event['sender'] == self.channel_name or message.get('to') not in (None, self.who['id']):
            return
        await self.send_json(message)
        excluded = message['t'] == 'kick' and message.get('user') == self.who['id']
        if not self.host and (excluded or message['t'] == 'close'):
            await self.close(code=4403)
