"""Métriques anonymes, pour l'administrateur (onglet Usage de la console) : combien de fois par jour chaque geste
compte (nodes créés, liens, dimensions, recherches, imports, exports, salons, liens publics, Remixer, missions), et
les erreurs JavaScript des navigateurs. Rien qui désigne quelqu'un : ni compte, ni adresse IP, ni contenu ; un message
d'erreur perd ce qu'il cite (texte entre guillemets, adresses, longs nombres)."""

import re
from datetime import timedelta

from django.db import IntegrityError, transaction
from django.db.models import F
from django.utils import timezone

from .models import DailyCount, JsError

EVENTS = {'session', 'node', 'link', 'dimension', 'search', 'import', 'export', 'room', 'visit', 'publish', 'remix', 'guest',
          'mission.node', 'mission.link', 'mission.dimension', 'mission.drop', 'mission.invite', 'mission.all'}
BATCH = 500           # au plus par geste et par envoi : un navigateur ne gonfle pas les chiffres
ERRORS_PER_DAY = 200  # erreurs distinctes gardées par jour ; les suivantes ne sont plus comptées
QUOTED = re.compile(r'"[^"]*"|\'[^\']*\'|«[^»]*»|`[^`]*`')
NOISE = re.compile(r'\b[\w.+-]+@[\w-]+\.[\w.]+\b|\b\w+://\S+|\d{5,}')


def bump(model, n=1, **key):
    """Ajoute n au compteur du jour (créé au besoin, deux envois simultanés compris)."""
    key['day'] = timezone.localdate()
    for _ in range(2):
        if model.objects.filter(**key).update(count=F('count') + n):
            return
        try:
            with transaction.atomic():
                model.objects.create(count=n, **key)
            return
        except IntegrityError:  # créé entre-temps par un autre envoi : on ajoute au sien
            continue


def count(event, n=1):
    if event in EVENTS and n > 0:
        bump(DailyCount, min(int(n), BATCH), event=event)


def error_key(message, source, line):
    """« fichier.js:ligne message » : le nom du fichier seul, le message sans ce qu'il cite."""
    name = re.sub(r'[?#].*$', '', str(source or '')).rstrip('/').rsplit('/', 1)[-1][:60] or '?'
    text = NOISE.sub('…', QUOTED.sub('…', ' '.join(str(message or '').split())))
    try:
        line = int(line)
    except (TypeError, ValueError):
        line = 0
    return f'{name}:{line} {text}'[:200]


def error(message, source, line):
    key = error_key(message, source, line)
    if JsError.objects.filter(day=timezone.localdate(), key=key).exists() \
            or JsError.objects.filter(day=timezone.localdate()).count() < ERRORS_PER_DAY:
        bump(JsError, key=key)


def usage(days=14):
    """Les chiffres des `days` derniers jours, du plus récent au plus ancien, et les erreurs les plus fréquentes."""
    today = timezone.localdate()
    since = today - timedelta(days=days - 1)
    span = [(today - timedelta(days=i)).isoformat() for i in range(days)]
    events = {}
    for day, event, n in DailyCount.objects.filter(day__gte=since).values_list('day', 'event', 'count'):
        events.setdefault(event, {})[day.isoformat()] = n
    errors = {}
    for day, key, n in JsError.objects.filter(day__gte=since).values_list('day', 'key', 'count'):
        entry = errors.setdefault(key, {'key': key, 'count': 0, 'last': day.isoformat()})
        entry['count'] += n
        entry['last'] = max(entry['last'], day.isoformat())
    return {'days': span, 'events': events, 'errors': sorted(errors.values(), key=lambda e: -e['count'])[:50]}
