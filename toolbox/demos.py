"""Univers de démonstration : des univers prêts à visiter, posés dans le compte en nouvelles dimensions reliées par des
portails. « Découvrir Nodz » apprend les gestes en les décrivant là où on les essaie ; les autres sont des points de
départ par usage (roman, projet, cours, monde de jeu), à remplir. Rangés dans la galerie de modèles et proposés à
l'accueil d'un univers vide.

Chaque dimension : un node central (carré) et ses branches en étoile, chaque branche avec ses idées plus loin. Une
branche `to` est un portail vers le node central d'une autre dimension de l'univers (champ quantum de Nodz, des deux
côtés). Les textes sont en français et en anglais (langue de l'interface).
"""

import json
import math
import re

from django.db import transaction
from django.db.models import Max

from nodzapp.models import Layer, Link, Node, Param


def T(fr, en):
    return {'fr': fr, 'en': en}


def B(text, kids=(), to=None):
    """Branche : son texte, ses idées, et la dimension où mène son portail."""
    return {'text': text, 'kids': list(kids), 'to': to}


PORTAL = T('<br><i>portail : clique sur sa porte ronde</i>', '<br><i>portal: click its round door</i>')

DEMOS = [
    {'key': 'discover', 'name': T('Découvrir Nodz', 'Discover Nodz'),
     'hint': T('les gestes, appris en visitant', 'the gestures, learned by visiting'),
     'dimensions': [
         {'name': T('Découvrir Nodz', 'Discover Nodz'),
          'hub': T('<b>Bienvenue dans Nodz</b><br>Chaque idée est un node. Cet univers se visite : suis les liens.',
                   '<b>Welcome to Nodz</b><br>Every idea is a node. This universe is made to be visited: follow the links.'),
          'branches': [
              B(T('<b>Créer</b><br>Double-clic dans le vide : un node naît sous le pointeur. La touche Espace en crée un au centre.',
                  '<b>Create</b><br>Double-click empty space: a node appears under the pointer. The Space key creates one at the center.'),
                [T('Essaie ici, dans le vide', 'Try it here, in the empty space')]),
              B(T('<b>Écrire</b><br>Un clic au centre d\'un node pour écrire dedans ; un clic sur sa couronne le sélectionne, la glisser le déplace. Échap rend le texte, le node reste sélectionné.',
                  '<b>Write</b><br>One click in the center of a node to write in it; a click on its ring selects it, dragging the ring moves it. Esc leaves the text, the node stays selected.'),
                [T('Écris ici', 'Write here')]),
              B(T('<b>Relier</b><br>Tiens un node contre un autre une demi-seconde : au relâcher, ils sont reliés.',
                  '<b>Link</b><br>Hold a node against another for half a second: on release, they are linked.'),
                [T('Relie-moi', 'Link me'), T('à moi', 'to me')]),
              B(T('<b>Voyager</b><br>Un clic sur un lien t\'emmène à l\'autre bout. Tab ou 0 : vue d\'ensemble, puis retour. Alt + flèche : le node relié dans cette direction.',
                  '<b>Travel</b><br>A click on a link takes you to the other end. Tab or 0: overview, then back. Alt + arrow: the linked node in that direction.')),
              B(T('<b>Les dimensions</b><br>L\'anneau vivant autour de ce node signale un portail vers une autre dimension : sa porte ronde, en haut à droite, y mène.',
                  '<b>Dimensions</b><br>The living ring around this node marks a portal to another dimension: its round door, at the top right, leads there.'), to=1),
              B(T('<b>Hyperspace</b><br>Le cube en haut à droite montre toutes tes dimensions côte à côte.',
                  '<b>Hyperspace</b><br>The cube at the top right shows all your dimensions side by side.')),
              B(T('<b>Modèles</b><br>La galerie du dock range des schémas prêts à remplir, et ces univers de démonstration.',
                  '<b>Templates</b><br>The gallery in the dock holds ready-to-fill schemas, and these demo universes.')),
          ]},
         {'name': T('Découvrir · Dimensions', 'Discover · Dimensions'),
          'hub': T('<b>Une dimension</b><br>C\'est un univers à part, avec ses propres nodes. Clique sur la porte de ce node pour revenir.',
                   '<b>A dimension</b><br>It is a universe of its own, with its own nodes. Click this node\'s door to go back.'),
          'branches': [
              B(T('<b>Ouvrir un portail</b><br>Sélectionne un node et appuie sur Entrée : il part détailler sa propre dimension.',
                  '<b>Open a portal</b><br>Select a node and press Enter: it goes on to detail its own dimension.')),
              B(T('<b>Liste des dimensions</b><br>La touche Maj les liste ; tu peux les chercher et les épingler.',
                  '<b>List of dimensions</b><br>The Shift key lists them; you can search and pin them.')),
              B(T('<b>Ranger</b><br>Branche, dans la barre d\'un node, range sa branche en arbre ou la replie.',
                  '<b>Tidy</b><br>Branch, in a node\'s toolbar, tidies its branch into a tree or folds it.')),
              B(T('<b>Plus loin</b>', '<b>Further</b>'), to=2),
          ]},
         {'name': T('Découvrir · Plus loin', 'Discover · Further'),
          'hub': T('<b>Plus loin</b><br>Clique sur la porte de ce node pour revenir.', '<b>Further</b><br>Click this node\'s door to go back.'),
          'branches': [
              B(T('<b>Importer / Exporter</b><br>Markdown, OPML, FreeMind, XMind, CSV, Excel, PDF : bouton du dock.',
                  '<b>Import / Export</b><br>Markdown, OPML, FreeMind, XMind, CSV, Excel, PDF: dock button.')),
              B(T('<b>Inviter</b><br>Ta dimension s\'ouvre en salon, par un lien : gestes et curseurs en direct.',
                  '<b>Invite</b><br>Your dimension opens as a room, through a link: live gestures and cursors.')),
              B(T('<b>Rappels</b><br>Un compte à rebours sur un node, et la cloche du dock les liste.',
                  '<b>Reminders</b><br>A countdown on a node, and the dock bell lists them.')),
              B(T('<b>Visite</b><br>De grosses flèches autour d\'un node : une par lien, un clic pour y glisser.',
                  '<b>Tour</b><br>Big arrows around a node: one per link, a click to glide there.')),
              B(T('<b>Guide</b><br>La touche ? ouvre tous les gestes et raccourcis.',
                  '<b>Guide</b><br>The ? key opens every gesture and shortcut.')),
          ]},
     ]},

    {'key': 'novel', 'name': T('Écrire un roman', 'Write a novel'),
     'hint': T('intrigue, personnages, monde', 'plot, characters, world'),
     'dimensions': [
         {'name': T('Roman · Intrigue', 'Novel · Plot'),
          'hub': T('<b>Mon roman</b><br>Titre provisoire', '<b>My novel</b><br>Working title'),
          'branches': [
              B(T('<b>Acte I</b><br>La rencontre', '<b>Act I</b><br>The meeting'), [T('Scène d\'ouverture', 'Opening scene'), T('L\'élément déclencheur', 'The inciting incident')]),
              B(T('<b>Acte II</b><br>La crise', '<b>Act II</b><br>The crisis'), [T('Les obstacles', 'Obstacles'), T('Le point de non-retour', 'The point of no return')]),
              B(T('<b>Acte III</b><br>Le dénouement', '<b>Act III</b><br>The resolution'), [T('Le climax', 'The climax'), T('La fin', 'The ending')]),
              B(T('<b>Thème</b><br>Ce que l\'histoire dit', '<b>Theme</b><br>What the story says')),
              B(T('<b>Personnages</b>', '<b>Characters</b>'), to=1),
              B(T('<b>Le monde</b>', '<b>The world</b>'), to=2),
          ]},
         {'name': T('Roman · Personnages', 'Novel · Characters'),
          'hub': T('<b>Personnages</b>', '<b>Characters</b>'),
          'branches': [
              B(T('<b>Héroïne</b><br>Ce qu\'elle veut, ce qui l\'en empêche', '<b>Heroine</b><br>What she wants, what stops her'), [T('Son passé', 'Her past'), T('Sa faille', 'Her flaw')]),
              B(T('<b>Antagoniste</b><br>Sa raison d\'agir', '<b>Antagonist</b><br>Their reason to act'), [T('Ses moyens', 'Their means')]),
              B(T('<b>Mentor</b>', '<b>Mentor</b>')),
              B(T('<b>Allié</b>', '<b>Ally</b>')),
          ]},
         {'name': T('Roman · Monde', 'Novel · World'),
          'hub': T('<b>Le monde</b>', '<b>The world</b>'),
          'branches': [
              B(T('<b>Lieux</b>', '<b>Places</b>'), [T('La ville', 'The city'), T('La maison', 'The house')]),
              B(T('<b>Époque</b>', '<b>Era</b>')),
              B(T('<b>Règles du monde</b>', '<b>Rules of the world</b>')),
              B(T('<b>Ambiance</b><br>Sons, couleurs, odeurs', '<b>Mood</b><br>Sounds, colors, smells')),
          ]},
     ]},

    {'key': 'project', 'name': T('Lancer un projet', 'Launch a project'),
     'hint': T('vision, plan, idées', 'vision, plan, ideas'),
     'dimensions': [
         {'name': T('Projet · Vision', 'Project · Vision'),
          'hub': T('<b>Mon projet</b><br>En une phrase', '<b>My project</b><br>In one sentence'),
          'branches': [
              B(T('<b>Pour qui ?</b>', '<b>For whom?</b>'), [T('Premier public', 'First audience')]),
              B(T('<b>Pourquoi maintenant ?</b>', '<b>Why now?</b>')),
              B(T('<b>La réussite, c\'est…</b>', '<b>Success means…</b>'), [T('Un chiffre', 'A number'), T('Une date', 'A date')]),
              B(T('<b>Risques</b>', '<b>Risks</b>'), [T('Temps', 'Time'), T('Argent', 'Money')]),
              B(T('<b>Plan</b>', '<b>Plan</b>'), to=1),
              B(T('<b>Idées</b>', '<b>Ideas</b>'), to=2),
          ]},
         {'name': T('Projet · Plan', 'Project · Plan'),
          'hub': T('<b>Plan</b>', '<b>Plan</b>'),
          'branches': [
              B(T('<b>À faire</b>', '<b>To do</b>'), [T('Tâche', 'Task'), T('Tâche', 'Task'), T('Tâche', 'Task')]),
              B(T('<b>En cours</b>', '<b>In progress</b>'), [T('Tâche', 'Task')]),
              B(T('<b>Fait</b>', '<b>Done</b>'), [T('Tâche', 'Task')]),
          ]},
         {'name': T('Projet · Idées', 'Project · Ideas'),
          'hub': T('<b>Idées en vrac</b>', '<b>Loose ideas</b>'),
          'branches': [B(T('Idée', 'Idea')) for _ in range(5)],
          },
     ]},

    {'key': 'course', 'name': T('Réviser un cours', 'Study a course'),
     'hint': T('sommaire, notions, questions', 'outline, key ideas, questions'),
     'dimensions': [
         {'name': T('Cours · Sommaire', 'Course · Outline'),
          'hub': T('<b>Mon cours</b>', '<b>My course</b>'),
          'branches': [
              B(T('<b>Chapitre 1</b>', '<b>Chapter 1</b>'), [T('Partie', 'Part'), T('Partie', 'Part')]),
              B(T('<b>Chapitre 2</b>', '<b>Chapter 2</b>'), [T('Partie', 'Part'), T('Partie', 'Part')]),
              B(T('<b>Chapitre 3</b>', '<b>Chapter 3</b>'), [T('Partie', 'Part')]),
              B(T('<b>Notions clés</b>', '<b>Key ideas</b>'), to=1),
              B(T('<b>Je me teste</b>', '<b>Test myself</b>'), to=2),
          ]},
         {'name': T('Cours · Notions', 'Course · Key ideas'),
          'hub': T('<b>Notions clés</b>', '<b>Key ideas</b>'),
          'branches': [
              B(T('<b>Définition</b>', '<b>Definition</b>')),
              B(T('<b>Exemple</b>', '<b>Example</b>')),
              B(T('<b>Contre-exemple</b>', '<b>Counterexample</b>')),
              B(T('<b>À retenir</b>', '<b>To remember</b>')),
          ]},
         {'name': T('Cours · Questions', 'Course · Questions'),
          'hub': T('<b>Je me teste</b>', '<b>Test myself</b>'),
          'branches': [B(T(f'<b>Question {k} ?</b>', f'<b>Question {k}?</b>'), [T('Réponse', 'Answer')]) for k in (1, 2, 3)],
          },
     ]},

    {'key': 'game', 'name': T('Créer un monde de jeu', 'Build a game world'),
     'hint': T('régions, factions, quêtes', 'regions, factions, quests'),
     'dimensions': [
         {'name': T('Jeu · Monde', 'Game · World'),
          'hub': T('<b>Le monde</b>', '<b>The world</b>'),
          'branches': [
              B(T('<b>Royaume du Nord</b>', '<b>Northern Kingdom</b>'), [T('Forteresse', 'Fortress')]),
              B(T('<b>Désert de cendres</b>', '<b>Ash Desert</b>'), [T('Ruines', 'Ruins')]),
              B(T('<b>Archipel</b>', '<b>Archipelago</b>'), [T('Port franc', 'Free port')]),
              B(T('<b>Capitale</b>', '<b>Capital</b>')),
              B(T('<b>Factions</b>', '<b>Factions</b>'), to=1),
              B(T('<b>Quêtes</b>', '<b>Quests</b>'), to=2),
          ]},
         {'name': T('Jeu · Factions', 'Game · Factions'),
          'hub': T('<b>Factions</b>', '<b>Factions</b>'),
          'branches': [
              B(T('<b>La Couronne</b>', '<b>The Crown</b>'), [T('Ce qu\'elle veut', 'What it wants')]),
              B(T('<b>Les Rebelles</b>', '<b>The Rebels</b>'), [T('Ce qu\'ils veulent', 'What they want')]),
              B(T('<b>La Guilde des marchands</b>', '<b>The Merchants\' Guild</b>')),
              B(T('<b>Le Culte</b>', '<b>The Cult</b>')),
          ]},
         {'name': T('Jeu · Quêtes', 'Game · Quests'),
          'hub': T('<b>Quêtes</b>', '<b>Quests</b>'),
          'branches': [
              B(T('<b>Quête principale</b>', '<b>Main quest</b>'), [T('Acte 1', 'Act 1'), T('Acte 2', 'Act 2'), T('Combat final', 'Final battle')]),
              B(T('<b>Quête secondaire</b>', '<b>Side quest</b>'), [T('Récompense', 'Reward')]),
              B(T('<b>Quête secondaire</b>', '<b>Side quest</b>'), [T('Récompense', 'Reward')]),
          ]},
     ]},

    {'key': 'meeting', 'name': T('Réunion et rétrospective', 'Meeting and retrospective'),
     'hint': T('ordre du jour, décisions, actions', 'agenda, decisions, actions'),
     'dimensions': [
         {'name': T('Réunion · Ordre du jour', 'Meeting · Agenda'),
          'hub': T('<b>Réunion du …</b><br>Objectif en une phrase', '<b>Meeting of …</b><br>Goal in one sentence'),
          'branches': [
              B(T('<b>Point 1</b>', '<b>Item 1</b>'), [T('Qui présente', 'Who presents'), T('Durée', 'Time')]),
              B(T('<b>Point 2</b>', '<b>Item 2</b>'), [T('Qui présente', 'Who presents')]),
              B(T('<b>Point 3</b>', '<b>Item 3</b>')),
              B(T('<b>Décisions</b>', '<b>Decisions</b>'), [T('Décision', 'Decision'), T('Décision', 'Decision')]),
              B(T('<b>Actions</b><br>Qui fait quoi, pour quand', '<b>Actions</b><br>Who does what, by when'), [T('Action · nom · date', 'Action · name · date')]),
              B(T('<b>Rétrospective</b>', '<b>Retrospective</b>'), to=1),
          ]},
         {'name': T('Réunion · Rétrospective', 'Meeting · Retrospective'),
          'hub': T('<b>Rétrospective</b><br>Un node par idée, le vote du salon les classe', '<b>Retrospective</b><br>One node per idea, the room vote ranks them'),
          'branches': [
              B(T('<b>Ce qui a marché</b>', '<b>What went well</b>'), [T('Idée', 'Idea'), T('Idée', 'Idea')]),
              B(T('<b>Ce qui a coincé</b>', '<b>What got stuck</b>'), [T('Idée', 'Idea'), T('Idée', 'Idea')]),
              B(T('<b>À essayer</b>', '<b>To try</b>'), [T('Idée', 'Idea')]),
              B(T('<b>Merci à…</b>', '<b>Thanks to…</b>')),
          ]},
     ]},

    {'key': 'thesis', 'name': T('Écrire une thèse ou un mémoire', 'Write a thesis'),
     'hint': T('question, plan, sources, calendrier', 'question, outline, sources, schedule'),
     'dimensions': [
         {'name': T('Thèse · Problématique', 'Thesis · Question'),
          'hub': T('<b>Ma problématique</b><br>La question, en une phrase', '<b>My research question</b><br>In one sentence'),
          'branches': [
              B(T('<b>Hypothèses</b>', '<b>Hypotheses</b>'), [T('Hypothèse 1', 'Hypothesis 1'), T('Hypothèse 2', 'Hypothesis 2')]),
              B(T('<b>État de l\'art</b>', '<b>State of the art</b>'), [T('Courant', 'School of thought'), T('Courant', 'School of thought')]),
              B(T('<b>Méthode</b>', '<b>Method</b>'), [T('Terrain ou corpus', 'Field or corpus')]),
              B(T('<b>Plan</b>', '<b>Outline</b>'), to=1),
              B(T('<b>Sources</b>', '<b>Sources</b>'), to=2),
              B(T('<b>Calendrier</b>', '<b>Schedule</b>'), [T('Rendu du plan', 'Outline due'), T('Premier jet', 'First draft'), T('Soutenance', 'Defense')]),
          ]},
         {'name': T('Thèse · Plan', 'Thesis · Outline'),
          'hub': T('<b>Plan</b>', '<b>Outline</b>'),
          'branches': [
              B(T('<b>Introduction</b>', '<b>Introduction</b>')),
              B(T('<b>Partie I</b>', '<b>Part I</b>'), [T('Chapitre', 'Chapter'), T('Chapitre', 'Chapter')]),
              B(T('<b>Partie II</b>', '<b>Part II</b>'), [T('Chapitre', 'Chapter'), T('Chapitre', 'Chapter')]),
              B(T('<b>Conclusion</b>', '<b>Conclusion</b>')),
          ]},
         {'name': T('Thèse · Sources', 'Thesis · Sources'),
          'hub': T('<b>Sources</b><br>Dépose ici articles et PDF : la recherche lit leur texte', '<b>Sources</b><br>Drop papers and PDFs here: search reads their text'),
          'branches': [
              B(T('<b>Articles</b>', '<b>Papers</b>'), [T('Auteur, année', 'Author, year')]),
              B(T('<b>Livres</b>', '<b>Books</b>'), [T('Auteur, année', 'Author, year')]),
              B(T('<b>Données</b>', '<b>Data</b>')),
              B(T('<b>Citations à garder</b>', '<b>Quotes to keep</b>')),
          ]},
     ]},

    {'key': 'watch', 'name': T('Faire de la veille', 'Keep a watch'),
     'hint': T('sujets, sources, signaux, synthèse', 'topics, sources, signals, summary'),
     'dimensions': [
         {'name': T('Veille · Sujets', 'Watch · Topics'),
          'hub': T('<b>Ma veille</b><br>Ce que je surveille, et pourquoi', '<b>My watch</b><br>What I follow, and why'),
          'branches': [
              B(T('<b>Sujet 1</b>', '<b>Topic 1</b>'), [T('Signal', 'Signal'), T('Signal', 'Signal')]),
              B(T('<b>Sujet 2</b>', '<b>Topic 2</b>'), [T('Signal', 'Signal')]),
              B(T('<b>Sujet 3</b>', '<b>Topic 3</b>'), [T('Signal', 'Signal')]),
              B(T('<b>Sources</b>', '<b>Sources</b>'), to=1),
              B(T('<b>Synthèse du mois</b>', '<b>Monthly summary</b>'), [T('Ce qui change', 'What is changing'), T('Ce que j\'en fais', 'What I do about it')]),
          ]},
         {'name': T('Veille · Sources', 'Watch · Sources'),
          'hub': T('<b>Sources</b><br>Colle une adresse sur la toile : elle devient un node', '<b>Sources</b><br>Paste an address on the canvas: it becomes a node'),
          'branches': [
              B(T('<b>Sites et blogs</b>', '<b>Sites and blogs</b>')),
              B(T('<b>Lettres d\'information</b>', '<b>Newsletters</b>')),
              B(T('<b>Personnes à suivre</b>', '<b>People to follow</b>')),
              B(T('<b>Rapports</b>', '<b>Reports</b>')),
          ]},
     ]},
]

