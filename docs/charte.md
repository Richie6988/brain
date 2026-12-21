# Charte graphique de Nodz

Une page pour tout ce qui touche au chrome de Nodz : dock, panneaux, messages, fenêtres. Le canevas (nodes, liens,
zoom) suit ses propres règles. Les valeurs vivent dans `nodzapp/static/css/tokens.css` : une couleur, une durée ou un
niveau d'empilement nouveaux y entrent d'abord, sous un nom de rôle.

## Rôles de couleur

| Rôle | Jeton | Usage |
| --- | --- | --- |
| Fond | `--nz-bg` | Nuit `#050c17`, Ardoise `#1e2633`, Clair `#f4efe6` |
| Surface | `--nz-card`, `--nz-glass`, `--nz-glass-strong` | panneaux, dock, messages : verre sombre (papier en Clair) |
| Liseré | `--nz-card-line`, `--nz-line` | bord des panneaux ; séparateurs |
| Texte | `--nz-text`, `--nz-text-soft`, `--nz-muted`, `--nz-subtle` | du plus fort au plus discret ; `--nz-subtle` reste à 4,5:1 au moins |
| Accent | `--nz-lilac`, `--nz-violet` | titres de panneau, liserés, segment choisi |
| Action principale | `--nz-gradient` | un bouton par vue au plus ; texte blanc (5,6:1) |
| Créer, réussir, en direct | `--nz-positive` | vert : jamais pour une action ordinaire |
| Sélection | `--nz-select` | jaune, réservé aux nodes sélectionnés |
| Danger | `--nz-danger` | supprimer, erreur |
| Focus | `--nz-focus` | anneau `:focus-visible`, 2 px |
| Désactivé | `--nz-disabled` | opacité 0,45, jamais une autre couleur |

Les trois thèmes (Nuit, Ardoise, Clair) redéfinissent les mêmes rôles : une règle n'écrit jamais une couleur
propre à un thème, elle prend le rôle.

## Typographie

- Cascadia Code (`--font-mono`) : titres, chiffres, raccourcis, dock, messages.
- Inter (`--font-ui`) : paragraphes des panneaux, en 13 px.
- 11 px au plus petit. Pas de texte en image.

## Échelle

- Espacements : 4, 8, 12, 16, 24 px.
- Rayons : 8 px (boutons, champs), 12 px (cartes, boutons larges), 16 px (panneaux), 18 px (messages).
- Cibles : 32 px au moins à la souris ; 44 px en `pointer: coarse`.
- Bouton fermer : `.nz-x`, 32 px, en haut à droite de l'en-tête.
- Attrape d'un node : `KNOB_ROOM` (40 px de demi-taille à l'écran) ; en dessous, pas de poignée de taille, et les
  légendes et likes passent en version lointaine.

## Empilement

Du canevas vers l'humain, jamais un nombre en dur :
`--z-overlay` 30, `--z-hud` 35, `--z-nodebar` 40, `--z-panel` 50, `--z-dock` 70, `--z-modal` 80, `--z-toast` 90,
`--z-tooltip` 100.

## Mouvement

- Trois durées : `--dur-1` 0,12 s (réponse d'un bouton), `--dur-2` 0,2 s (couleur, survol), `--dur-3` 0,35 s
  (ouverture, déplacement).
- Deux courbes : `--ease-out` partout ; `--ease-spring` seulement pour une apparition (panneau, message).
- Survol d'un bouton : 1 px de levée et une lueur, rien de plus. Le cube Hyperspace ne tourne qu'au survol.
- `prefers-reduced-motion` : les animations d'apparition sont coupées.
- La navigation (molette, glissé, Tab, flèches) ne prend jamais de retard pour une animation.

## Composants

- Panneau : classe `.nz-panel` (surface `--nz-card`, liseré, rayon 16, ombre, en-tête au titre mono lilas, bouton
  `.nz-x`, corps en Inter 13). Sous 600 px, il devient une feuille du bas, au-dessus du dock.
- Message : `say(texte, genre)` dans `#gardien-toast`, en haut ; genres `guide`, `notice`, `error`, `agent`. Une
  action dans un message prend `.gt-act`.
- Icônes du dock : `mask-image` et `currentColor`, pour suivre le thème sans fichier par état.
- Le dock ne s'élargit jamais : un bouton de plus va dans le menu Plus.

## À faire

- Prendre un rôle, pas une valeur.
- Vérifier le contraste dans les trois thèmes (4,5:1 pour le texte, 3:1 pour une forme).
- Écrire chaque texte en français et en anglais (`locales/`), avec le vocabulaire du lexique : node, lien,
  dimension, portail, Hyperspace, salon.
- Donner un nom accessible à chaque bouton sans texte (`aria-label`).

## À éviter

- Emoji dans le chrome ; `alert`, `confirm` ou `prompt` natifs.
- Tiret cadratin dans les textes.
- `!important` sans raison écrite à côté.
- Une deuxième action principale dans la même vue.
- Du vert pour autre chose que créer, réussir ou le direct ; du jaune pour autre chose que la sélection.
