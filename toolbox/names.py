"""Pseudos lisibles des comptes sans nom : « Invité Renard », « Visiteur Loutre » (« Guest Fox », « Visitor Otter »)
plutôt que « Guest271 » ou « Visiteur 412 ». Le pseudo n'est pas unique (NodzUser.username ne l'est pas) : l'e-mail
reste la clé du compte."""

import secrets

ANIMALS = [('Renard', 'Fox'), ('Loutre', 'Otter'), ('Hibou', 'Owl'), ('Lynx', 'Lynx'), ('Héron', 'Heron'),
           ('Panda', 'Panda'), ('Castor', 'Beaver'), ('Faucon', 'Falcon'), ('Koala', 'Koala'), ('Dauphin', 'Dolphin'),
           ('Colibri', 'Hummingbird'), ('Écureuil', 'Squirrel'), ('Manchot', 'Penguin'), ('Lièvre', 'Hare'),
           ('Tigre', 'Tiger'), ('Corbeau', 'Raven'), ('Bison', 'Bison'), ('Gecko', 'Gecko'), ('Phoque', 'Seal'),
           ('Martinet', 'Swift')]
KINDS = {'guest': ('Invité', 'Guest'), 'visitor': ('Visiteur', 'Visitor')}


def english_request(request):
    return not request.headers.get('Accept-Language', 'fr').lower().startswith('fr')


def friendly(kind, english=False):
    word = KINDS[kind][1 if english else 0]
    animal = secrets.choice(ANIMALS)[1 if english else 0]
    return f'{word} {animal}'
