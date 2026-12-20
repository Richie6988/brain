"""Langue d'un compte côté serveur : celle choisie dans Nodz (NodzUser.language), le français sinon. say() rend le
texte de la langue du compte ; english() pour les branches plus longues (e-mails) ; error() traduit un message d'erreur."""

import re


def lang(user):
    return 'en' if getattr(user, 'language', '') == 'en' else 'fr'


def english(user):
    return lang(user) == 'en'


def say(user, fr, en, **values):
    return (en if english(user) else fr).format(**values)


# Messages d'erreur du serveur rendus à la page (réponses JSON « error ») : le français reste le texte
# des exceptions, un compte en anglais reçoit sa traduction. Motif (le message entier) → gabarit anglais.
ERRORS = [(re.compile(f'^{fr}$', re.S), en) for fr, en in [
    (r"pinned : liste de numéros de dimension", 'pinned: list of dimension numbers'),
    (r"nom du modèle requis", 'template name required'),
    (r"visiteur : lecture seule", 'visitor: read only'),
    (r"de 1 à (?P<n>\d+) nodes", 'from 1 to {n} nodes'),
    (r"node : x et y requis", 'node: x and y required'),
    (r"(?P<n>\d+) modèles au plus : retires-en un", '{n} templates at most: remove one'),
    (r"classeur requis \(10 Mo au plus\)", 'workbook required (10 MB at most)'),
    (r"classeur illisible : (?P<e>.+)", 'unreadable workbook: {e}'),
    (r"fichier XMind requis \(20 Mo au plus\)", 'XMind file required (20 MB at most)'),
    (r"fichier XMind illisible : (?P<e>.+)", 'unreadable XMind file: {e}'),
    (r"node document introuvable", 'document node not found'),
    (r"document illisible : (?P<e>.+)", 'unreadable document: {e}'),
    (r"salon fermé ou introuvable", 'room closed or not found'),
    (r"fichier introuvable", 'file not found'),
    (r"méthode non autorisée", 'method not allowed'),
    (r"JSON invalide", 'invalid JSON'),
    (r"date illisible : (?P<d>.+?) \(attendu AAAA-MM-JJ HH:MM\)", 'unreadable date: {d} (expected YYYY-MM-DD HH:MM)'),
    (r"node inconnu : (?P<r>.+)", 'unknown node: {r}'),
    (r"node introuvable : (?P<r>.+)", 'node not found: {r}'),
    (r"Parrainage refusé", 'Referral refused'),
    (r"réservé à un compte invité", 'guest accounts only'),
    (r"adresse e-mail invalide", 'invalid e-mail address'),
    (r"adresse déjà utilisée", 'address already in use'),
]]


def error(user, message):
    """Le message d'erreur dans la langue du compte (tel quel s'il n'est pas dans la table)."""
    if not english(user) or not isinstance(message, str):
        return message
    for pattern, en in ERRORS:
        match = pattern.match(message)
        if match:
            return en.format(**match.groupdict())
    return message