BY_KEY = {demo['key']: demo for demo in DEMOS}
COLORS = ('#b89af2', '#1E90FF', '#33FF99')  # node central, branches, idées
PORTAL_COLOR = '#FFB84D'
BRANCH_RING, KID_RING, KID_SPREAD = 660, 1180, 0.26
TILT = 0.15  # un lien pile horizontal ou vertical perd son dégradé dans Nodz : l'étoile tourne à peine
NBSP = {' :': '\u00a0:', ' ?': '\u00a0?', ' ;': '\u00a0;', ' !': '\u00a0!'}


def pick(text, lang):
    """Le texte dans la langue voulue ; en français, une espace insécable avant : ? ; ! (jamais en début de ligne)."""
    if lang == 'en':
        return text['en']
    french = text['fr']
    for plain, joined in NBSP.items():
        french = french.replace(plain, joined)
    return french


def size(text):
    """Rayon de départ selon la longueur du texte (Nodz agrandit ensuite un node dont le texte déborde)."""
    letters = len(re.sub(r'<[^>]+>', '', text))
    return float(min(170, max(80, 55 + letters * 1.1)))


def layout(dimension, lang):
    """Nodes (texte, x, y, couleur, forme, rayon, portail) et liens (indices) d'une dimension, en étoile."""
    hub = pick(dimension['hub'], lang)
    nodes = [{'text': hub, 'x': 0.0, 'y': 0.0, 'color': COLORS[0], 'shape': 'square', 'radius': max(130.0, size(hub)), 'to': None}]
    links = []
    branches = dimension['branches']
    for k, branch in enumerate(branches):
        angle = math.pi / 2 + TILT - 2 * math.pi * k / len(branches)
        text = pick(branch['text'], lang) + (pick(PORTAL, lang) if branch['to'] is not None else '')
        at = len(nodes)
        nodes.append({'text': text, 'x': round(BRANCH_RING * math.cos(angle), 1), 'y': round(BRANCH_RING * math.sin(angle), 1),
                      'color': PORTAL_COLOR if branch['to'] is not None else COLORS[1], 'shape': 'circle', 'radius': size(text),
                      'to': branch['to']})
        links.append((0, at))
        for j, kid in enumerate(branch['kids']):
            a = angle + (j - (len(branch['kids']) - 1) / 2) * KID_SPREAD
            kid_text = pick(kid, lang)
            nodes.append({'text': kid_text, 'x': round(KID_RING * math.cos(a), 1), 'y': round(KID_RING * math.sin(a), 1),
                          'color': COLORS[2], 'shape': 'circle', 'radius': size(kid_text), 'to': None})
            links.append((at, len(nodes) - 1))
    return nodes, links


def catalogue(lang):
    """Les univers pour la galerie et l'accueil : nom, indication, nombre de dimensions, aperçu de la première."""
    items = []
    for demo in DEMOS:
        nodes, links = layout(demo['dimensions'][0], lang)
        items.append({'key': demo['key'], 'name': pick(demo['name'], lang), 'hint': pick(demo['hint'], lang),
                      'dimensions': len(demo['dimensions']),
                      'preview': {'nodes': [{k: n[k] for k in ('x', 'y', 'color', 'shape', 'radius')} for n in nodes],
                                  'links': [list(pair) for pair in links]}})
    return items


def free_numbers(user):
    """Les réglages du compte, puis les premiers numéros libres de node, de lien et de dimension."""
    param, _ = Param.objects.get_or_create(user=user)
    return (param,
            max(Node.objects.filter(user=user).aggregate(m=Max('node_id'))['m'] or 0, param.nodecounter) + 1,
            max(Link.objects.filter(user=user).aggregate(m=Max('link_id'))['m'] or 0, param.linkcounter) + 1,
            max(Layer.objects.filter(user=user).aggregate(m=Max('layer_id'))['m'] or 0, param.layercounter) + 1)


@transaction.atomic
def plant(user, key, lang):
    """Pose l'univers `key` dans le compte : une nouvelle dimension par dimension de l'univers, après les existantes,
    puis la vue y entre (Param.layer). Rend le numéro de la première dimension."""
    demo = BY_KEY[key]
    param, next_node, next_link, next_layer = free_numbers(user)

    planned = []  # par dimension : (Layer, nodes, liens, numéros des nodes)
    for dimension in demo['dimensions']:
        layer = Layer.objects.create(user=user, layer_id=next_layer, layer_name=pick(dimension['name'], lang))
        next_layer += 1
        nodes, links = layout(dimension, lang)
        ids = list(range(next_node, next_node + len(nodes)))
        next_node += len(nodes)
        planned.append((layer, nodes, links, ids))

    rows, link_rows = [], []
    for layer, nodes, links, ids in planned:
        own_links = {i: [] for i in range(len(nodes))}
        neighbours = {i: [] for i in range(len(nodes))}
        for a, b in links:
            link_rows.append(Link(user=user, link_id=next_link, linkA=f'N-{ids[a]}', linkB=f'N-{ids[b]}', layer=layer))
            for end, other in ((a, b), (b, a)):
                own_links[end].append(f'L-{next_link}')
                neighbours[end].append(f'N-{ids[other]}')
            next_link += 1
        for i, n in enumerate(nodes):
            quantum = []
            if n['to'] is not None:  # portail vers le node central de la dimension `to`
                quantum = [{'node': f"N-{planned[n['to']][3][0]}", 'layer': str(planned[n['to']][0].layer_id)}]
            rows.append(Node(user=user, node_id=ids[i], layer=layer, x_coordinate=n['x'], y_coordinate=n['y'], type='text',
                             color=n['color'], shape=n['shape'], radius=n['radius'], text_content=n['text'],
                             links=json.dumps(own_links[i]), siblings=json.dumps(neighbours[i]), quantum=json.dumps(quantum),
                             canvas_content='[]', image_content='', file_name='', notification=''))
    # L'autre bout de chaque portail : le node central de la dimension d'arrivée pointe vers la branche de départ.
    by_id = {row.node_id: row for row in rows}
    for layer, nodes, links, ids in planned:
        for i, n in enumerate(nodes):
            if n['to'] is not None:
                hub = by_id[planned[n['to']][3][0]]
                hub.quantum = json.dumps([{'node': f'N-{ids[i]}', 'layer': str(layer.layer_id)}])
    Node.objects.bulk_create(rows)
    Link.objects.bulk_create(link_rows)
    first = planned[0][0].layer_id
    Param.objects.filter(pk=param.pk).update(layer=first, nodecounter=next_node - 1, linkcounter=next_link - 1, layercounter=next_layer - 1)
    return first
