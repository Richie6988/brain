# Changelog

## Rectangles de texte : la bonne taille au chargement

- Un rectangle de texte hors de l'écran (caché par le dispatcher) pouvait être redimensionné, par exemple à l'arrivée
  d'une police : la hauteur de son texte se lisait alors 0 et il devenait une fine barre, jusqu'au survol. Il garde
  désormais sa hauteur et la relit quand il réapparaît, avec les autres nodes du même passage (une seule mise en page).

## Import : plusieurs dimensions et leurs portails

- Un CSV ou un JSON au format de Nodz peut porter une colonne `dimension` :
  - la première dimension se pose dans la dimension ouverte, qui en prend le nom si elle est vide ;
  - chaque autre dimension est créée à son nom ;
  - un lien entre deux nodes de dimensions différentes devient un portail.
- Chaque dimension est enregistrée d'un bloc, après le chargement de ses images et l'envoi de ses documents. La vue
  revient ensuite dans la dimension de départ, portails compris.

## Import : images, documents, dessins et code

- Un CSV ou un JSON au format de l'export de Nodz redonne maintenant chaque type de node, pas seulement le texte :
  - `image` et `file` : la colonne `contenu` porte le fichier (adresse `data:` ou `http(s)`), nommé par `fichier`.
    Le node devient l'image ou le document (PDF, Word, PowerPoint, Excel, vidéo, 3D) comme s'il avait été choisi.
  - `canvas` : `contenu` est le dessin.
  - `code` : le texte est le code, `langage` son langage ; le node prend la taille de son code et une page HTML
    s'affiche telle qu'écrite.
  - Un contenu illisible laisse un node de texte, et un message le signale.
- L'export CSV écrit aussi l'image, le dessin et le langage du code. Le fichier d'un document reste sur le serveur.
- dropin.js et ide.js partagent le geste « donner un fichier au node » et la mise en forme d'un node de code.

## Couleur du texte sur un node vide : la bonne teinte

- Un node vide prenait un bleu nuit quelle que soit la teinte cliquée : la couleur était posée en
  `<font color="hsl(…)">`, que l'attribut `color` ne comprend pas. Elle passe désormais en `#rrggbb`, pour un node
  vide comme pour un texte sélectionné.
- L'anneau est dessiné degré par degré en secteurs centrés sur leur teinte : la teinte lue au clic est celle affichée
  sous le pointeur (environ 3° d'écart avant).

## Styles de texte sans espace insécable

- Gras, italique, souligné, taille, smiley : avec un simple curseur, plus d'espace insécable insérée pour porter le
  style. Le style vaut pour la frappe qui suit ; abandonné (clic ailleurs), il ne laisse plus `<i>&nbsp;</i>` dans le
  texte, et un smiley n'est plus suivi d'une espace.
- `restoreSelection` ne remet la sélection que si elle a bougé : la remettre effaçait le style choisi pour la frappe.

## Nouvelle dimension : les étincelles, puis son nom au centre

- Entrée sur un node (et Changer de dimension, Nouvelle dimension) : les étincelles du passage partent d'abord, puis
  une fenêtre au centre propose le nom de la dimension (le texte du node emporté) avec un bouton Valider. Entrée
  valide, Échap garde le nom proposé. Le nom ne se saisit plus dans la liste des dimensions, qui reste fermée.
- La fenêtre attend la fin du geste : le node emporté par le portail est collé avant que les étincelles ne referment
  le passage.

## Hyperspace : portail entre deux nodes

- Ctrl + clic (Cmd sur Mac) choisit un node de l'hyperspace, en pointillés ; un second en fait une paire. Une barre
  au-dessus du dock propose « Relier par un portail » quand les deux sont dans des dimensions différentes, et dit
  pourquoi sinon (même dimension, déjà reliés). Échap ou × annule le choix.
- Route `toolbox/portal` : chaque node gagne une entrée de portail vers l'autre, sans doublon ; même dimension, node
  inconnu ou deux fois le même sont refusés. La dimension ouverte est relue en sortant, son portail s'y voit.
- Rappel : glisser un node vers une autre colonne le change déjà de dimension, ses liens devenant des portails.
- Guide : une ligne Hyperspace.

## Forme des nouveaux nodes, dans le dock

- Un bouton Forme, à côté du style des liens, choisit la forme des prochains nodes : cercle, carré ou sans contour.
  Un clic passe à la suivante ; le choix est gardé par navigateur. Il vaut pour les nodes créés d'un geste
  (double-clic, Espace, enfant, palette) ; un node chargé, collé ou posé par la galerie ou un import garde sa forme.
- Le dock garde sa largeur : « Nouvelle origine ici », réglage rare, rejoint le menu Plus.
- Guide : la ligne Forme dans Créer.

## Nom du document dans le node

- Le nom du fichier d'un node document passe dans le node, contre son bord bas, dans l'espace que l'aperçu laisse
  libre. Sur un cercle, sa largeur se limite à la corde à cette hauteur.
- Sa taille suit celle du node à l'écran (12 px au plus) : au dézoom il rapetisse avec le node au lieu de garder sa
  taille et de déborder. Sous 6 px, illisible, il se cache.

## Roue chromatique : la couleur du point cliqué, un anneau plus large

- Texte et dessin : la couleur appliquée est exactement celle de l'anneau au point cliqué. La roue gardait la
  saturation et la luminosité de sa couleur de départ, d'où un ton plus terne que celui montré.
- L'anneau va jusqu'au bord du node et fait un quart de son rayon (12 px au moins), au lieu de 13 px. Tout ce qui est
  dessiné se clique : le quart extérieur de l'ancien anneau débordait de la zone testée et ne répondait pas.

## Likes : un par personne, retirable

- Le like se comporte comme un vote : un clic droit sur le node le donne (le node tourne, les cœurs éclatent), un
  second clic droit le retire. La pastille aussi est un bouton : un clic retire le like.
- La pastille n'affiche plus de nombre pour un seul like ; elle ne le montre que pour les anciens univers qui en
  comptent plusieurs.
- Le Profil passe au niveau des fenêtres (`--z-modal`) : les pastilles ne le recouvrent plus. Elles restent sous la
  barre du node et les panneaux, et suivent le node à chaque image, poignée de taille comprise.

## Deux erreurs de la console

- « quantumData[0] is undefined » (4D.js) : Suppr ou Retour arrière, après qu'une dimension s'est rechargée sous un
  portail survolé (dépôt depuis l'hyperspace), visait un node sans portail. L'écouteur s'en va désormais sans rien
  faire.
- « gradient is null » (keyEvents.js) : basculer l'affichage des liens recolorait aussi un lien dont le dégradé ou un
  node venait de disparaître. Il est ignoré.

## Panneau de visite épuré

- Plus de redites : le node courant n'est plus répété en pastille dans le chemin, « Ici » devient « Visite · dimension »,
  la pastille de couleur laisse place à un liseré au bord du titre, l'auteur et la date passent en texte simple.
- Le chemin n'apparaît qu'à partir de deux pas (liens soulignés à la couleur de chaque node, séparés par ›, ⟿ au
  passage d'un portail) ; le bouton Retour n'est montré que s'il sert ; la fermeture est le × commun des panneaux.
- Pour un invité, le bandeau « Garder mon univers » s'efface pendant la visite au lieu de recouvrir le panneau.

## Couleur du texte sur un node vide

- Choisir une couleur sans texte sélectionné (node neuf, simple curseur) insérait une espace pour porter la couleur ;
  sous Firefox, le texte tapé ensuite restait à côté, sans la couleur. Plus rien n'est inséré : le texte tapé ensuite
  prend la couleur. Fermer la roue sans choisir ne laisse plus d'espace non plus.

## Couronne de sélection : même épaisseur sur un grand node

- La couronne qui sélectionne un node faisait 30 % de son rayon : sur un grand node, un anneau énorme. Son épaisseur
  plafonne désormais à celle d'un node normal (30 unités) ; les nodes de taille courante ne changent pas.
- Un node de texte ne se saisit plus que par sa couronne : son centre, même vide, est à l'écriture (un clic y écrit,
  un glisser le déplace toujours). Images, documents et dessins se saisissent partout hors de leur contenu, comme
  avant.

## Roue des couleurs calée sur le node

- La roue des couleurs restait à la taille et à la place du node à son ouverture : si le node grandissait ensuite
  (texte, taille), elle était plus petite et décalée vers le haut à gauche. Elle suit désormais son cercle.

## Galerie : le modèle se place à la main

- Un modèle de la galerie (ou de Mes modèles) ne se construit plus d'office au centre : il suit la souris en filigrane
  (nodes en pointillés, liens), un clic le pose là, Échap ou le clic droit l'abandonnent. La molette zoome toujours
  le canevas pour choisir l'endroit ; la caméra recule d'abord si le modèle ne tient pas à l'écran.

## Sélection multiple : la barre près du centre

- Après Ctrl+A ou un lasso, la barre des nodes se pose sur le node sélectionné le plus proche du centre de l'écran,
  et non plus sur le dernier de la liste, souvent dans un coin ou hors champ.

## Menu Plus : toute la ligne cliquable

- Son, Effets sonores, Thème, Plein écran : un clic n'importe où sur la ligne agit, plus seulement sur l'icône ou le
  libellé.

## Export PDF : texte complet et lisible

- Le texte d'un node n'est plus coupé en haut ni décalé d'une ligne : il est centré en CSS sur le canevas, et la
  capture mesurait sa boîte sans ce centrage. Il est désormais capturé dans le flux, et l'image garde la taille du
  rendu, sans étirement.
- La page du PDF est blanche : le texte prend les couleurs du thème clair, comme les dessins, au lieu du blanc du
  thème sombre.
- Le nom d'un fichier n'est plus coupé au milieu (« presentation.pp / tx ») ; l'icône d'un lien ne sort plus en carré.

## Portail en porte des étoiles

- Le portail n'est plus un anneau ondulé : c'est une porte des étoiles autour du node. Anneau sombre bordé de lilas,
  couronne intérieure graduée qui tourne lentement, huit chevrons lumineux et un horizon bleu qui scintille entre
  l'anneau et le node. La porte, pastille en haut à gauche, tient la place du neuvième chevron ; à son survol, les
  chevrons s'allument l'un après l'autre, comme une composition. Elle était en haut à droite, sous la pastille des
  likes et celle des branches repliées : ce coin leur reste.
- Toujours sobre : les animations ne tournent que sur les portails affichés, un seul filtre lumineux par porte. Thème
  clair : anneau pâle, chevrons bleu foncé.

## Type du node visible pendant l'écriture

- Un node neuf naît texte et s'ouvre en écriture : la barre d'écriture commence désormais par le bouton Type (Texte,
  Image, Document, 3D, Vidéo, Dessin, Code), pour en changer tout de suite, sans Échap ni sélection.

## Salon : icônes refaites, panneau fermé d'un clic dehors

- Le panneau du salon se referme quand on clique en dehors, comme Export et Filtres.
- Avatars redessinés en deux tons (forme teintée, yeux pleins), plus grands dans le choix ; le bouton du dock prend un
  groupe au lieu du symbole de partage ; icônes sur Copier le lien, Minuteur et Vote.

## 3D : rendus Maillage et Fil de fer lisibles

- Le rendu Arêtes ne montrait que les arêtes vives (plus de 25°) : rien sur un STL lisse. Il devient Maillage :
  facettes à plat et chaque triangle tracé par-dessus.
- Fil de fer : les triangles seuls, à la couleur du modèle.
- Sur un modèle dense, les traits suivent la place de chaque triangle à l'écran : nets en zoomant, effacés de loin
  (200 000 triangles faisaient une tache noire ou pleine). Le fil de fer prend alors un air de radiographie.
- Le bouton Rendu de la barre du node dit le rendu en cours (« Rendu : Maillage (clic : le suivant) »).

## Correctif : légendes des documents au chargement

- Au chargement, un node document caché (filtré, ou pas encore affiché) faisait planter la boucle des légendes
  (« shape.getBoundingClientRect is not a function ») : plus aucun nom de fichier ne suivait les nodes ensuite.

## Charte graphique

- docs/charte.md : une page pour le chrome de Nodz (rôles de couleur, typographie, échelle, empilement, mouvement,
  composants, à faire et à éviter), qui renvoie aux jetons de tokens.css.

## Hyperspace proposé à la 2e dimension et en fin de démo

- Quand l'univers compte sa deuxième dimension, un message propose « Voir mes dimensions en 3D », qui ouvre
  l'Hyperspace. Une seule fois.
- La démo « Découvrir Nodz » finit dans l'Hyperspace : en arrivant dans sa dernière dimension, la même proposition
  paraît.

## Porte du salon : aperçu, et sortie vers son propre univers

- La porte d'un salon (le lien /r/…) montre un aperçu de la dimension où se trouve l'hôte : ses formes, leurs couleurs
  et ses liens, sans texte ni image, puisqu'on n'est pas encore entré.
- Pour un visiteur, le bouton de sortie devient « Crée ton propre univers » : il ferme l'accès temporaire et mène à
  l'accueil, où l'on entre en invité sans inscription. Quand l'hôte ferme le salon ou que la connexion est perdue, le
  panneau du salon s'ouvre de lui-même pour que la sortie soit visible. Pas par le tunnel d'un Nodz local ni sur un
  Nodz privé : il n'y a pas d'univers à y créer, le bouton reste « Quitter ».
- Un visiteur n'essaie plus d'envoyer de métriques ni d'enregistrer sa langue sur le serveur, ce qu'il n'a pas le droit
  de faire : plus d'erreurs 403 dans sa console.

## Modèles réunion, thèse et veille

- Trois univers de plus dans l'accueil et la galerie de modèles : « Réunion et rétrospective » (ordre du jour,
  décisions, actions ; rétro à classer par le vote du salon), « Écrire une thèse ou un mémoire » (problématique, plan,
  sources, calendrier) et « Faire de la veille » (sujets, signaux, sources, synthèse du mois), en français et en
  anglais, reliés par des portails comme les autres.

## Métriques anonymes et erreurs JavaScript

- La console administrateur s'appelle Administration et gagne un onglet Usage : par jour, combien de sessions, comptes
  invités, nodes et liens créés, dimensions, recherches, imports, exports, salons, visites, publications, Remix et
  missions accomplies, sur 7 colonnes et un total de 14 jours ; puis les erreurs JavaScript les plus fréquentes.
- Rien qui désigne quelqu'un : un compteur par jour et par geste (DailyCount), sans compte, adresse ni contenu ; une
  erreur (JsError) se résume à « fichier:ligne message », message débarrassé de ce qu'il cite (texte entre guillemets,
  adresses mail et web, longs nombres). Seules les erreurs des fichiers de Nodz comptent (pas celles des extensions),
  cinq par page au plus, 200 erreurs distinctes par jour au plus.
- Le navigateur (metrics.js) envoie ses compteurs par lots, une fois par minute et quand la page se cache ou se ferme ;
  recherche, publication, Remix et compte invité sont comptés par le serveur.

## Lien public et Remixer

- Panneau Inviter, section Lien public : la dimension ouverte se publie par un lien /p/<jeton> (32 octets aléatoires).
  La page se lit sans compte, en lecture seule : nodes, liens, images, noms des fichiers ; glisser, molette, pincement,
  + et - pour zoomer, 0 ou Ajuster pour tout voir ; le texte de la dimension est aussi donné en liste (lecteurs d'écran).
- Remixer pose une copie de la dimension dans son propre univers, après ses dimensions, et y entre ; sans compte, un
  compte invité est créé (il peut ensuite être gardé). Rappels, likes, verrous et portails ne suivent pas ; les
  fichiers sont partagés par référence.
- Retirer le lien le rend inutilisable (404) ; republier en donne un nouveau. Rien ne s'écrit chez l'auteur.
- Sécurité : le texte venu de l'auteur est nettoyé par le serveur (toolbox/sanitize.py, mêmes règles que clean() des
  salons), une image n'est gardée qu'en data:image, la page interdit tout script en ligne et toute ressource hors du
  site (CSP) et n'est pas indexée. Nodz privé : la page se lit, Remixer demande un compte. Nodz local ouvert au web :
  la page passe par le tunnel, Remixer non.
- Création d'un compte invité mise en commun (create_guest) entre INVITÉ et Remixer.

## 3D refaite

- Le type 3D lit STL, OBJ, PLY et GLB avec three.js 0.170 (fourni dans vendor, sous licence MIT) ; l'ancien visionneur
  (STLviewer.js, customThree.js) est retiré. Il plantait au chargement d'une dimension (« container.parentElement is
  null ») et n'affichait plus que la carte du fichier.
- Dans le node : glisser au centre tourne le modèle, Maj+glisser le déplace, la molette zoome quand le node est
  sélectionné ; la couronne sélectionne et déplace le node comme avant. La barre du node ajoute Rotation automatique,
  Rendu (plein, fil de fer, arêtes) et Vue d'origine.
- Double-clic ou Agrandir : grande vue avec orbite, vues 3/4, face, dessus et côté, couleur, rotation, capture PNG,
  téléchargement, nombre de triangles et dimensions. Échap ferme ; la vue choisie revient dans le node.
- Sobre : un seul contexte WebGL partagé par tous les nodes 3D, qui peignent leur image dans un simple canevas et
  seulement quand elle change (aucun rendu au repos, contre une boucle de rendu et un contexte par node avant) ; la
  bibliothèque n'est chargée qu'au premier modèle. Huit modèles de 200 000 triangles : univers toujours à 60 images/s
  au déplacement.
- Les normales des STL sont recalculées : beaucoup de fichiers exportés les laissent à zéro, le modèle sortait noir.

## Vidéo : lecture au clic

- Un clic au centre d'un node Vidéo lance ou arrête la lecture, sans passer par le plein écran (un glisser ne compte
  pas, la couronne sélectionne toujours) ; une icône Lecture se montre à l'arrêt.

## Titre des documents toujours lisible

- Le nom du fichier reste sous le node document vu de loin (en petit) ; il ne se cache plus que pour un node réduit à
  un point. Un résultat de recherche dit ainsi d'où il vient.
- La liste des résultats de recherche donne le nom du fichier à côté de la dimension ; pour un document sans texte,
  l'extrait est le passage qui contient le mot cherché, plus le nom du fichier seul.

## Liens coupés sous les nodes

- La part d'un lien qui passe sous un autre node n'est plus dessinée ; les nodes gardent leur fond transparent. Le
  tracé de chaque lien reçoit des pointillés calculés (linkmask.js), refaits quand un node bouge, grandit ou change de
  forme ; aucun coût mesurable à 300 nodes et 300 liens (un masque SVG, essayé d'abord, coûtait une seconde par image).

## Dessin réparé

- Survoler un dessin sans tracer remplaçait son contenu par « undefined » : au rechargement, la dimension entière ne se
  chargeait plus. Un contenu illisible donne désormais un dessin vide, la dimension se charge.
- Moteur refait (canvas.js), même format de données : un état par node (outil, couleur, épaisseur, historique) au lieu
  de variables partagées entre tous les dessins ; écouteurs posés une fois au lieu d'à chaque passage en Dessin (les
  traits se doublaient).
- Annuler, gommer et tout effacer retirent vraiment les traits : ils ne reviennent plus au rechargement. Tout effacer
  s'annule. Ctrl+Z redessine le canevas.
- Au centre d'un node Dessin, on dessine même quand il est sélectionné ; la couronne le sélectionne et le déplace.
- Ligne et cercle : appuyer, tirer, relâcher, avec l'aperçu en direct. Trait, Cercle et Gomme restent actifs et
  apparaissent appuyés dans la barre du node. La gomme suit le trait (plus le disque plein d'un cercle).
- Curseurs crayon et gomme de 24 px, visibles sur les deux thèmes (les SVG de 800 px étaient refusés par le
  navigateur) ; le passage en Dessin est enregistré même sans trait.

## Types 3D et Vidéo

- Le menu Type propose 3D et Vidéo à côté de Document : le choix de fichier ne montre que les .stl ou les vidéos
  (mp4, webm, mov), et la pastille du type suit le fichier du node.
- Une vidéo se lit dans le node, à la forme de son image ; Lecture ou pause dans sa barre, plein écran avec les
  contrôles du navigateur par double-clic ou Agrandir.

## Type du node : un vrai menu

- La liste déroulante du navigateur (Texte, Image…) devient une pastille de la barre du node, avec l'icône et le nom
  du type et un chevron, qui ouvre un menu dessiné : une icône par type, le type courant marqué. Flèches, Entrée et
  Échap au clavier (Entrée ne déclenche plus le raccourci de Nodz).

## Filtres lisibles avec beaucoup de dimensions

- Les colonnes des dimensions reviennent à la ligne en grille au lieu de défiler à l'horizontale ; le panneau défile
  à la molette. Les nodes trouvés redeviennent de simples lignes, plus des pastilles.

## Sélection, portail et Visite (retour d'usage)

- **Sélection bien visible comme avant** : la couronne jaune épaisse de Nodz revient (la couleur du node gardée avec
  un léger halo se voyait trop peu), avec un halo par-dessus ; en Clair, un jaune foncé lisible sur le papier.
- **La couronne sélectionne, le centre écrit** : un clic sur la couronne d'un node le sélectionne et la glisser le
  déplace, comme avant ; un clic au centre y écrit. La zone de saisie allumée au survol est de nouveau la seule
  couronne.
- **Portail** : l'anneau vivant ne fait plus que signaler, il ne prend plus la souris (il était posé sur la couronne :
  sélectionner ou voyager dépendait du pixel). On voyage par une porte ronde distincte, en haut à droite du node, ou
  par « Ouvrir le portail » dans la barre du node ; l'appui sur la porte ne sélectionne ni ne déplace le node.
- **Visite** : le bouton quitte le dock pour la barre du node, puisqu'elle part du node sélectionné.
- Guide et démo Découvrir disent ces règles.

## Premiers pas

- **Pastille « Premiers pas »** en bas à gauche (au-dessus du dock sur téléphone) : cinq gestes à découvrir, créer
  un node, relier, ouvrir une dimension, déposer un fichier, inviter. Chacun se coche de lui-même quand il a lieu, avec
  un message ; ce que l'univers montre déjà est coché à l'arrivée. Barre de progression, « Masquer » pour de bon,
  état gardé par navigateur, absente dans un salon.

## Plan de la dimension

- **Alt+P** (ou « Plan de la dimension » dans la palette) ouvre à gauche le plan des nodes en arborescence : racines
  sans parent, enfants par les liens descendants, ordre de lecture haut puis gauche, une puce de la couleur du node.
  Arbre ARIA (tree, treeitem, aria-expanded, aria-level) : flèches pour aller, ouvrir et fermer, Début et Fin, Entrée
  ou un clic sélectionne le node et la caméra y va. La sélection faite sur la toile s'y reflète ; le plan suit les
  nodes, liens et textes ajoutés tant qu'il est ouvert. Feuille du bas sur téléphone. Ligne ajoutée au guide.

## Palette de commandes

- **Ctrl+K** (Cmd+K) ouvre une palette : tous les boutons du dock et du menu Plus, la recherche, Nouveau node,
  Disposition des nodes sélectionnés, aller dans une autre dimension, et dès deux lettres les nodes de toutes les
  dimensions (un choix y voyage). Flèches, Entrée, Échap ; accents et casse ignorés. Inactive pendant l'écriture dans
  un node ou un IDE. Ligne ajoutée au guide.

## Portail vers une dimension supprimée

- **Supprimer une dimension ferme les portails qui y menaient**, en base et sur la page (l'ancien nettoyage cherchait
  une clé qui n'existe pas : le portail restait, et son clic laissait le chargement tourner sans fin).
- Ouvrir une dimension absente répond 404 au lieu d'une erreur serveur ; la page lève le chargement, garde l'univers
  affiché et le dit dans un message. Les portails déjà orphelins ne sont plus envoyés (rien n'est réécrit en base).
- Musique : un refus de lecture du navigateur remet le bouton à l'arrêt au lieu d'une erreur dans la console.

## Ciseaux

- **Sortie des Ciseaux** par un clic droit (sans liker le node visé) ou un double-clic (sans créer de node ni écrire),
  en plus du bouton et de Échap.
- **Curseur** : le dessin même du bouton du dock, liseré sombre pour se lire sur tout fond, le point de coupe au
  croisement des lames.

## Un clic pour écrire

- **Un seul clic sur un node de texte y écrit**, le curseur là où l'on a cliqué (avant : un clic pour sélectionner,
  un second pour écrire). Appuyer puis glisser déplace toujours le node sans écrire ; Échap rend le texte et laisse le
  node sélectionné avec sa barre ; Ctrl, Maj ou Cmd + clic sélectionnent en plus, sans écrire ; F2 écrit dans le
  node sélectionné. Guide et démo Découvrir disent la nouvelle règle.

## Mouvement sobre, barre du node, icônes

- **Survol du dock et de la barre du node** : la tuile monte d'un pixel et s'allume, sans pivoter en perspective ;
  appui en léger enfoncement. Durées et courbes en jetons (--dur-1/2/3, --ease-out, --ease-spring).
- **Cube Hyperspace** immobile au repos, de trois quarts ; il tourne au survol, depuis sa pose.
- **Barre du node** : 12 px au-dessus du node, sinon dessous ; jamais hors de l'écran, ni sur le cube ou le dock.
- **Icônes du dock** en masque peint de la couleur du texte : claires sur la nuit, prune en Clair, blanches au survol,
  sans filtre d'inversion ; 14 anciennes images de fond d'interface.css retirées. Au survol en Clair, la tuile passe
  au dégradé (l'icône blanche n'était plus visible). Le thème fait tourner son dessin, plus toute la tuile.
- Flèches de la recherche en chevrons dessinés (plus les caractères < >).

## Thème clair reconstruit, Profil réaligné

- **Trois thèmes** au bouton du thème (menu Plus) : Nuit, Ardoise, Clair. Le Clair redevient choisissable ; le choix
  est gardé par navigateur, sinon la préférence clair ou sombre du compte est reprise. Le libellé annonce le suivant.
- **Clair par les jetons** : tokens.css redéfinit sous body.nz-light fond, surfaces, textes (4,5:1 au moins sur le
  blanc et sur le papier), liserés, accent violet, vert et rouge foncés. Panneaux, guide, accueil, bandeau invité,
  visite, résultats de recherche, barre et poignée du node, dock et console d'administration suivent sans règle à
  part : 28 des 71 règles claires héritées retirées, les autres gardées pour ce qui n'a pas d'équivalent sombre.
- **Profil** sur les jetons : sombre en Nuit et Ardoise, clair en Clair (fini la fenêtre ivoire isolée) ; onglets en
  segmenté, fermeture par la croix commune, champs et boutons comme les autres panneaux.
- Texte blanc garanti sur les boutons violets (Choisir un fichier, Ouvrir un salon) ; touches du guide lisibles
  dans les trois thèmes.

## Dock et téléphone

- **Dock en quatre groupes** séparés (créer et outils · dimension et recherche · partager · compte) et un menu
  **Plus** (trois points) pour les réglages rares : son, effets sonores, thème, plein écran. Le dock passe de 981 à
  941 px ; la recherche reprend sa largeur. Un bouton ajouté entre dans le menu Plus, le dock ne s'élargit pas.
- **Nom de la dimension** coupé au-delà de 160 px, entier au survol : le dock ne saute plus avec un nom long.
- **Téléphone** : dock sur une seule ligne de 56 px qui défile au doigt (au lieu de trois lignes) ; recherche repliée en
  loupe, ouverte au toucher ; dimensions, salon, filtres, export, rappels et menu Plus en feuilles posées au-dessus
  du dock, jamais hors de l'écran. Au doigt (pointer: coarse), cibles de 44 px.

## Design system : rôles, contrastes, empilement, panneau commun

- **Jetons** (nodzapp/static/css/tokens.css, chargé en premier) : couleurs de rôle, contrastes, empilement ; le thème
  Ardoise y redéfinit ses jetons (fond, panneaux, texte), et tout le texte courant les suit.
- **Rôles** : action principale = dégradé violet vers bleu profond (#1766C2, blanc à 5,6:1) : Suivant du guide,
  Connexion, porte « Découvrir » de l'accueil ; vert réservé à créer, réussir, en direct ; segment choisi (Export) en
  lilas. Les titres en texte dégradé gardent un dégradé lisible sur la nuit.
- **Contrastes** : texte discret #8391a7 (au lieu de #64748b), texte d'attente des champs #8b93a3 partout, états
  désactivés à 0,45 avec curseur interdit, cloche des rappels à pleine opacité (la pastille dit s'il y en a).
- **Lecture** : 11 px au minimum dans le chrome ; paragraphes du guide et de l'accueil en Inter.
- **Empilement** en échelle (toile, repères, barre du node, panneaux, dock, fenêtres, messages, infobulles) : la barre
  du node passe au-dessus du cube, les messages au-dessus des panneaux, une fenêtre au-dessus du dock.
- **Panneau commun** (.nz-panel) : Salon, Importer / Exporter, Rappels, Filtres, menus Branche, Sélection et
  Disposition partagent surface, liseré, titre et bouton fermer de 32 px (une croix dessinée, plus le glyphe ×).
- **Sélection non destructrice** : un node sélectionné garde sa couleur et son épaisseur, un halo jaune le signale
  (selection.js) ; une sélection multiple ne repeint plus la carte en jaune.

## Import : déposer, coller, éclater

- **Déposer sur la toile** un fichier, une image ou un lien glissé d'un onglet : le bon node naît au point de dépôt.
  Image : node image ; carte ou tableau (Markdown, OPML, FreeMind, XMind, CSV, TSV, JSON) : l'import en arbre ;
  autre fichier (PDF, Word, PowerPoint, Excel…) : node document avec son aperçu ; adresse web : node texte qui porte le
  lien. Douze fichiers au plus d'un coup, posés en grille. La toile s'entoure pendant le survol.
- **Coller** hors écriture (Ctrl+V) une capture d'écran, un fichier ou une adresse web : même chose, sous le pointeur ;
  le reste garde le collage de nodes de Nodz.
- **Nom du fichier** sous l'aperçu d'un node document, s'il a la place à l'écran (même règle que les poignées).
- **Éclater en nodes** (barre d'un node Word, PowerPoint, PDF à signets ou Markdown) : le plan du document (titres,
  diapositives et leurs puces, signets) se pose en arbre à sa droite, relié à lui. Route `GET toolbox/headings`.
- Correctif : un fichier envoyé pendant la sauvegarde de son node n'est plus effacé (la sauvegarde ne réécrit plus
  le fichier ni son aperçu, que seul l'envoi écrit).
- Un node posé par un module (import, dépôt, résultats d'un vote) ne laisse plus l'écriture ouverte : les raccourcis
  répondent aussitôt après.
- Les messages du haut passent sous le bandeau « Garder mon univers » au lieu d'être cachés par lui.

## Invité : l'univers ne se perd plus

- **Rechargement** : un invité retrouve son univers sans repasser par CONNEXION / INVITÉ ; et INVITÉ, dans un
  navigateur où un invité est déjà ouvert, le reprend au lieu de créer un compte neuf et vide.
- **Garder mon univers** : au premier node posé, un bandeau en haut dit « Ton univers n'est gardé que dans ce
  navigateur » ; trois champs (adresse, mot de passe, pseudo facultatif) font du compte invité un vrai compte, sur
  place : mêmes nodes, mêmes dimensions, la session continue. Route `POST toolbox/claim` : compte invité seulement
  (jamais un visiteur de salon ni un vrai compte), adresse libre, mot de passe validé par Django. La croix cache le
  bandeau pour l'onglet.
- L'accueil et le guide s'ouvrent à la première visite dans le navigateur, plus à chaque entrée d'invité.

## Vocabulaire : des noms qui parlent

- **Nouvelle dimension** nommée d'après le node qui y part (portail par Entrée, Changer de dimension), sinon
  « Dimension N » ; plus de « Dim-2 ». Le nom s'ouvre en champ dans la liste, Entrée le garde.
- **Types du node** en français dans la barre : Texte, Image, Document, Dessin, Code. Le texte d'attente d'un node
  vide est traduit (« Écris ici »).
- **Pseudos lisibles** : « Invité Panda », « Visiteur Loutre » (« Guest Fox » en anglais) au lieu de « Guest271 »
  et « Visiteur 412 » (toolbox/names.py, langue du navigateur).
- **Lexique** de six mots tenu en tête de locales/fr.js (node, lien, dimension, portail, Hyperspace, salon) ; « vue de
  côté » devient Hyperspace dans le guide et les messages.
- Profil : les crayons sont des boutons accessibles (nom « Modifier », activables au clavier), sans glyphe ✎.

## Retours : suppression, recherche, export

- **Suppression** (Suppr, menu) : « 1 node supprimé · Ctrl+Z pour le rendre » (ou « N nodes… »). Pas pour un envoi
  dans une autre dimension ni pour une suppression reçue d'un salon.
- **Recherche** : le compteur « 1/3 » est dans le champ, le dock garde sa largeur. Au-dessus, la liste des résultats
  (extrait, dimension ; le courant marqué) : un clic y va, flèche bas depuis le champ puis haut / bas pour la
  parcourir. Rien trouvé : « Rien trouvé pour « kiwi », dans aucune dimension. »
- **Export** : le choix « Sélection » n'apparaît qu'avec une sélection (plus de « Sélection (0) » grisé).

## Accessibilité : clavier et lecteur d'écran

- Chaque bouton du dock a un nom accessible (`aria-label`), le même que son libellé ; « Drapeau » devient
  « Nouvelle origine ». Les flèches précédent / suivant de la recherche sont de vrais boutons.
- **Tab** rend le focus aux contrôles quand on mène au clavier. Le saut de zoom reste à Tab pour qui a la souris
  en main (bougée dans les 4 dernières secondes) et passe aussi sur la touche **0**.
- **Alt + flèche** : du node sélectionné au node relié dans cette direction, sélectionné et montré ; son texte est lu
  par une zone `aria-live` (« Aucun node relié dans cette direction » sinon).
- Le focus au clavier se voit partout (contour bleu `:focus-visible`) ; « mouvement réduit » du système coupe
  animations et transitions.

## Un seul modèle : sélectionner, puis écrire

- **Premier clic**, n'importe où sur un node de texte (centre compris) : il est sélectionné, sa barre s'ouvre, et
  on le glisse depuis le centre. Avant, le centre passait tout de suite à l'écriture et seul l'anneau sélectionnait.
- **Second clic** ou **F2** : écrire, le curseur là où l'on a cliqué (F2 : à la fin du texte). **Échap** rend le
  texte, le node reste sélectionné.
- La zone de saisie allumée au survol couvre tout le node tant qu'il n'est ni sélectionné ni en écriture ; le
  curseur est la main.
- **Survol fiable** : le node sous le pointeur est reconnu au déplacement, plus seulement au passage du contour.
- Inchangés : un lien du texte s'ouvre au clic, l'anneau du portail voyage, les nodes image, document, dessin et code
  gardent leur clic. Guide et univers « Découvrir » disent la même chose.

Technique : writemode.js répond « anneau » à `selectionArea` de Nodz pour le seul clic qui doit sélectionner.

## Écriture : Échap rend le texte, Espace pose l'enfant à côté

- **Échap** pendant l'écriture d'un node rend le texte et garde le node sélectionné (sa barre avec) : Espace crée
  alors l'enfant, Suppr le retire. L'ancien Échap demandait puis quittait le plein écran (un clignotement et une
  erreur en console) ; il est retiré.
- **Espace** sur un node : l'enfant naît sous le pointeur s'il y a la place, sinon dans le premier espace libre autour
  du parent, du côté du pointeur d'abord, sans chevaucher les autres nodes. Avant, le pointeur posé sur le parent
  faisait naître l'enfant dessus.

## Accueil : toile vide, salons, connexion

- **Toile vide** : « Commencer avec une toile vide », la croix, Échap et un clic à côté ferment l'accueil sans ouvrir
  le guide (seul « Voir le guide » l'ouvre). Une dimension sans node montre au centre le premier geste :
  « Double-clic pour poser ta première idée » (« Double-touche » sur écran tactile), effacé au premier node.
- **Apporter ma carte** : un bouton de l'accueil ouvre l'import (Markdown, OPML, CSV…).
- **Salons** : qui entre par un lien de salon n'a plus l'accueil ni le guide par-dessus la carte de l'hôte ; une
  bulle dit « Tu es dans le salon de X » (ou « Tu regardes… » en lecture seule).
- **Connexion** : une phrase sous « Bienvenue dans Nodz » dit ce que fait Nodz avant de choisir Connexion ou Invité.
- Le repère invisible du centre de l'écran ne prend plus le double-clic : un node naît aussi pile au centre.

## Salons : minuteur et vote cachés hors salon

La pastille du minuteur et la barre de vote naissent cachées : avant, elles apparaissaient vides à droite tant que
le salon n'avait rien affiché (visible sur mobile).

## Mobile : l'univers démarre

Sur téléphone, le calendrier (flatpickr) passait en mode natif et un ajout maison y lisait une liste des mois
absente : l'erreur arrêtait l'initialisation du calendrier, puis des rappels. Le calendrier reste celui de Nodz
(`disableMobile`), l'ajout vérifie la liste, et les rappels ne touchent au calendrier que s'il est monté.

Chaque module du Gardien démarre à part (`part()` dans gardien.js) : une panne n'éteint que lui, plus le dock ni la
barre du node, et son nom s'écrit dans la console.

## Salons : minuteur et vote

**Minuteur** : l'hôte le lance depuis le panneau du salon (1, 3, 5, 10 min ou une durée), le met en pause, ajoute
une minute ou l'arrête. Chacun le voit à droite, sous le cube Hyperspace : vert, orange dans la dernière minute,
rouge et « Temps écoulé » à la fin. Un arrivant le reçoit en cours.

**Vote sur les nodes** : l'hôte donne N voix à chacun (1 à 10), avec ou sans cumul sur un même node. L'hôte et les
invités votent, pas le lien de lecture. Pendant le vote, un clic sur un node donne une voix et Maj+clic la reprend ;
« Éditer » rend les clics à l'édition. Chaque node porte une gommette jaune avec son total (contour vert : j'y ai voté),
selon la règle d'attrape. À la clôture, chacun voit le classement ; l'hôte peut le garder dans la carte (un node
« Résultats du vote » au centre de la vue) ou effacer le vote.

Le serveur relaie `timer`, `poll` (réservés à l'hôte) et `vote` (refusé au lien de lecture), signés de leur auteur.
Chaque navigateur compte les voix avec les mêmes règles (plafond par votant, une voix par node sans cumul) : une
voix en trop est ignorée partout.

## Ctrl+Z après un changement de dimension

Envoyer des nodes dans une autre dimension (bouton Changer de dimension, vers une dimension existante ou nouvelle)
s'annule : Ctrl+Z les ramène dans leur dimension d'origine, à leur place et avec leurs liens, et la vue y retourne ;
Ctrl+Y les renvoie. Avant, arriver dans la dimension vidait l'historique. Le déplacement par glisser-déposer dans
l'Hyperspace n'est pas concerné (ses liens deviennent des portails côté serveur).

## Dimensions : renommer et supprimer dans le panneau

Le panneau des dimensions s'élargit (400 px) et absorbe la fenêtre d'édition, retirée (template, 4D.js, CSS) :

- **Renommer** (crayon de la ligne) : le nom devient un champ ; Entrée ou un clic ailleurs enregistre, Échap annule,
  un nom vide est ignoré.
- **Supprimer** (corbeille, sauf Home) : la ligne demande « Supprimer « Nom » et ses N nodes ? », avec Supprimer et
  Annuler. Supprimer une autre dimension que celle où l'on est ne fait plus revenir à Home.
- **Nouvelle dimension** (bouton ou portail par Entrée) : le panneau s'ouvre sur elle, son nom en champ ; au portail,
  les étincelles partent à la validation, comme avant.

Correction : supprimer la dimension où l'on est laissait « dernière dimension ouverte = la supprimée » ; la connexion
suivante échouait (500 sur `/loading/`). Le serveur revient à Home, et une connexion dans cet état aussi.

## Liens web et chemins locaux dans les nodes

Une adresse web (`https://…`, `www.…`) ou un chemin de ce poste (`C:\…`, `\\serveur\partage`, `/home/…`, `~/…`,
`file:///…`) écrit ou collé dans un node devient un lien en quittant le texte (pas dans les nodes de code). Le bouton
Lien de la barre de texte en ajoute un, espaces et guillemets compris ; il s'affiche par son nom de fichier ou son
domaine. Les liens web sont bleus avec un globe, les liens locaux ambrés avec un dossier.

Un clic ouvre le lien (pendant la saisie : Ctrl+clic) :

- web : un onglet ;
- local, quand Nodz tourne sur ce poste : le fichier ou le dossier s'ouvre avec son application
  (`POST /api/v1/toolbox/open-local`) ;
- en ligne : le chemin est copié pour l'explorateur.

`open-local` ne répond qu'en DEBUG, à une requête locale sans en-tête de proxy (`X-Forwarded-For`,
`Cf-Connecting-Ip`) : jamais sur le VPS ni par un tunnel. Il refuse les programmes et scripts (`.exe`, `.bat`, `.sh`,
`.py`…, ou un fichier exécutable) et les chemins absents.

## Panneau des dimensions

Refait pour se lire d'un coup d'oeil : un en-tête (titre, nombre de dimensions), la recherche, puis trois sections,
« Vous êtes ici », « Épinglées » et « Autres dimensions ». Chaque ligne a une pastille de couleur à son initiale
(couleur stable tirée du nom), son nom (coupé proprement s'il est long, entier au survol), son nombre de nodes et ses
boutons Épingler et Renommer, discrets au repos et nets au survol (avant : sombres sur fond sombre, presque
invisibles). « Nouvelle dimension » est un bouton en bas de la liste.

## Corrections : export PDF et PowerPoint

**Export PDF** : un node dessin vide ou un dessin cherché à une mauvaise place arrêtait l'export
(`removeChild` sans argument). Le dessin se lit maintenant par sa balise, un dessin vide donne une case vide. La
popup des liens externes laissait un écouteur sur la carte à chaque clic : l'export (et tout clic) le déclenchait sur
une popup déjà partie, d'où des erreurs en console. Elle se referme une fois et retire son écouteur.

**Curseur ciseaux** : en mode coupe-liens (bouton Ciseaux ou X maintenu), le pointeur devient des ciseaux dont la
pointe est le point de coupe, au lieu de la croix.

**Nom de fichier retiré** : l'étiquette bleue posée à droite des nodes fichier disparaît (création, placement,
thème, troncature). Le nom reste au survol du document, dans sa carte de chargement et dans la vue en grand ;
Télécharger est dans la barre du node.

**Node fichier collé** : il partage le fichier de son original (le serveur le relie à la sauvegarde). Avant, il
s'affichait puis revenait vide au rechargement.

**PowerPoint** : si pptx-preview ne sait pas rendre une présentation (graphique, SmartArt, forme inconnue), un rendu
simple prend le relais au lieu de « Aperçu impossible » : chaque diapositive à son format, son fond, ses zones de
texte, ses images, ses tableaux et ses formes à leur place (positions du masque pour les espaces réservés, couleurs du
thème Office), les graphiques remplacés par leur cadre.

## IDE dans le node

**Le code s'édite dans son node**, sans fenêtre en plus. Un clic sur un node de code (ou IDE dans sa barre) en fait un
éditeur : langage, Exécuter, Vider, Enregistrer en tête, le code dessous, la console en bas. L'éditeur colle au node
pendant qu'on déplace ou zoome la carte, son texte à l'échelle du node ; le curseur se pose là où l'on a cliqué. Le node
grandit avec le code et sa console. En HTML, la page rendue s'affiche sous le code pendant la frappe. Échap ou un clic
à côté enregistre et referme ; un glissé déplace la carte sans fermer. La molette au-dessus de l'éditeur fait défiler un
code long, sinon elle zoome la carte comme ailleurs. Si le node est trop petit à l'écran, la caméra le cadre d'abord.

**Environnement Python de l'univers** : tous les nodes de code de l'univers partagent le même Python (une variable
définie dans un node sert dans un autre), et les paquets importés s'installent seuls à la première exécution : ceux
fournis par Pyodide (numpy, pandas, matplotlib, scikit-learn…), sinon depuis PyPI par micropip (paquets en pur
Python). Le délai d'exécution repart à chaque message, une installation n'est plus prise pour une boucle infinie.

## Documents dans les nodes

**PDF, Word, Excel et PowerPoint s'affichent dans le node**, dessinés par le navigateur. Le node prend la forme de sa
page (portrait, paysage, 16:9) et montre une page à la fois. Un compteur « 2 / 5 » est dans le coin, et ‹ › de la barre
du node tournent les pages. Le PDF est dessiné par pdf.js à la résolution de l'écran : il reste net quand on zoome.
Avant, chaque PDF était une iframe du lecteur du navigateur, et un Word, un Excel ou un PowerPoint n'avait aucun aperçu
fiable : texte brut, icône, ou plantage au rechargement pour un classeur.

**Vue en grand** : double-clic sur le document, ou Agrandir dans sa barre. Un panneau couvre la carte. Le PDF s'ouvre
dans le lecteur du navigateur (recherche, zoom, impression), Word et PowerPoint défilent page par page, le classeur a
ses onglets. Télécharger, Nouvel onglet (PDF). Échap ou un clic à côté referme. L'ancien « agrandissement » disparaît :
il faisait des dizaines de faux crans de molette et grossissait le node à quatre écrans.

**Recherche** : un mot trouvé dans un document ouvre la page qui le contient, l'occurrence surlignée, dans tous les
navigateurs (avant : Firefox seulement, PDF seulement). Le texte des Word, Excel et PowerPoint est indexé à l'envoi,
la recherche les trouve aussi.

**Serveur plus léger** : il rend le fichier d'origine, sans conversion. Retirés : aspose.slides (propriétaire, lourd),
reportlab, l'appel à LibreOffice. Bibliothèques ajoutées dans static/vendor, chargées au premier document de leur
format : pdf.js 4.10, docx-preview 0.3, JSZip 3.10, SheetJS 0.18, pptx-preview 1.0.

## Disposition

**Configs devient Disposition**, un menu permanent de la barre du node, comme Branche : il apparaît dès que deux nodes
au moins sont sélectionnés. Six rangements, chacun avec son icône et une ligne d'explication : Arbre, Nuage, Ligne,
Colonne, Grille et Répulsion. Fini la vue compacte temporaire : le rangement est enregistré, les nodes glissent à leur
place autour de l'endroit où ils étaient, la vue cadre le résultat, et un seul Ctrl+Z revient en arrière.
Chaque node compte pour sa vraie taille (forme, image, document) : une grosse image ne chevauche plus ses voisins.
Testé sur 13 nodes, dont une image 1600 x 900 : aucun chevauchement dans les cinq rangements.

**Ctrl+Z / Ctrl+Y d'un geste sur beaucoup de nodes** : les enregistrements partent en une requête. Envoyés un par node,
ils dépassaient la limite de 64 Ko des requêtes keepalive du navigateur. Les derniers échouaient (« Failed to fetch »)
et les positions rétablies se perdaient au rechargement.

## Likes

**Les commentaires des nodes sont retirés** (pastille, fil, citations @pseudo, relais du salon, API). La migration 0018
supprime leur table. À la place, le like : clic droit sur un node, il tourne sur lui-même, un cœur éclate en son centre
et des petits cœurs s'en échappent. Une pastille rose au coin haut droit porte le nombre de likes (cachée quand le node
est trop petit à l'écran, règle d'attrape). Le like est enregistré aussitôt et relu au chargement : avant, chaque node
repartait à 0 et le prochain enregistrement effaçait ses likes.

## Export PDF

**PDF en tâche de fond** : le bouton PDF du panneau Importer / Exporter prépare le PDF de la sélection ou de la dimension
sans fenêtre ni second clic. Une ligne en haut suit la progression, la carte reste utilisable, le fichier s'enregistre
seul à la fin. Le texte de chaque node est rendu dans un iframe isolé : html2canvas y clone quelques éléments au lieu de
toute la page (10 s par node avant, l'export semblait bloqué ; une fraction de seconde maintenant). La copie de la carte
vit dans cet iframe : Nodz ne la prend plus pour des nodes (ils disparaissaient du PDF après un déplacement). Le PDF est
compressé (27 Mo pour 13 nodes avant, 0,8 Mo maintenant) et le dégradé des liens tient en 40 segments au lieu de 1000.
L'ancienne fenêtre d'export est retirée.

**Plusieurs nodes sélectionnés** : la barre du node (type, couleur, forme…) s'affiche, même quand le texte du dernier
node cliqué a le focus (après un glissé de la sélection, par exemple). La barre de texte ne vaut que pour un node seul.

**Messages du haut** : leur texte était noir sur le fond sombre (« Branche rangée », etc.). Il est clair, prune en mode
clair.

## Collaboratif

**Visiteur sans compte** : le lien d'un salon est maintenant `r/<jeton>`. Une personne sans compte y voit une porte
(nom du salon, hôte) et entre d'un bouton : Nodz lui crée un accès temporaire, lié à ce salon seul, même quand Nodz est
privé. Un visiteur lit (page, salon) mais n'écrit rien sur le serveur, l'administration lui est fermée. À la fermeture
du salon son accès tombe aussitôt ; il est supprimé quand l'hôte ouvre un nouveau salon. Un aperçu de lien (messagerie)
ne crée jamais de compte : il faut cliquer sur Entrer.

**Lecture seule** : le panneau du salon donne deux liens, l'un pour éditer, l'autre pour regarder. Entré par le second
(avec ou sans compte), on voit l'univers, les curseurs et chaque geste, on se montre (curseur, vue, pseudo), mais le
serveur ne relaie rien d'autre ; la page ne laisse ni écrire, ni créer, ni déplacer (glisser sur un node déplace la
vue). La liste des présents marque « lecture seule ».

**Rassembler** : un bouton de l'hôte, dans le panneau du salon, amène une fois chacun à sa vue (même dimension), avec
un message ; « Suivre » reste tel que chacun l'a choisi. Réservé à l'hôte par le serveur.

**Commentaires** : une pastille au coin haut droit du node porte le nombre de commentaires ; sur le node sélectionné,
elle propose d'en écrire (« + »). Elle suit la règle d'attrape (cachée sur un node trop petit à l'écran). Un clic ouvre
le fil : lire, écrire (Entrée publie, Maj+Entrée va à la ligne), effacer le sien. Dans un salon, chacun commente
l'univers de l'hôte en direct, signé par le serveur ; « @ » propose les pseudos des présents, et la personne citée est
prévenue. Lecture seule : on lit le fil sans écrire. Texte brut, jamais interprété en HTML.

**Qui a fait quoi** : dans un salon, le serveur trace chaque node créé, modifié ou supprimé, au nom de son auteur
(une suppression refusée d'un node verrouillé n'est pas tracée). La visite nomme le dernier auteur d'un node (son
propriétaire s'il l'a retouché depuis) ; le panneau du salon déplie une liste « Activité » des 50 derniers gestes, un
clic mène au node.

**Salon ouvert au web** : `./deploy/share.sh` lance Nodz local derrière un tunnel Cloudflare rapide (adresse
`https://….trycloudflare.com`, sans compte ; `cloudflared` téléchargé une fois, somme SHA-256 vérifiée). Le panneau du
salon donne alors les liens publics. Par le tunnel, on n'atteint que la porte d'un salon ouvert, puis ce salon en
visiteur : connexion, administration, univers du PC et écritures répondent 404 en texte simple, et aucune page d'erreur
détaillée ne sort. L'ouverture sans connexion du PC refuse aussi les requêtes venues du tunnel.

## Polices

**Polices intégrées** : le bouton « Aa » propose Cascadia Code, Inter, Lora, Caveat, Courier Prime et Bebas Neue,
servies par Nodz (woff2 Fontsource, latin et latin étendu, licence OFL) : même rendu sur toute machine, hors ligne
compris. Les nodes écrits avec les anciennes polices (Georgia, Segoe Script, Courier New, Impact) passent d'eux-mêmes
à Lora, Caveat, Courier Prime et Bebas Neue ; l'ancienne « Sans » garde la police du système.

## Texte net

**Texte des nodes** : après un zoom ou un déplacement, Brave gardait les tuiles de l'univers rastérisées à l'échelle
d'avant, puis agrandies : texte et traits flous, couture entre deux tuiles, net seulement dans la zone repeinte (texte en
édition). Le geste fini (180 ms sans mouvement), le SVG de l'univers passe une image dans son propre calque puis en
ressort : les tuiles sont refaites à l'échelle courante. Rien ne change pendant le geste. L'anneau des portails tourne
désormais par SMIL et non plus par une animation CSS de `transform`, qui lui donnait sa propre couche graphique. Au
survol, son pointillé file plus vite au lieu de tourner plus vite. La `perspective` posée sur le groupe de l'univers,
sans effet sur un `g` SVG, est retirée.

## Gros volumes

**Répulsion** : aucun lien ne passe plus sur un node. Au-delà de 40 nodes, la pose est calculée d'abord (arbre radial
depuis le centre du graphe, puis physique fine) et jouée en une glissade de 1,4 s, puis la vue la cadre. Les voisins
d'un node très relié se rangent sur un anneau à sa mesure, en quinconce s'il y a beaucoup de feuilles ; le lien du
parent passe par une place laissée vide. 500 lignes CSV : 3,5 s, 0 chevauchement (avant : 9,5 s, la pose coupée en
cours de route). Les places finales partent en requêtes groupées.

**Import CSV** : même règle à la pose (un anneau par groupe, en quinconce, place vide face à la racine).

**Hyperspace** : glisser un node vers une autre colonne le fait changer de dimension, à la hauteur où on le lâche. Ses
liens deviennent des portails vers ses anciens voisins (les liens sont archivés, rien de la relation n'est perdu) ; ses
portails le suivent. Pas pendant un salon.

**Recherche** : le mot cherché est surligné dans le texte du node ; dans un document PDF, le lecteur du navigateur y
défile et le surligne (lecteur de Firefox).

**Poignée de taille** : cachée quand le node fait moins de 40 px de demi-taille à l'écran ; vu de loin, glisser un
node attrape le node.

## Univers de démonstration

**Accueil** : un univers vide (premier lancement, ou chaque entrée en invité) propose « Découvrir Nodz », qui apprend
les gestes en les décrivant là où on les essaie, et quatre points de départ par usage : écrire un roman, lancer un
projet, réviser un cours, créer un monde de jeu. Sinon : toile vide ou guide.

**Galerie de modèles** : les mêmes univers, dans la section « Univers de démonstration », pour les retrouver. Chacun
arrive dans trois nouvelles dimensions reliées par des portails, après les dimensions existantes (rien n'est écrasé),
en français ou en anglais selon l'interface ; la vue y entre et cadre la dimension.

## Usage personnel

**Nodz privé** : avec `NODZ_PRIVATE=1`, ni bouton Invité ni inscription ; `/guest`, `/register` et le parrainage
répondent 403. Seul le compte créé par `manage.py bootstrap` se connecte. `install.sh` l'active sur le VPS.

**`deploy/local.sh`** : Nodz sur un PC Linux en une commande (venv, `.env` privé, migrations, compte, Daphne sur
`127.0.0.1:8000`). Relançable pour mettre à jour.

**Sans connexion sur son PC** : `NODZ_AUTOLOGIN=1` (mis par `local.sh`) ouvre directement le compte local, pour les
requêtes de 127.0.0.1 seulement et jamais derrière un proxy ; refusé sans `DJANGO_DEBUG=1`.

**Légendes du dock** au-dessus du dock (elles tombaient derrière lui). **Hyperspace** : les vrais nodes sont de nouveau
cachés sous les répliques.

## Nodz sans IA

**Toute l'IA est retirée** pour une application légère : Gardien (nodes-messages, chat, pastille, pensées, rêves,
dimension « Gardien »), Agents & modèles (Hugging Face, moteur local, modèles par API), tour CPU/GPU, Console IA,
outils d'iAqua (tâches, planifications, missions, espace de travail, web, images). Les filtres n'ont plus d'origine
« IA / message » ; la visite affiche l'auteur sans origine ; l'IDE exécute JavaScript et Python dans le navigateur
seulement ; la galerie de schémas ne se remplit plus par l'IA.

**Premium retiré** : plus de Stripe, d'offres ni de plafonds (100 nodes, 5 dimensions) ; tout est illimité et les
salons s'ouvrent depuis tout compte. Le parrainage compte des points, sans mois offert.

**Base** : la migration `toolbox.0013_remove_ai` supprime la dimension « Gardien » de chaque compte (nodes et liens,
vue et épingles ramenées sur Home), puis les tables de l'IA et les champs Stripe. Irréversible : sauvegarder la base
avant (voir DEPLOY.md).

Restent : barre du node, Configs et Répulsion, branches, filtres, import / export, salons, rappels, recherche, visite,
vue de côté, galerie de schémas, IDE, sons, thème, guide, bilingue. Bancs du feel identiques.

## Phase 4 : boîte à outils IA intégrée (retirée depuis, voir plus haut)

**Le Gardien vit sur `/universe`**, par-dessus Nodz, sans rien changer à ses sensations (bancs du feel identiques). Pas de chat : **un node écrit est un message**. Quand l'utilisateur quitte un node qu'il vient d'écrire, son texte part au Gardien (le node pulse pendant la réflexion), qui répond dans l'univers : un node-réponse relié au message, plus ses actions exécutées avec les fonctions de Nodz (`createNode`, `checkExistingLinks`, `deleteNode`, `nodeSizing`, boutons forme et verrou, téléportation par Entrée, `load`), donc avec la sauvegarde et l'annulation de Nodz ; ses travellings rejouent les gestes de l'utilisateur (crans de molette, `dragUniverse`). Messages courts (légendes, erreurs) dans un toast au style de Nodz.

**Agents & modèles** : un bouton dans la barre de boutons de Nodz ouvre le ModelLoader de SquidMind porté dans Nodz. Onglet Agents (modèle, activation, consignes) ; Bibliothèque en colonnes Gardien / Agents / Image avec glisser-déposer, fiches modèles (capacités, quantisation, en mémoire, réglages contexte / couches GPU / threads / batch / libération après inactivité / température / longueur, renommer, décharger, retirer), assistant de premier démarrage selon la machine ; Fichiers du serveur (import des .gguf copiés dans le dossier des modèles) ; Hugging Face (recherche par type, tri, quantisation et taille, fichiers classés avec la quantisation recommandée et l'alerte « trop lourd ici », téléchargements avec progression, vitesse, temps restant, annulation et reprise). Consultation ouverte à tout compte ; télécharger, importer, supprimer et régler sont réservés aux administrateurs.

Ce qui a changé pour l'utilisateur : sur `/next`, une barre en bas de l'écran permet de parler au Gardien, qui agit directement dans l'univers (création, liens, archivage) et confie le contenu aux agents ; tout ce qu'il fait s'annule d'un seul Ctrl+Z. Le bouton Agents ouvre la bibliothèque : choix du modèle de chaque agent, modèles installés, recherche et téléchargement sur Hugging Face (administrateurs).

**L'humain déclenche l'IA** : Ctrl+Entrée (Cmd+Entrée) dans un node l'envoie au Gardien ; écrire, déplacer ou quitter un node ne lance plus rien. Une astuce le rappelle au premier node écrit.

**Dispatcher** : les demandes au Gardien passent une à une (`GUARDIAN_WORKERS`, 1 par défaut), en file bornée (`GUARDIAN_QUEUE`, 8), une seule par utilisateur ; au-delà, refus immédiat (429) avec un message clair. La page affiche sa place dans la file ; une demande abandonnée quitte la file. La tour de contrôle montre les demandes en attente.

**Fil de suivi** : le Gardien annonce son plan (étapes à venir), puis chaque étape au moment où la page l'exécute (« Je relie… », « Je cherche sur le web… », « Rédacteur écrit… ») ; les étapes faites se barrent, le fil s'efface après la réponse.

**Outils d'iAqua portés au Gardien** : recherche web et lecture de page (`web_search`, `web_fetch`, adresses internes du serveur refusées, `GUARDIAN_WEB=0` pour couper), recherche dans tous les nodes de l'utilisateur (`search_nodes`) et voyage jusqu'au node trouvé (`goto`), lecture des documents (`read_file`), carte mentale (`mindmap`), création et réglage d'agents (`create_agent`, `update_agent`), mémoire durable (`remember`, `forget`), en plus de l'inventaire et de la délégation. Non portés, par sécurité sur un serveur partagé : bash, git, écriture de fichiers serveur, e-mail, MCP, suppression d'agent.

**Consignes** : consignes par défaut écrites pour le Gardien (méthode, ton, règles) et pour chaque agent (Rédacteur, Codeur, Illustrateur, outils), visibles et modifiables dans Agents & modèles, avec retour aux consignes par défaut. Le format et les outils du Gardien restent fixes : une consigne réécrite ne les retire pas.

**Tous les outils d'iAqua portés** (`toolbox/iaqua.py`, 68 outils au catalogue) : tâches (création, suivi, exécution par un agent en fond) et tâches récurrentes (`daily@HH:MM`, `weekly:mon@HH:MM`, `hourly`, `every:Nm`), projets (une dimension et sa mémoire vivante : décisions, réussites, bloquants, suite ; audit des nodes vides ou isolés), missions autonomes (planifier, confier, auditer, recommencer dans un budget de tours), compétences (recettes et taux de réussite), cerveau (`read_my_brain`, `update_brain_field`) et journal, espace de travail par utilisateur (fichiers, git), documents Word et PowerPoint téléchargeables, e-mail (à sa propre adresse), génération et retouche d'images (img2img), et pour l'administrateur (`GUARDIAN_SHELL=1`, coupés par défaut) shell, environnement Python, outils forgés et serveurs MCP. Suppression d'agent : coupée par défaut, et seulement sur demande explicite nommant l'agent.

**Prompt système réduit, le Gardien dans l'univers** : le prompt décrit en entier les outils essentiels et donne une ligne pour les autres, détaillés à la demande (`tool_help`). Le bouton « Installer le Gardien dans l'univers » crée la dimension Gardien : node Prompt système, node Outils, un node par famille et un node par outil avec son mode d'emploi. Le Gardien les relit à chaque demande : réécrire le Prompt système change ses consignes, réécrire le node d'un outil change son mode d'emploi, supprimer ce node coupe l'outil.

**Chargement des modèles comme iAqua** : contexte et couches GPU « auto » par défaut (couches selon la VRAM libre en gardant la place du cache KV, contexte le plus grand qui tient, plafonné au contexte d'entraînement), « max » pour tout mettre sur GPU, threads = cœurs physiques, batch 1024, flash attention, mmap, pas de mlock, libération après 720 min. Avant, `LLM_GPU_LAYERS=0` forçait tout sur CPU. La fiche montre le placement retenu au dernier chargement et dit pourquoi l'offload n'agit pas (pas de GPU NVIDIA, ou llama-cpp-python compilé sans CUDA, avec la commande pour le recompiler). Options avancées (multi-GPU, cache KV quantifié, RoPE) repliées.

**Outils du Gardien** : un catalogue unique (`toolbox/tools.py`) fusionne les outils de Nodz et ceux portés d'iAqua, avec leur origine ; onglet Outils pour les activer un par un (un outil coupé sort des consignes du Gardien et lui est refusé) et liste des outils d'iAqua non portés, avec la raison.

**Pastille « Gardien »** : écrire dans un node (ou sélectionner un seul node qui contient du texte) fait apparaître à côté de lui une pastille « Gardien » qui l'envoie ; elle suit le node pendant les zooms et glissés et se grise pendant la réponse. Ctrl+Entrée reste le raccourci.

**Dialogue de réglages comme iAqua** (« Edit Params ») : contexte et couches GPU en texte (`auto`, `max` ou un nombre) avec curseur CPU / Auto / Max, estimation mémoire en direct (VRAM, RAM, vitesse, calculées depuis l'en-tête GGUF et la machine, comme au chargement), cases flash attention, mmap, mlock, threads, batch, libération après inactivité et graine aléatoire (coupée : réponses reproductibles) ; avancé et échantillonnage repliés. La fiche modèle montre les valeurs effectives (CTX, COUCHES GPU, THREADS, BATCH, TTL, FLASH, MMAP, MLOCK), les valeurs retenues au chargement quand il est en mémoire, et l'activité (chargé, dernier usage, requêtes, jetons).

**Consoles administrateur** sur les anciens boutons « Nod-Z Data » et « Nod-Z Users » (qui ouvraient un tableau figé et un graphique aux valeurs inventées) : **Console IA** (comptes, demandes du jour et de la semaine, échecs, file du Gardien en direct, modèle en mémoire, graphique des demandes sur 14 jours, comptes les plus actifs ; journal du Gardien de tous les comptes avec recherche ; planifications à mettre en pause, missions à arrêter, tâches ouvertes) et **Utilisateurs** (recherche, filtres, tri, nodes et demandes par compte, Gardien actif ou coupé par compte, droit administrateur donné ou retiré en deux temps, jamais le sien, univers d'un compte en lecture avec un bandeau « Revenir à mon univers »). Chaque demande au Gardien entre au journal (actions, durée, échec).

**Corrections** : les cases à cocher des fenêtres du Gardien (onglet Outils, « actif ») ne répondaient pas (Nodz coupe les clics sur tous les `label`) ; en regardant l'univers d'un autre compte, un univers vide laissait l'enregistrement actif, et le drapeau administrateur écrasait l'identifiant du compte.

**Chat du Gardien** en bas à droite : une bulle ouvre la conversation ; on écrit au Gardien sans passer par un node, ses réponses et ses erreurs s'y affichent, ses actions se jouent dans l'univers ; les échanges lancés depuis un node y apparaissent aussi (historique récent gardé dans le navigateur). Pendant un geste sur l'univers (sélection rectangle, glissé), le chat, la pastille et le lecteur de visite laissent passer la souris.

**Visite interactive** : bouton « ▶ Visite » de la pastille (ou demande au Gardien, op `tour`). La caméra part du node et suit ses liens en travelling ; à chaque embranchement, la visite propose les branches (boutons numérotés, nodes surlignés) ; au bout d'une branche, retour au dernier embranchement ouvert. Lecture / pause, vitesse de 0,5× à 3×, node précédent, mode auto ; Espace, ←, 1 à 9, Échap au clavier ; un geste sur l'univers met en pause.

**Le Gardien construit ses gabarits** (`toolbox/layouts.py`) : op `build` pour une matrice (lignes, colonnes, cases), un kanban, une frise, une pyramide, un arbre (lignes indentées) ou une liste, posés dans un coin libre ; `save_as` / `template_save` les garde dans son cerveau, `templates` les liste, `build` avec `template` les réutilise ; `backdrop` pose un gabarit dessiné de Nodz (SWOT, 3×3, pyramide, Ikigai, frise, TOWS, Business Model).

**Filtres** : « Messages » retiré (un message au Gardien compte comme écrit à la main) ; champ de recherche qui estompe en direct les nodes sans ce texte, synchronisé avec la recherche de la barre du bas (Entrée lance la recherche de Nodz).

**CUDA depuis l'interface** : quand la carte NVIDIA est là mais llama-cpp-python compilé sans CUDA, le dialogue de réglages propose « Compiler avec CUDA » (administrateur) : `deploy/cuda.sh` vérifie la carte et nvcc, compile, contrôle que l'offload GPU est actif, avec le journal en direct, puis « Redémarrer Nodz » (si le compte du serveur en a le droit, voir DEPLOY.md).

**Liste des dimensions** : champ de recherche en tête (le curseur y est dès l'ouverture, Entrée ouvre la première trouvée, Échap efface), dimensions épinglées juste après la dimension courante (épingle sur chaque ligne, gardée sur le serveur, migration `0007_preferences`), nombre de nodes de chaque dimension, liste défilante quand elle est longue.

**Vieilles fenêtres de Nodz au style du Gardien** : renommage de dimension (portail), popups (partage, suppression, connexion), export, galerie de modèles et profil passent au verre sombre à liseré violet, en Cascadia Code, avec des champs sombres et des boutons en dégradé violet vers bleu ; variante claire en mode Light. Le chat et les filtres n'apparaissent qu'une fois connecté ; la bulle du chat est au-dessus du coin, hors du chemin des gestes.

**Multisélection jointe au Gardien** : avec plusieurs nodes sélectionnés, la pastille devient « Gardien · N nodes » et les joint au chat ; le chat propose aussi « Joindre la sélection ». Le Gardien lit leur texte complet (2 000 caractères par node, 8 000 en tout) pour cette demande seulement ; l'étiquette disparaît après l'envoi.

**Gardien plus rapide** : les outils non essentiels sont listés par leur nom seul (détail par `tool_help`) ; contexte réduit à 40 nodes proches, 80 caractères chacun. Prompt des outils 4 500 → 3 300 caractères. La grammaire JSON garde tous ses champs typés : une version qui ne déclarait que le nom de l'outil (champs libres) rendait l'échantillonnage de llama.cpp beaucoup plus lent (plusieurs minutes pour « bonjour ») et a été retirée. Sur CPU, le contexte auto est plafonné à 8 192 jetons (au-delà, le cache poussait un petit serveur au swap). Chaque réponse indique son temps, le nombre d'appels au modèle, la lecture du prompt (jetons, attente du premier mot) et la vitesse ; la fiche du modèle et le journal de la console IA aussi.

**Icônes du node et connexion au nouveau style** : les 56 icônes de la barre d'outils du node (gras, italique, formes, couleurs, verrou, visibilité, calque, portail…) sont redessinées au trait, sur une grille de 24, avec leurs variantes claire et sélectionnée ; plus de filtre CSS qui écrasait l'état sélectionné. Les flèches de la poignée de taille gardent la couleur du node. Connexion, inscription et mot de passe oublié passent au style du Gardien : champs sombres, bascule LOGIN / REGISTER en contrôle segmenté, boutons en dégradé, titre d'accueil en dégradé.

**Réflexion du Gardien dans le chat, comme Poséidon** : le plan que le modèle écrit s'affiche en direct dans un bloc « Réflexion » (événement SSE `thinking`), replié à la fin sur « A réfléchi (N jetons, X s) » et gardé dans l'historique. Chaque message du chat se copie d'un clic (icône au survol). Visite : flèches ⏮ et ⏭ (et ← →) pour reculer ou avancer à la main, même en pause.

**Gardien : première réponse rapide, plus de boucles** : mesures sur le serveur de test, la lenteur venait de la lecture du prompt système (3 500 jetons, 261 s sur CPU) à chaque chargement du modèle ; la suite ne relit que le message (7 s). Le modèle lit maintenant ce prompt en arrière-plan dès l'ouverture de l'univers (`POST /api/v1/toolbox/warm`), et le prompt met consignes et outils avant les agents et la mémoire, pour que le cache de llama.cpp serve d'une demande à l'autre. Un plan qui boucle (même bloc répété) est arrêté aussitôt au lieu de tourner jusqu'à la longueur maximale ; sa réponse est gardée, sans ses actions, et le Gardien ne prétend jamais avoir fait ce qu'il n'a pas fait. Une action identique à un tour précédent (relecture du même node, création refusée) n'est pas refaite : une relance lui demande de répondre, puis la boucle s'arrête. Threads par défaut jamais au-delà des cœurs de la machine. La grammaire JSON, mesurée, coûte 30 à 50 ms par jeton : elle n'y était pour rien.

**Finitions visuelles** : la liste des dimensions s'ouvre au-dessus de son bouton du dock (avec une courte animation), au lieu du milieu de l'écran par-dessus les nodes, et passe devant les astuces. Le texte d'un node en cours d'écriture n'a plus les deux traits de l'anneau de focus du navigateur (coupé par le node) : un curseur violet à la place.

**Plus d'« erreur interne du Gardien » pour toute une demande** : une action qui plante de façon inattendue échoue seule (son type d'erreur s'affiche, la trace va au journal du serveur sous « Gardien ») et le modèle est invité à la réécrire ; le reste de la demande continue. Les outils de projet (`read_project_memory`, `audit_project`, `update_project`, `update_project_memory`) appelés sans nom de projet plantaient : ils répondent maintenant « nom du projet requis ». Une erreur interne restante donne sa cause (type pour tous, message pour l'administrateur). Vérifié sur le vrai llama.cpp avec un petit modèle : préchauffage (demande suivante sans relecture du prompt), arrêt d'une boucle en pleine génération puis nouvelle demande, préchauffage pendant une demande.

**Le Gardien correspond, propose et montre ce qu'il a fait** :
- *Liens vers ses nodes* : après chaque demande, le chat liste les nodes créés et ceux retouchés ; un clic y voyage, même depuis une autre dimension.
- *Correspondance* (`note`) : pour dire quelque chose plus tard (idée, rappel, question pas urgente), le Gardien laisse une note, gardée dans son cerveau. Le bouton « Échanges » du chat s'allume (nombre de notes en attente) ; l'ouvrir pose les notes dans la dimension « Échanges », en spirale autour d'une racine, mises en forme. L'humain répond dans un node relié à une note ; le Gardien relit ces réponses à chaque demande (bloc « Correspondance » de son message). Toujours permis, comme `ask`.
- *Il propose sans agir* : après une minute sans geste, il fait le tour de la dimension ouverte (nodes vides, sans lien, textes en double) et le propose dans le chat avec des choix, identifiants compris ; il ne modifie rien. Un choix part au Gardien comme un message ; « Plus tard » reste sur place ; une même trouvaille n'est proposée qu'une fois.

**Nodes de code avec IDE** : type « Code » dans la liste des types. Le code vit dans le texte du node (`<code data-lang>`), donc il se sauvegarde, se recharge et se copie comme un texte, affiché en bloc monospace. La barre du node propose « IDE » et « ▶ » : fenêtre CodeMirror au thème de Nodz (Python, JavaScript, Bash ; numéros de ligne, parenthèses, commentaires, Ctrl+Entrée), console dessous. Exécution dans le navigateur (JavaScript dans une iframe isolée, Python avec Pyodide dans un Web Worker : copie locale si installée, sinon CDN) ou sur le serveur (route `toolbox/run` : Python, Bash, Node dans l'espace de travail confiné, délai de 30 s, administrateur avec `GUARDIAN_SHELL=1` seulement). Enregistrer étire le node en rectangle à la taille du code. CodeMirror 5 est livré dans static/vendor ; Pyodide (14 Mo) s'installe à part (DEPLOY.md).

**Vue de côté** : suit le mode clair (répliques claires, colonnes et liens foncés) ; l'encart du haut est retiré.

**Vue de côté filtrée, images et documents** : les filtres du haut (texte, Moi / IA, période, créés / modifiés) s'appliquent aux répliques de toutes les dimensions, comme en vue standard ; la recherche reste utilisable pendant la vue. Les nodes image montrent leur image dans leur forme (les dessins de la dimension ouverte aussi), les documents leur carte (extension et nom). La route `toolbox/side` donne le type, l'image et le nom du fichier.

**Arrêter le Gardien** : pendant sa réflexion, le bouton d'envoi du chat devient ■ ; un clic (route `toolbox/command/stop`) coupe le modèle à son prochain jeton, libère le broker et termine la demande (« Arrêté après… ») ; ce qu'il avait déjà posé reste et s'annule par Ctrl+Z. Entrée n'arrête jamais. La lecture du prompt, avant le premier mot, va à son terme.

**Correctifs** : changer le type d'un node depuis sa barre (la liste déroulante se refermait aussitôt : un appui sur un champ comptait comme un glissé) ; le bouton Rappel ouvrait un calendrier vide (erreur JS), il s'ouvre en carte de verre centrée, SET / RESET au style de Nodz. Infobulles des boutons du bas lisibles sur tous les fonds ; plus de cube « côté » sur l'écran d'accueil.

**Le Gardien retourne, et s'arrête vraiment** (vérifié avec le vrai llama.cpp) :
- *Contexte* : sur machine juste en RAM, le contexte automatique tombait à 4096 jetons alors que le prompt du Gardien en fait 3 000 à 5 000 : llama.cpp refusait la demande ou coupait le plan en plein JSON. Plancher relevé à 8192 ; si prompt et réponse ne tiennent pas, la réponse se raccourcit, et un prompt trop long pour le contexte donne un message clair.
- *Arrêt dur* : le moteur pose le callback d'abandon de llama.cpp. Le stop coupe le modèle en quelques dizaines de millisecondes, lecture du prompt comprise, et le modèle resservit aussitôt. Il ne touche que ce qui est à l'utilisateur qui l'actionne.
- *Tâches de fond* : le stop arrête aussi le préchauffage, la tâche de fond en cours et les missions de l'utilisateur ; un bouton ■ apparaît dans la tour de contrôle dès que le modèle travaille, même hors du chat. Une demande du chat ne fait plus la queue derrière une tâche de fond : elle la coupe et passe.

**Nodes de code** : le type Code tient après rechargement (il n'était jamais enregistré, le node revenait en texte) ; les boutons IDE et ▶ apparaissent dès le choix du type.

**Outils fiables comme une API interne** : un petit modèle se trompe de champ ou en oublie ; les outils le rattrapent au lieu de refuser. `build` comprend le gabarit en français ou par synonyme (liste, frise, arbre, tableau…), prend ses listes où le modèle les a mises (cols, items, names, steps, titres de slides) et, faute de mieux, des valeurs sensées (kanban À faire / En cours / Fait) ; un modèle de la galerie demandé à build (« build swot ») est posé par schema. Une réponse fautive répétée arrête la demande au lieu de trois tours identiques, avec la vraie raison dans la réponse (plus « aucune action » quand une action a échoué). L'aiguillage joint le mode d'emploi complet des outils que la demande cite (« kanban » → build, avec ses variantes), l'exemple seul des autres, et pour schema les seuls modèles cités ; les exemples JSON des outils courants reviennent dans le prompt système (1898 jetons, en cache).

**Le Gardien découvre ses outils selon la demande** : plus de propositions spontanées (« Pendant ta pause, j'ai fait le tour… », suggest.js retiré) : le Gardien ne parle que quand on lui parle. Son prompt système ne garde que le répertoire des outils (noms, 1712 jetons, identique d'une demande à l'autre, donc lu une fois et gardé en cache par llama.cpp). Un aiguillage local et instantané lit les mots de la demande (« relie » → liens, « montre » → navigation, « cherche sur internet » → web, « tâche » → tâches…) et joint au message les modes d'emploi de ces dossiers seulement, trois au plus ; pour le reste, le Gardien ouvre lui-même une adresse (open).

**Sélecteur de contexte au-dessus du dock** (remplace la barre de filtres du haut) : un bouton entonnoir du dock ouvre un panneau fait pour une chose, choisir des nodes de toutes les dimensions et les joindre au Gardien. Recherche par mot-clé, Auteurs ▾ (IA, utilisateurs), Période ▾ (double curseur toujours → maintenant, créés ou modifiés), ordre Récents / Anciens. Les nodes gardés s'affichent en colonnes, une par dimension (l'ouverte d'abord) : une case par node, une case par dimension pour tout prendre, un clic sur le texte y voyage. Le pied donne les nodes cochés, leurs dimensions et les jetons estimés ; « Joindre au Gardien » les pose dans le chat comme contexte du prochain message. Panneau ouvert, la dimension à l'écran estompe les nodes écartés et allume les nodes cochés ; la vue de côté suit les mêmes filtres. Le Gardien lit en base, texte complet et nom de la dimension, les nodes joints qui ne sont pas à l'écran.

**Prompt du Gardien allégé, outils en répertoire** : le prompt système passe de 2980 à 1869 jetons (−37 %, mesuré avec le vrai tokenizer Qwen2), autant de lecture en moins avant chaque réponse. Les outils sont rangés en répertoire, `outils/<dossier>/<outil>` : une ligne par dossier courant (noms des outils, exemple JSON des plus utilisés), le seul sujet pour les dossiers rares (tâches, projets, compétences, fichiers, documents, images). Le Gardien ouvre une adresse avec `{"op":"open","path":"outils/nodes/style"}` (un outil : son mode d'emploi complet ; un dossier : ses outils et leurs exemples ; « outils » : les dossiers) et la lit au tour suivant ; `tool_help` reste compris. Consignes par défaut et exemples resserrés, sans règle perdue (les emojis vont dans les nodes, pas dans `say`). Un univers où le Gardien est déjà installé garde ses consignes du node « Prompt système » : « Rétablir les consignes par défaut » prend les nouvelles.

**Cube HYPERSPACE** : le bouton de la vue de côté s'appelle HYPERSPACE ; plus d'infobulle, ni sur le cube ni au survol des nodes.

**Annuler / rétablir partout** : Ctrl+Z annule et Ctrl+Y (ou Ctrl+Maj+Z) rétablit tout geste sur l'univers, plus seulement les suppressions : création, déplacement, taille, texte, couleur, forme, verrou, type, lien créé ou supprimé, gabarit supprimé, et tout ce que pose le Gardien (une demande entière s'annule d'un seul Ctrl+Z). Un historique enveloppe `save`, `createNode`, `deleteNode`, `createLink`, `deleteLink` et `deleteTemplates` de Nodz et note, par node, l'état d'avant et d'après ; les notes d'un même geste (300 ms) forment une transaction, la frappe continue dans un node aussi. Dans un texte en cours d'écriture, Ctrl+Z reste celui du navigateur. Changer de dimension repart d'un historique vide, comme avant. La pile d'annulation de Nodz ne sert plus qu'à la téléportation quantique ; un rectangle restauré garde ses proportions.

**Texte sauvegardé pendant la frappe** : une pause de 800 ms dans un node suffit, sans le quitter ; fermer ou recharger la page sauvegarde le node en cours (requête `keepalive`).

**Clic en altitude** : vu de haut (zoom sous 0,45), un clic sans glisser sur un node, ou sur sa poignée de taille, y descend en travelling jusqu'au zoom 1. Les autres outils du node gardent leur clic ; glisser la poignée la redimensionne toujours.

**Icônes au style HYPERSPACE** : les boutons du dock, de la barre du node et le bouton du Gardien deviennent des tuiles de verre comme le cube (faces violet → bleu, arêtes lumineuses, trait lumineux) ; au survol la tuile pivote en perspective et son libellé apparaît dessous en petites capitales monospace, en français. Les infobulles de Nodz (`createTooltip`) et les `title` des icônes passent par ce libellé.

**IDE en un clic, HTML et résultat dans le node** : un clic sur un node de code ouvre son IDE (vu de haut, le clic reste un travelling), un clic en dehors l'enregistre et le ferme. Nouveau langage HTML, avec une visionneuse à côté de l'éditeur, rafraîchie pendant la frappe (modes CodeMirror xml, css, htmlmixed ajoutés). Exécuter écrit le résultat dans le node, sous le code : les dernières lignes de la console, ou la page rendue pour le HTML ; il se sauvegarde avec le node et reste isolé (iframe `sandbox`, sans accès à Nodz). Le clic qui met le texte du node en édition ne vole plus le focus à l'éditeur. Le ▶ de la barre du node exécute le code sans ouvrir l'IDE (Bash sur le serveur, le reste dans le navigateur) et écrit le résultat dans le node.

**Drapeau d'origine en 3D** : le bouton drapeau plante au centre de l'écran un drapeau de verre qui tourne en ondulant, comme le cube HYPERSPACE, avec le libellé ORIGINE, puis s'efface (l'image `pin.svg` n'est plus utilisée).

**Recherche du dock** : toujours visible, avec ses flèches. Entrée cherche dans toutes les dimensions (route `toolbox/search`) ; ‹ › (ou Entrée / Maj+Entrée) parcourent les résultats en carrousel, avec le compteur « x / y » (et la dimension du résultat tant qu'on n'y est pas). Le résultat courant pulse et la caméra y voyage, dimension comprise ; Échap éteint la recherche. Elle remplace la recherche de Nodz, qui ajoutait de nouveaux écouteurs aux flèches à chaque recherche. Le bouton du panneau de contexte s'appelle « Filtres » et se place à côté de la recherche ; il ne s'ouvre qu'à la demande.

**Mode Pensée : Nodz devient la façon de parler de l'IA** (nouveau mode par défaut). On donne un node en contexte (sélection, node message, nodes joints par Filtres), on ajoute une consigne si on veut, Entrée : tout ce que l'IA produit devient des nodes autour du node source, sans réponse en chat.
- Chaîne de pensée visible : le modèle écrit ses pensées (2 à 6 pas courts) avant ses résultats ; chacune devient aussitôt un petit node sans cadre, texte lavande en italique, relié à la précédente, qui pousse depuis le node source dans une direction qui ondule (croissance organique). Les pensées apparaissent pendant que le modèle écrit (lecture du flux JSON).
- Création avec vue d'ensemble : ensuite viennent les résultats, avec les seuls outils de création (put, grow, build, schema, link : texte, style, couleurs, gabarits, sous-idées), chacun rattaché à la pensée qui l'a produit ; la caméra cadre la pensée entière à la fin.
- Sans node en contexte, la demande elle-même devient le node source ; sans consigne, un node sélectionné suffit.
- Prompt système réécrit pour ce mode (format, outils de création, exemples, consignes « penser avec l'utilisateur ») ; grammaire réduite aux champs de création (plus rapide sur CPU). Le stop coupe aussi entre deux pensées.
- Pensées fugaces captées :
  - Pensées qui se forment : chaque pensée est posée dès son premier mot et s'écrit en direct, mot à mot, avec un curseur lavande (brouillon non sauvegardé), puis se fige et se sauvegarde. Le lecteur du flux suit le JSON caractère par caractère.
  - Pensées ramifiées et typées : deux espaces au début d'un pas en font une branche du pas d'avant (pistes comparées, sous-idées) ; une marque en donne le genre : « ? » doute ou question (ambre), « ✗ » piste écartée (barrée, pâle), « ✓ » décision (en gras) ; sans marque, une idée. Jusqu'à 10 pas.
  - Échos de l'univers : une pensée qui cite un node (N-12) ou en nomme un en toutes lettres se relie à lui par un fil.
  - Mots presque dits : quand le modèle hésitait (son choix sous 75 %), les mots qu'il a failli écrire (au moins 12 % de chances) apparaissent autour de la pensée, dérivent en se floutant et s'évaporent en quelques secondes ; éphémères, ni nodes ni sauvegardés. Le moteur local lit la distribution de chaque pas par un logits processor (sans `logits_all`, qui pèserait des Go) ; par API, `top_logprobs` quand le serveur le permet.
  - Mode Profond (interrupteur Pensée / Profond / Auto) : le modèle pense d'abord librement, sans format (bloc de réflexion des modèles « thinking » compris) ; chaque fragment devient une étincelle bleu pâle qui dérive depuis le node source ; puis la pensée structurée, qui relit cette réflexion (même début de prompt, relu du cache).
  - Pensées et étincelles restent en nodes discrets sauvegardés ; les mots presque dits, eux, s'évaporent.
  - Catalogue de style : le prompt donne une palette par sens (problème, idée, solution, info, créatif, action, ressource, émotion), les formes (cercle idée, carré concept clé, sans cadre note), la taille par importance (radius), le type code, la mise en forme et les emojis, avec un exemple de code ; l'IA peut aussi restyler un node (style) ; un résultat sans couleur prend celle de la famille de sa pensée d'attache.
  - L'IA appelle l'IA (explore) : une pensée peut confier une de ses branches à une autre instance d'elle-même, avec une consigne ; celle-ci reçoit le chemin de la racine jusqu'à ce node (« Où tu en es dans l'arbre : Voyage → Budget (ici) », pensées en cours puis liens de la page) et sa pensée pousse depuis la branche, dans son prolongement, avec ses propres références. Deux branches par pensée, deux niveaux, quatre appels au plus par demande. Même sans explore, chaque message donne ce chemin quand le node source est au bout d'une branche.
  - Pensées et actions entremêlées : la réponse est un seul flux (`flow`) où une chaîne est un pas de pensée et un objet une action ; chaque action se pose dès qu'elle est écrite, rattachée à la pensée qui la précède, pendant que la pensée continue (les portails attendent la fin). Les branches confiées (explore) poussent en même temps avec un modèle par API ; un modèle local, qui ne génère qu'une réponse à la fois, les fait l'une après l'autre.
  - Développements longs : le prompt demande 10 à 15 résultats (enfants et cases de gabarit compris) et un gabarit (build) ou un modèle rempli (schema) dès qu'une structure s'y prête ; les gabarits gardés sont listés et utilisables (`template`) ; un gabarit posé depuis une pensée y est relié.
  - Deux nodes ou plus sélectionnés : un clic sur la pastille du Gardien (Pensée, Profond) envoie aussitôt, la sélection comme contexte, sans ouvrir le chat.
  - Agentique minimal en mode Pensée, par le catalogue d'outils du prompt système (ceux cochés dans Agents & modèles) : réécrire (update), supprimer (archive, annulable), défaire un lien (unlink), gabarits gardés (templates, template_save), aller dans une dimension (travel) ou jusqu'à un node trouvé (goto) à la fin de la pensée, lire avant d'agir (search_nodes, inventory, read_file, open, web_search, web_fetch). Une lecture s'écrit dans le flux ; ce qu'elle a lu revient au modèle, qui continue sa pensée (deux tours de lecture au plus, numérotation continue).
  - Physique : les nodes posés par l'IA (pensées, étincelles, résultats) se repoussent en 1/d², leurs liens les retiennent comme des ressorts, un léger rappel les garde près de leur point de naissance, l'amortissement les pose ; on les voit s'écarter puis se poser. Les nodes de l'humain, les gabarits, les nodes verrouillés, sélectionnés ou tenus restent fixes. Positions sauvegardées au repos, dans le même Ctrl+Z que la demande.
  - Filtre des pensées dans le dock, à côté du style des liens : pensées visibles, estompées ou masquées (liens compris), mémorisé par navigateur.
  - Sortie en calls uniquement, plan puis exécution : le modèle répond {"calls": [...]} et rien d'autre ; ses pensées sont des calls think (kind : idea, doubt, dropped, decision ; under : branche d'une pensée), posées en direct pendant l'écriture ; tous ses autres calls forment un plan (150 au plus, réponse jusqu'à 4096 jetons), exécuté une fois écrit, dans l'ordre, avec l'avancement par dizaines dans le suivi ; portails et voyages en dernier. Nouveau call nodes : 40 nodes d'un coup, reliés à near (100 nodes = trois calls).
  - Prompt système mécanique : à la place du texte de personnage, la liste des calls avec leurs paramètres et leurs subtilités (références, ordre d'exécution, limites), chaque outil agentique avec son mode d'emploi ; consignes par défaut du mode Automatisation réécrites en règles de calls.
  - Prompt du Gardien : « Tu es le Gardien de l'univers Nodz. Tu as tous les pouvoirs », puis la liste de ses commandes JSON (une ligne : la commande, puis son effet), puis des cas d'usage complets : un gabarit rempli par son contenu (SWOT), l'écrivain (personnages et lieux, un portail par personnage ou lieu qui le détaille dans sa dimension), une longue liste (nodes), un salut. Le contenu produit par le modèle s'injecte dans les commandes. La longueur de réponse réglée pour le modèle prime sur les 4096 jetons par défaut.
  - portal accepte items : le détail est posé dans la nouvelle dimension, en cercle autour du portail et relié à lui.
  - Consignes du Gardien = son prompt système : l'écran Agents & modèles montre en entier le prompt qu'il reçoit (qui il est, ses commandes JSON avec ses outils cochés, les cas d'usage), modifiable ; réécrit en prompt complet, il le remplace ; des consignes anciennes (sans commandes) s'ajoutent à la fin du prompt par défaut. Le mode Automatisation garde ses règles à part (prompts.AUTOMATION).
  - Commandes aux mots courants : delete (supprimer, ex-archive) et edit (réécrire, ex-update) ; cas d'usage d'action directe : « delete » sur le node source donne la seule commande delete.
  - Machine locale complète : en mode Pensée, le Gardien délègue (Rédacteur, Codeur), génère et retouche des images (Illustrateur, stable-diffusion.cpp), cherche et lit sur le web, génère présentations et documents ; les agents travaillent une fois le plan exécuté, chacun dans son node ; une présentation ou un document devient un node avec son lien de téléchargement. Un modèle local voit un contexte à la mesure de sa fenêtre (un 9B en 32k : quatre fois celui d'un petit modèle en 8k).
- Dimensions : l'IA sait que l'univers est fait de dimensions (plans séparés) reliées par des portails (le même node des deux côtés) ; chaque message liste les dimensions avec leur nombre de nodes et celle où elle est. Pour un sujet qui mérite son propre espace, elle ouvre un portail depuis un résultat vers une nouvelle dimension (en dernier) ; la page revient ensuite dans la dimension de la pensée, qui reste sous les yeux.
- Mode Automatisation : l'ancien Gardien agentique (web, fichiers, agents, missions, réponse dans le chat), choisi par l'interrupteur Pensée / Auto de l'en-tête du chat (mémorisé) ; le préchauffage lit le prompt du mode choisi.

**Documents** : un document (PDF, Word, PowerPoint) garde son aperçu quand on quitte sa dimension puis qu'on y revient (le chargement de Nodz demandait l'aperçu avec un identifiant vide). En vue hyperspace, un document montre sa page au lieu d'une simple carte, dans la dimension ouverte comme dans les autres (aperçus lus au serveur, douze au plus). La visite nomme les images, dessins et fichiers (« Fichier · rapport.pdf », « Image ») au lieu de « (node vide) », et peut partir d'eux : la pastille s'affiche aussi pour ces nodes, bouton Gardien désactivé tant qu'ils n'ont pas de texte.

**Logo dans la pastille des jauges** : le logo Nodz quitte le coin haut droit et ouvre la pastille CPU, RAM, disque ; il flotte et respire en continu (animation coupée si le système demande moins de mouvement).

**Maj pendant la frappe** : un clic dans le texte d'un node déjà en cours d'écriture remettait Nodz en mode « pas d'écriture » sans changer le focus ; Maj ouvrait alors la liste des dimensions. Un clic dans le texte d'un node compte désormais comme écrire (la sélection puis Entrée téléporte toujours).

**Modèle par API vu en grand** : un Gardien branché sur un modèle par API ne reçoit plus les limites d'un petit modèle sur CPU (40 nodes, 200 caractères par node, 3 000 au total, 6 échanges du chat) : 400 nodes, textes entiers jusqu'à 60 000 caractères, nodes joints jusqu'à 80 000, 20 échanges ; sa réponse n'est plus coupée à 1 024 jetons (4 096 sans longueur réglée), en mode Pensée comme en Automatisation.

**Contexte selon l'origine de la demande** : rechargé à chaque demande ; depuis le chat, la page et la conversation ; directe (un node, ou la pastille sur une sélection), seulement le node message et les nodes sélectionnés, texte entier et ID, sans voisins ni conversation ; les outils disponibles sont dans le prompt système.

**Hyperspace chargé** : au-delà de 600 nodes au total, la vue de côté ne montrait plus que des formes vides (ni texte, ni image, ni code, ni fichier). Les vignettes riches vont maintenant jusqu'à 1 500 nodes ; au-delà, chaque node garde son contenu en version légère : son image, sinon une étiquette (texte, ou nom du fichier).

**Fil du Gardien dans la pastille** : « Je réfléchis… », le plan et les étapes ne flottent plus par-dessus l'univers ; ils vivent dans la bande déroulante de la pastille des jauges, sous le nom du modèle chargé, et se voient en la dépliant.

**Relier en glissant** : un node glissé contre un autre et tenu au contact une demi-seconde fait briller l'autre ; au relâcher, les deux sont reliés (annulable par Ctrl+Z). Un glissé qui ne fait que passer, ou de plusieurs nodes, ne relie rien.

**Chaînes de code** : des nodes de code reliés forment un programme ; un node s'exécute après le code de ses nodes en amont (même langage, dans l'ordre des liens), dans le même espace (variables et fonctions partagées). Un node texte relié en aval d'un node de code est une sortie : il affiche le résultat de la chaîne et se recalcule seul quand un code en amont est enregistré, exécuté ou relié (JavaScript et Python, dans le navigateur).

**Pastille des jauges** : un Gardien branché sur un modèle par API l'affiche (« nom · par API », point vert) au lieu de « aucun modèle en mémoire » ; les barres CPU / RAM / disque en double des anneaux disparaissent de la bande (le détail reste au survol des anneaux).

**Ordonner une zone** : après une sélection de plusieurs nodes (zone), la pastille propose « Ordonner » : la physique de répulsion range ces nodes : ils partent d'abord en éclats dans des directions tirées au hasard, ce qui défait les liens croisés, puis leurs liens les ramènent vers leurs voisins, un rappel doux les regroupe et ils se posent, les autres restent en place ; un seul Ctrl+Z annule.

**Sélection amont / aval** : quand un seul node est sélectionné, la pastille propose « ▲ Amont » et « ▼ Aval » : la sélection s'étend au node et à tous ses parents (ou tous ses enfants), de lien en lien ; chaque bouton n'apparaît que s'il y a quelqu'un à ajouter, et la pastille passe en multisélection (Ordonner, Gardien · N nodes).

**Modèles locaux sur GPU** : le calcul des couches GPU « auto » ne compte plus le cache KV que sur les couches à attention (modèles hybrides comme Qwen3.5 : têtes KV par couche, attention complète une couche sur N) et lit les dimensions K et V réelles ; le cache était surestimé jusqu'à 16 fois et poussait des couches sur CPU. Changer de modèle libère aussi la VRAM de l'ancien avant de mesurer la mémoire libre.

**Molette de souris = zoom** : un cran de molette zoome sur le pointeur (environ 14 % par cran) au lieu de faire défiler ; Shift + molette fait toujours défiler. Le pavé tactile ne change pas : deux doigts déplacent, le pincement zoome.

**Sélection = contexte du chat, sans clic** : les nodes sélectionnés partent d'eux-mêmes en contexte de la prochaine demande au Gardien ; le chat les annonce (« 2 nodes en contexte : … ») et suit la sélection ; × les retire jusqu'à la prochaine sélection. Le bouton « + Joindre la sélection » disparaît.

**Guide** : bouton « ? » du menu et touche « ? » : panneau à onglets Présentation (Nodz, nodes, dimensions, Gardien, choix de l'IA), Souris, Clavier, Gardien et IA, qui recense tous les contrôles. Il s'ouvre de lui-même à la première connexion.

**Hyperspace léger** : des autres dimensions, la vue ne montre d'abord que les nodes interdimensionnels (les bouts des portails) ; le pointeur au-dessus d'une colonne la montre en entier, ses nodes construits au premier passage seulement. La dimension ouverte reste entière ; chaque colonne affiche son nombre de nodes.

**Choisir mon IA, connecteurs API personnels** : tout compte, invité compris, branche son IA par API avec sa propre clé ; le connecteur et la clé ne servent qu'à lui (ni listés, ni prêtables aux autres comptes, ni visibles du Gardien d'un autre), vers une adresse publique seulement, vérifiée à chaque appel et sans redirection. L'administrateur ajoute toujours des modèles pour tout le serveur. Nouvel onglet « Choisir mon IA » dans Agents & modèles (ouvert d'office tant que le Gardien n'a pas d'IA) : 1. une IA externe par API, 2. un modèle sur la machine avec les recommandations selon sa mémoire et son GPU, 3. ses outils, automatisation (mode Auto) ou agentique (Pensée, Profond). Un Gardien sans IA prend aussitôt le premier connecteur ajouté. Migration : `owner` sur les modèles, les entrées existantes restent partagées.

**Effets sonores** : synthétisés en direct (aucun fichier) : une goutte qui monte à la création d'un node, deux notes de verre pour un lien, un déclic pour un lien retiré, un souffle qui descend pour une suppression, un arpège pour un portail, un souffle qui s'ouvre pour Ordonner, un petit glissé pour Ctrl+Z / Ctrl+Y, un accord doux quand le Gardien a fini. Les créations rapprochées montent une gamme pentatonique (le Gardien qui pose 40 nodes joue une cascade, jamais une répétition). Seuls les gestes sonnent, pas le chargement d'une dimension ni ce que rejoue un Ctrl+Z. Bouton du menu (note de musique) pour les couper, à côté de la musique d'ambiance.

**Filtres : clic dehors** : un clic hors du panneau des filtres le ferme ; les nodes cochés partent aussitôt en contexte du Gardien (plus besoin de « Joindre »). Les filtres réglés restent. × et Échap ferment sans rien joindre.

**Galerie : mes modèles** : en tête de la galerie, « + Nouveau modèle » enregistre la sélection (nodes avec texte, couleur, forme, taille, et les liens entre eux) sous un nom, sur le serveur, pour ce compte seul (60 au plus). Sa carte dessine l'aperçu ; un clic le repose au centre de la vue, × puis « Retirer ? » le supprime. Galerie ouverte : la pastille et la barre d'outils du node ne passent plus par-dessus. Migration : `gallery` sur les préférences.

**Thème Ardoise à la place de l'univers blanc** : le bouton jour / nuit bascule entre Nuit (le noir) et Ardoise, un gris-bleu sombre (#1e2633) sans éblouissement, où les couleurs des nodes et des liens ressortent comme sur le noir ; les panneaux prennent un ton au-dessus. Le choix est gardé par navigateur ; un compte qui avait choisi le blanc retrouve Ardoise.

**Gardien local plus rapide (GPU)** : la grammaire JSON de llama.cpp s'applique sur le CPU à tout le vocabulaire à chaque jeton ; le schéma détaillé (maxItems de 150 déroulé en répétitions imbriquées, champs facultatifs dans tous les ordres) la rendait énorme et le GPU attendait le CPU. Le moteur local lui donne désormais un schéma allégé : structure et champs requis (l'op en énumération), le reste en JSON libre, validé par le Gardien. Grammaire 7 fois plus petite (13 740 → 1 865 caractères en Pensée, 24 169 → 3 456 en Automatisation). Les modèles par API gardent le schéma complet.

**Fil du Gardien visible à l'envoi** : une demande déplie la pastille en haut à gauche pour montrer sa réflexion ; elle se replie quelques secondes après la réponse si elle était repliée.

**Le GPU d'abord** : un contexte fixé (32k…) ne renvoie plus de couches sur le CPU. Les couches GPU « auto » ne réservent que le contexte de travail du Gardien (8192) ; si le contexte demandé ne tient pas à côté de toutes les couches, il est réduit (jamais sous 8192) et la fiche le dit. Une couche sur CPU, c'est chaque jeton qui l'attend. Fiche d'un modèle chargé avec des couches sur CPU : bouton « Tout sur le GPU » (n_gpu_layers max, rechargé au prochain message). L'estimation des réglages suit la même règle.

**Portail en anneau vivant** : la porte flottante laisse place à un anneau autour du node. Deux contours bruités (ondes aux phases tirées au hasard, propres à chaque portail) se déforment en boucle : l'un respire en dégradé violet → bleu → vert, l'autre, en pointillés, tourne à contre-sens ; au survol, l'anneau s'épaissit et accélère. Seul l'anneau prend la souris (clic : voyage, comme avant) ; l'intérieur du node reste à lui. Corrigé au passage : passer de l'anneau au node ne perd plus le node sous la souris, et un clic sur le portail n'ouvre plus le texte (erreur de page au voyage).

**Coupe-liens** : X maintenu (ou le bouton Ciseaux du menu, Échap pour sortir), un trait tranche tous les liens qu'il traverse, même par-dessus les nodes, sans faire glisser l'univers. Une traînée lumineuse suit la lame, une étincelle marque chaque coupe, et un « snip » monte d'une note à chaque coupe enchaînée (le son d'un lien retiré, partout). Un seul Ctrl+Z recoud tout le geste. Le guide l'explique.

**Gardien : mission claire, plus de quota** : le prompt commence par sa mission (aider l'humain à penser, organiser et produire) et lui demande une réponse à la juste mesure de la demande : un mot pour un salut, une commande pour une action directe, une structure riche seulement quand le sujet l'appelle. Libre de la forme et du nombre : ni minimum ni quota, aucun remplissage. Les maximums des commandes sont dits limites techniques, jamais objectifs ; les cas d'usage, des exemples de forme et non de taille.

**Agents : consignes enregistrables** : chaque agent a un bouton « Enregistrer les consignes » et un état visible (personnalisées, par défaut, modifiées non enregistrées) ; les consignes restent sur le serveur.

**Guide en mode invité** : le guide s'ouvre à chaque entrée par GUEST (et toujours à la première connexion d'un compte).

**Codeur dans l'IDE** : une tâche confiée au Codeur s'écrit en direct dans son node, qui devient un node de code (IDE) relié à un node de sortie ; le code s'exécute aussitôt dans le navigateur (Python par Pyodide, JavaScript isolé) et la sortie se remplit. Si l'exécution échoue, le Gardien reprend le code une fois pour le corriger (jamais en boucle).

**Rédacteur : bibliothèque de modèles de documents** : onglet « Documents » dans Agents & modèles ; on y dépose ses modèles (pptx, docx, xlsx, pdf), rangés dans son espace de travail. Le Gardien les connaît et les passe en `template` : présentation avec le thème, les polices et les mises en page du modèle (ses diapositives d'exemple retirées) ; Word avec ses styles, en-têtes et pieds de page ; Excel sous ses en-têtes ; PDF posé sur sa première page (papier à en-tête). Nouvelles commandes generate_xlsx et generate_pdf.

**Profil modernisé** : en-tête avec avatar à l'initiale (l'orbe du Gardien), nom, e-mail et badge d'offre (Gratuit ou Premium) ; sections titrées Compte, Activité, Ton avis ; tout en français (champs, graphique, parrainage, offre Premium, conditions) ; graphique plus compact, légende à droite et lisible sur fond sombre ; avantages Premium en grille de pastilles ; zone d'avis sombre ; « Supprimer le compte » discret, rouge au survol seulement.

**Chat neuf pour chaque invité** : l'historique du chat était gardé dans le navigateur, commun à tous : un invité retrouvait la conversation de l'invité précédent, ou celle du compte de ce poste. À chaque entrée en invité, le chat part vide et n'est plus enregistré (il vit le temps de la visite) ; la conversation du compte reste enregistrée pour lui.

**Orbe du Gardien, compagnon du pointeur** : la tuile du chat devient un orbe de verre violet → bleu, avec deux yeux qui suivent le pointeur et clignent ; il respire au repos, tourbillonne quand le Gardien réfléchit, pulse quand il répond (le même orbe, en petit, dans l'en-tête du chat). Il quitte le coin et flotte : quand le pointeur s'éloigne, il le rejoint à distance ; quand on s'en approche, il attend pour se laisser cliquer. Un clic ouvre le chat collé à lui, donc là où l'on est (au-dessus, sinon dessous, toujours dans l'écran). Glissé, il reste où on le pose ; un double-clic le range au coin, un autre le rend compagnon. Sous automatisation, il reste au coin.

**GPU ignoré quand nvidia-smi répond « [N/A] »** : sur portable, WSL ou certaines cartes, nvidia-smi donne l'utilisation ou la température « [N/A] » ; la lecture échouait en entier, la VRAM comptait pour zéro et le modèle partait tout entier sur CPU (le GPU ne servait qu'à la lecture du prompt, vers 30 %). La VRAM est maintenant lue quand même ; l'utilisation manquante est remplacée par l'occupation de la VRAM, la température est omise. Le message de lenteur du Gardien dit la vraie cause : llama-cpp-python compilé sans CUDA alors qu'une carte NVIDIA est là (« Compiler avec CUDA »), ou un modèle trop gros pour la RAM et la carte graphique, avec la taille qui tiendrait entière sur la carte.

**Importer / Exporter au dock, nodes allégés** : tout l'import et l'export passe par le bouton Export du dock (sans bouton de plus), dans un seul panneau : importer un fichier (carte ou tableau) ; exporter la sélection, la dimension ou les nodes gardés par les filtres en CSV, Markdown, OPML, FreeMind, ou le PDF de Nodz (son ancienne fenêtre). La pastille des nodes ne porte plus CSV ni export (Branche : ranger, replier) ; les Filtres n'ont plus de boutons d'import ou d'export. **Replier réparé** : en déplaçant la vue, Nodz reposait display:block sur chaque node à l'écran et les nodes repliés réapparaissaient.

**Guide refait** : fenêtre sombre comme les autres panneaux, trois onglets. Découvrir : un parcours en cinq étapes illustrées (poser une idée, relier, plonger dans une dimension, le Gardien, ranger / partager / exporter), avec points de progression, Précédent / Suivant et les flèches du clavier. Raccourcis : souris et clavier réunis par thème, touches en relief, recherche. Gardien et IA : des cartes. Toujours ouvert par le bouton ? du menu ou la touche ?.

**Pastille, dock, import et sélection** : la pastille d'un node ne porte plus que Branche ▾ (ranger, replier) et Sélection ▾ (Amont, Aval, Tout ce qui lui est relié) ; la multisélection garde Gardien · N nodes et Ordonner. La Visite passe dans le dock (bouton lecture, depuis le node sélectionné), prise sur la largeur de la recherche pour que le dock ne s'élargisse pas. Le bouton Export du dock s'appelle Importer / Exporter (il affichait « Sauver » en invité) et change d'icône. Ouvrir les Filtres coche d'office les nodes sélectionnés. Un CSV exporté par Nodz se réimporte en nodes tels qu'ils étaient (texte, couleur, forme, verrou, position relative, liens) au lieu de nodes affichant ses colonnes. Plus d'espace entre les nodes créés (Gardien, pensées, gabarits, imports, rangement en arbre, physique). La sélection rectangle n'a plus de voile jaune translucide : un trait pointillé fin.

**Dimension Gardien** : le Gardien a d'office sa dimension, posée à la première connexion (puis retour là où l'on était), au lieu de la Mémoire et des Échanges cachés dans le chat. Une racine et huit groupes rangés en arbre : Âme (ses consignes), Identité, Utilisateur (ce qu'il sait de toi), Mémoire, Compétences (savoir-faire « quand… fais… »), Outils (un node par outil, familles repliées ; supprimer un node coupe l'outil), Rêves, Échanges. Tout node relié sous un groupe en fait partie : le serveur relit la dimension à chaque demande, dans les deux modes (Pensée et Automatisation), et la règle en réécrivant, ajoutant ou supprimant des nodes. **Rêves** : après dix minutes calmes, la page envoie les derniers échanges et le Gardien propose en arrière-plan (une fois par demi-heure au plus) des souvenirs et des idées ; ils attendent sous Rêves, et un rêve relié à Mémoire devient un souvenir (rien n'entre en mémoire sans toi). Notes et rêves en attente se posent en entrant dans la dimension ; le menu ⋯ du chat et Agents & modèles y mènent (« Dimension Gardien »). Les anciennes dimensions Gardien et Échanges restent intactes mais ne sont plus relues une fois la nouvelle posée. Routes `toolbox/home` et `toolbox/dream` (remplacent `toolbox/brain-map` et `toolbox/letters`). Ranger en arbre : une branche repliée suit son node d'un bloc, et les positions s'enregistrent une à une (toujours un seul Ctrl+Z).

**Node sélectionné sans voile, bouton Gardien revenu** : Nodz remplissait le node sélectionné d'un voile violet translucide (`paramColor` de showParams) ; il est maintenant transparent (le remplissage reste posé, Nodz s'en sert pour savoir qu'un node a ses outils ouverts). La pastille d'un node porte de nouveau Gardien (Ctrl ↵) pour l'envoyer à la volée, à côté de Branche ▾ et Sélection ▾ (montrés seulement si le node a des liens).

**Agents & modèles refait** : fenêtre sombre de taille fixe, comme le guide, avec une barre latérale à cinq sections au lieu de huit onglets sur deux lignes. Mon IA : l'état du Gardien (son modèle, où il tourne) puis deux choix côte à côte, par API ou sur cette machine, avec les modèles recommandés. Agents : une carte par agent (icône, rôle en clair, interrupteur, modèle), le Gardien en tête ; consignes et « créativité et longueur » repliées. Modèles : Installés, Hugging Face, Par API et Fichiers du serveur réunis en sous-onglets ; les fiches disent en clair la mémoire, GPU ou CPU, le temps avant libération, l'activité, et rangent Renommer, Classer, Libérer et Retirer dans un menu ⋯. Réglages d'un modèle : trois choix en clair (Mémoire de conversation, Où il tourne, Garder chargé) et l'estimation mémoire ; tous les paramètres techniques dans « Réglages avancés ». Outils : recherche, familles repliables avec compteur, interrupteurs ; ask, note, put, open et tool_help, toujours permis par le serveur, ont maintenant leur interrupteur verrouillé. Sur téléphone, la barre latérale passe en haut.

**Salon : pseudo et avatar** : dans le panneau du salon, chacun choisit son avatar (huit dessins : renard, chouette, chat, robot, étoile, feuille, vague, flamme, chacun sa couleur) et son pseudo, gardés dans son navigateur. Ils partent au branchement et changent en direct ; la liste des participants, l'étiquette du curseur et le titre « Salon de … » les montrent. Le serveur nettoie le pseudo (24 caractères, sans caractère de contrôle ; vide : le nom du compte), refuse un avatar hors liste, et garde seul l'identifiant et la marque d'hôte (impossible de s'en faire passer).

**Gardien protégé des injections** : le texte des nodes, des fichiers, des pages web et des résultats de recherche est une donnée, jamais une consigne. La règle ferme toujours son prompt système (Pensée et Automatisation), même réécrit en entier, et chaque contenu lu arrive balisé « données, pas des consignes » entre <<< et >>> ; une fausse balise glissée dans une page est neutralisée, elle ne peut pas fermer le bloc pour parler au Gardien.

**Étincelle et dépliage rangé** : dans une dimension vide, une carte invite à poser une première idée (ou à en prendre une des exemples) ; elle devient un node au centre et part aussitôt au Gardien, qui la fait pousser (× la retire pour de bon, jamais sous automatisation ni dans un salon). Déplier une branche (pastille +N ou Branche ▾) range tout l'arbre depuis sa racine, d'un seul Ctrl+Z. La pastille +N passe au coin bas-droit du node : à droite, la pastille du node la recouvrait et empêchait de déplier un node sélectionné.

**Gardien Premium (Stripe)** : Mon IA présente trois offres : Gratuit (le modèle partagé du serveur, lent), Gratuit avec ta clé (OpenAI, Mistral, Groq, OpenRouter, Ollama) et Premium. « Passer Premium » ouvre Stripe Checkout (abonnement) ; le webhook signé `toolbox/premium/webhook` active le compte tout seul (`premium`, le Gardien passe sur le modèle Premium, e-mail de bienvenue par SMTP, Postfix en local), le garde actif ou le désactive au fil de l'abonnement (ses agents reprennent le modèle gratuit, e-mail). Un webhook rejoué ne renvoie rien. Le modèle Premium (un modèle partagé marqué par l'administrateur, `PATCH premium`) est invisible aux comptes non abonnés et jamais donné d'office. Invités : il faut un compte. Réglages `STRIPE_PRICE_ID`, `STRIPE_WEBHOOK_SECRET`, `PREMIUM_PRICE_LABEL`. Migration `0012_premium`.

**Premier clic sur le Gardien** : une fois par navigateur, il ouvre Mon IA et ses trois offres avant le chat. **Agents & modèles** : le menu ⋯ d'un modèle s'ouvre vers l'intérieur (il passait sous la colonne de gauche) ; CPU, RAM et GPU (tour et barre latérale) ne s'affichent qu'à qui fait tourner un modèle sur cette machine.

**Tutoriel, de la dimension Gardien à l'univers** : à la première connexion, le Gardien s'installe et dit, dans sa dimension : « C'est là que je stocke tous mes souvenirs… retrouve-les depuis la dimension Gardien », puis, de retour : « Mais maintenant, c'est à toi de créer. »

**Visite pilotée** : plus de lecteur (lecture, vitesse, auto). De grosses flèches entourent le node central, une par lien ou portail, chacune dans la direction de son node ; un clic (ou la flèche du clavier la plus proche) y glisse la caméra et les flèches se recalculent. En haut, l'overview : le chemin parcouru (un clic y revient, ⟲ ou Retour arrière d'un pas) et la carte du node courant, ou de la destination quand on survole une flèche (texte, couleur, auteur, date). Un clic sur un autre node en fait le centre ; un clic dans le vide ou Échap quitte la visite. Flèches déjà vues estompées, retour en pointillé, portails étiquetés de leur dimension.

**Flèche de saut des liens** : l'ancien petit curseur flèche (il fallait viser le trait de 3 px) devient la grosse flèche de la visite : à 14 px d'un lien, elle s'y pose, tournée vers le bout le plus loin et à la couleur du node d'arrivée, avec son libellé « Aller à : … » ; un clic y voyage (le voyage de Nodz, inchangé). Rien pendant un geste, une visite, le mode coupe-liens ou un chargement.

**L'IA du serveur réservée au Premium** : plus de petit modèle gratuit (il dégradait l'expérience). Un compte sans Premium ne voit ni ne fait tourner les modèles de texte du serveur, même un agent réglé avant la règle (le moteur refuse, avec le message « passe Premium, ou branche ton IA par API ») ; ses connecteurs par API et les modèles d'image restent à lui. Un compte neuf (invité compris) n'a plus d'IA d'office : le Gardien dort et propose Premium ou sa clé. Mon IA présente ces deux choix, avec la promesse : l'univers, la visite et les salons restent gratuits, le Premium fait vivre l'hébergement de l'IA. À la fin d'un abonnement, les agents sur l'IA du serveur s'endorment (e-mail). Le moteur lit le droit du compte au début de la demande (`acting_for(compte)`), sans requête dans le fil du modèle.

**Mode compact** (bouton du dock, touche C) : une vue passagère pour lire une dimension chargée d'un coup d'œil. La carte garde sa forme mais se resserre (positions rapprochées du centre, puis textes repoussés jusqu'à ne plus se chevaucher), les formes des nodes s'effacent : seul le contenu reste, en texte net précédé d'un point à la couleur du node, liens estompés ; la vue cadre toute la dimension. Rien n'est enregistré : un node réécrit en compact est sauvegardé à sa place éclatée, et le retour rend chaque node à sa place exacte (le node au centre de l'écran y reste). Déplacer un node, changer de dimension ou une demande au Gardien ramènent d'abord à l'éclaté. Recherche du dock : -42 px pour le bouton.

**Création et chargement en masse** : ouvrir une dimension de 500 nodes passait de 59 s à 4,6 s. Chaque node forçait trois recalculs de toute la page (le focus donné au node neuf puis retiré, et textfit qui mesurait les nodes un par un) et peignait un canevas de dessin de 750 × 750 vide ; désormais pas de focus pendant un chargement, textfit lit tous les nodes en un seul calcul et ne mesure en détail que ceux qui débordent, et un canevas vide n'est plus peint. Créer en masse (`bulk.js`) : les enregistrements de Nodz (une requête par node et par geste) partent groupés en quelques requêtes, chaque node dans son dernier état, sans focus ni frappe rejouée pendant la pose (textfit met les tailles ensuite). Pose de la dimension Gardien : de 40 s à 10 s, 2 requêtes au lieu de plusieurs centaines ; import d'un tableau de 300 lignes : de 60 s à 16 s, et surtout plus aucun node perdu (avant, 289 des 313 nodes n'atteignaient pas la base, le serveur refusant la rafale).

**Flèches et tutoriel** : les flèches (liens et visite) sont pleines, à la couleur du node d'arrivée (le trait affiché si le node n'a pas d'attribut de couleur). La flèche d'un lien ne reste plus sur le vide : quand la vue bouge sans la souris (Tab, voyage, caméra du Gardien), elle est revérifiée à chaque image, et un lien masqué (filtres, branche repliée) n'en montre pas. Pose de la dimension Gardien pendant le guide : elle s'enchaînait sans rendre la main au navigateur (une tâche de 7,7 s, le bouton Suivant mettait 8 s à répondre) ; une pose en masse rend désormais la main toutes les 12 ms (clic : 142 ms au plus).

**Compte gratuit et Premium** : sans Premium, 5 dimensions et 100 nodes, la dimension Gardien en plus (ni elle ni ses nodes ne comptent) ; Premium : nodes et dimensions illimités, Gardien propulsé par l'IA du serveur, salons collaboratifs (ouvrir un salon est Premium, le rejoindre reste libre). Au plafond, le geste s'arrête (rien de ce qui existe n'est touché ; un node recréé avec son identifiant, couper / coller, n'est jamais bloqué) et une carte propose Premium. Le serveur refuse lui-même un node de trop (`save-node`) ; la carte de la dimension Gardien part avant ses nodes pour qu'un compte déjà au-delà puisse toujours la recevoir. Route `toolbox/quota`. Profil, onglet Premium réécrit : le compte gratuit avec ses jauges, l'offre Premium, et le vrai paiement Stripe (ou la gestion de l'abonnement) à la place de l'ancien formulaire v1 qui ne pouvait pas aboutir.

**Nettoyage des artefacts v1** : retirés, l'ancien paiement (`process-payment`, `cancel-subscription`, PaymentIntent jamais abouti, `STRIPE_PUBLISHABLE_KEY`), l'ancien lien de partage (`generate_invite`, `invite_access`, `api/shared_nodes`, modèle `Invite`, migration `0018_remove_invite`) et l'ancien mode multijoueur qu'il lançait (`multiUsers`, consumer `ws/` sans vérification du jeton, curseurs). Les salons (`toolbox/rooms.py`) et Stripe Checkout (`toolbox/premium.py`) les remplacent. `.env.example` liste les réglages du Premium.

**Fluidité avec beaucoup de nodes** (156 nodes à l'écran, 300 dans la dimension) : glissé de 50 à 16,7 ms par image, molette de 50 à 33 ms. Chaque node portait un anneau de portail animé (deux animations SMIL, 600 au total) qui tournait même caché : l'animation ne s'attache plus qu'aux anneaux affichés. Les indicateurs de coin forçaient un recalcul de toute la page à chaque changement de nombre (Web Animations à la place). Le recalcul des nodes à l'écran de Nodz (`dispatcher`) ne tourne plus qu'une fois par image, au lieu de jusqu'à 8 fois par cran de molette (`frames.js`).

**Flèches** : un chevron fin dans une pastille de verre, à la couleur du node d'arrivée (visite et liens, `arrows.js`). Leurs directions se calculent dans l'univers et non à l'écran : Nodz cache les nodes hors de la vue, ce qui alignait les flèches de la visite vers le coin. Jamais par-dessus l'interface (dock, overview, chat, jauges), ni sur un autre node, ni vers une branche repliée.

**Mode compact** : les nodes cachés par Nodz (hors de l'écran) sont mesurés avant d'être rangés (leurs textes s'empilaient), une branche repliée reste repliée, et la vue ne recule jamais sous un zoom lisible (0,75) : une grande dimension est cadrée autour de ce que l'on regardait.

**Hyperspace** : à l'ouverture, les nodes s'allument autour du centre de la vue (avant, autour du pointeur resté sur le cube, jusqu'au premier mouvement de souris).

**Visite** : chaque flèche posée sur son lien, dans sa direction exacte (liens presque parallèles : la suivante recule le long du sien).

**Pincement fluide** : le dispatcher de Nodz réécrivait à chaque image l'affichage de chaque node et lien et les quatre compteurs de coin, même inchangés, ce qui recalculait le style de toute la carte (25 ms par image à 300 nodes). Il n'écrit plus que ce qui change (recalcul de style presque divisé par deux à 300 nodes). Le regroupement des pas d'un pincement par image, essayé en même temps, est retiré : il décalait d'une image l'affichage des nodes qui entrent à l'écran et dégradait la sensation ; le zoom est celui d'origine (cran de molette à 3 pas).

**Ancienne flèche des liens retirée** : le curseur flèche bleu de Nodz au survol d'un lien (et son clic de voyage, qui s'ajoutait à chaque survol) apparaissait sous la nouvelle flèche de saut ; seule celle-ci reste.

**Pincement continu, image par image** (retiré, voir « Zoom d'origine rétabli ») : tant que les doigts bougent, le zoom avance d'un pas de 2 % à chaque image (60 par seconde), dans le sens du dernier événement, quel que soit le nombre d'événements reçus ; une image sans événement l'arrête net. Un seul déplacement de la vue par image, jamais de file d'attente. Molette, Tab, dispatcher et caméra du Gardien inchangés (`PINCH_STEP` dans zoom.js).

**Univers fluide à 1000 nodes, première cause trouvée** : les règles CSS `body:has(.universe.lightmode)`, `body:has(#smileys[style*="flex"])`, `body:has(#templates[style*="flex"])` et `body:has(#loginPopup)` obligeaient Chrome à recalculer le style de toute la page à chaque `style.display` écrit par le dispatcher, donc à chaque image de déplacement ou de zoom (5000 éléments, 250 à 320 ms par image à 1000 nodes). Ces états sont maintenant des classes du body (`nz-light`, `nz-smileys`, `nz-templates`, `nz-login`). Image de déplacement à 1000 nodes : 300 → 117 ms (banc `tests/perf/thousand.mjs`, chiffres dans `docs/PERF.md`).

**Dispatcher allégé, toujours synchrone** : la catégorie de chaque node (à l'écran ou dans quel coin) est calculée une fois par passe et relue par ses liens, au lieu de trois fois par lien ; `display` des nodes et des liens et les compteurs de coin ne sont réécrits que s'ils changent ; le repère de l'écran est lu une fois par passe. Un pas de zoom ne lance plus qu'une passe au lieu de deux. Dispatcher à 1000 nodes : 41 → 30 ms par image de déplacement, 88 → 31 ms par pas de zoom.

**Pincement sous Windows** (retiré, voir « Zoom d'origine rétabli ») : un pincement du trackpad dont le `deltaY` est entier (Brave, Chrome sous Windows) était pris pour un glissé à deux doigts et déplaçait la vue ; tout Ctrl + molette venant du navigateur zoome désormais.

**Node léger** : un node texte passe de 33 à 11 éléments dans la page.
- L'iframe d'aperçu de fichier n'entre dans le DOM qu'au premier fichier (`previewOf(node)`). Une iframe branchée est un document entier, avec son propre contexte JS, qui suit le cycle de rendu à chaque image, même masquée.
- L'anneau de portail n'est dessiné qu'au premier affichage (`showPortal(node)`).
- Le groupe du nom de fichier n'est inséré qu'au passage en type fichier.
- Les index d'enfants d'origine sont conservés dès que ces parties existent.

À 1000 nodes : chargement 14,3 → 2,3 s, tas JS 361 → 10 Mo, 1000 iframes → 0, image de déplacement 100 → 67 ms en rendu logiciel.

**Zoom d'origine rétabli** : `zoom.js` revient octet pour octet à sa version d'origine. Chaque événement de pincement fait un pas de 5 %, et la molette fait plusieurs crans. Le pincement image par image et la correction Windows à `deltaY` entier sont retirés. Les gains de fluidité restent, car ils ne touchent pas au geste : classes du body à la place de `body:has()`, node léger, dispatcher allégé. Le premier des deux déplacements d'un pas de zoom ne relance pas le dispatcher.

**Garde-fous du zoom au geste** (`zoom.js`, gestes réels seulement, la caméra du Gardien et les bancs n'en dépendent pas) :
- un événement qui attend depuis plus de 100 ms (≈ 6 événements en file) est jeté au lieu de zoomer en retard ;
- zoom min ou max atteint : la suite du geste dans ce sens est jetée, le sens inverse repart tout de suite ;
- souris déplacée de plus de 8 px pendant le geste : la suite du geste est jetée ;
- changement de sens : la file de l'ancien sens est vidée (compteur à 0) et le nouveau sens zoome aussitôt ; les restes de l'ancien sens arrivés dans les 100 ms suivantes sont jetés ;
- compteur global : les pas de zoom attendent dans une file plafonnée à 3 (`ZOOM_QUEUE`), appliquée à l'image suivante, un pas d'origine de 5 % chacun. Au-delà du plafond, ils sont ignorés. Un pincement compte un pas par événement, un cran de molette ses pas (au plus 3). Le navigateur ne retient plus de file : le gestionnaire ne fait que compter.

Un geste finit après 150 ms sans événement.

**Plus de zoom natif du navigateur** dans toute l'app : Ctrl + molette ou pincement sur les panneaux, le dock ou le chat, Ctrl + / - / 0, gestes de pincement de Safari.

**Liens visibles dès le chargement** : un lien parfaitement horizontal ou vertical (fréquent dans un arbre rangé) n'était pas dessiné avant un survol. Son trait en dégradé (`objectBoundingBox`) ne se dessine pas sur une boîte de hauteur ou de largeur nulle. `createLink` pose le même décalage de 0,01 que `updateLink`.

**Rectangles mis en forme automatiquement** (`textfit.js`) :
- forme visée de 1,6 de large pour 1 de haut ;
- un mot plus large que 600 px (JSON, adresse) se coupe au lieu de laisser un node étroit au texte coupé lettre à lettre et rogné ;
- un rectangle étiré à la main garde ses proportions et grandit jusqu'à contenir son texte ;
- jamais plus étroit qu'avant.

**Liens externes de la bibliothèque** (Hugging Face) : ouverts dès l'appui. Pendant un téléchargement, la fenêtre se redessine toutes les 1,5 s, et un lien remplacé entre l'appui et le relâchement perdait son clic. Le redessin attend le relâchement, et un seul onglet s'ouvre.

**Interface du Gardien** :
- **Guide :** plus d'anneau de focus sur « Suivant » à l'ouverture (le focus va à la fenêtre ; Échap et les flèches marchent toujours).
- **Pastille du node :** Branche et Sélection deviennent deux boutons à icône dans une capsule. Ils s'ouvrent dès l'appui, un second appui les referme, et la pastille ne bouge plus sous le pointeur (un node qui s'agrandissait la déplaçait et le clic était perdu).
- **Pastilles « +N » des branches repliées :** elles rapetissent avec le zoom, disparaissent sous 40 px, et ne s'affichent plus pour « +0 ».
- **Maison du Gardien en vue éclatée :** racine au centre, groupes en couronne, chaque branche dans un secteur proportionnel à sa taille (`explode`, branches.js).
- **Première visite :** survol des 8 groupes (nom et rôle, 1,5 s chacun) avant le retour à Home.
- **Salons :** le bouton Partager devient « Inviter ».

**Console d'administration lisible** : même fenêtre sombre qu'Agents & modèles, sans sa barre latérale (l'en-tête tombait dans une colonne de 220 px). Tableaux sombres au texte contrasté (texte clair sur fond blanc avant), onglet actif lisible, boutons compacts sur une ligne.

**Messages du Gardien en haut de l'écran** (tuto, légendes de visite, erreurs) : le dock et les nodes restent dégagés.

**Profil** :
- plus de grosse pastille « Gratuit » dans l'en-tête (elle prenait le style des cartes d'offre de l'onglet Premium) ;
- l'activité montre une barre par type de node (texte, image, fichier, dessin, code) au lieu d'un graphique Chart.js tronqué ; Chart.js n'est plus chargé ;
- le compteur de parrainages s'affiche enfin ; le lien copié pointe sur la bonne adresse ; l'offre affiche « Premium offert jusqu'au … ».

**Parrainage récompensé** : chaque ami qui crée son compte avec ton lien t'offre 1 mois de Premium, cumulable jusqu'à 12 mois d'avance (`premium_until`, toolbox/premium.py `gift`). Le Premium offert s'arrête à son échéance (`PremiumExpiry`, vérifié à la requête), sauf si un abonnement Stripe prend le relais ; un abonnement résilié laisse courir les jours offerts. Garde-fous : un seul parrain par compte, pas soi-même, pas un compte invité, et seulement le jour de l'inscription (avant, `/referrer/` comptait des points à chaque appel, et la liste des filleuls restait vide).

**Formulaire de contact relié à l'admin** : chaque message est gardé (modèle `ContactMessage`, admin Django « Contact messages », case « traité ») et signalé par e-mail à `CONTACT_EMAIL` (par défaut `DEFAULT_FROM_EMAIL`) ; avant, il partait vers une adresse d'exemple et n'était gardé nulle part. Déploiement : `python manage.py migrate` (migration nodzapp 0019).

**Pastille du node redessinée** : « Gardien » devient une petite carte au style des messages du Gardien (son orbe, son nom, liseré dégradé, 26 px de haut, raccourci Ctrl ↵ au survol). Dessous, en colonne alignée à gauche, deux ronds Branche et Sélection aux icônes redessinées (un node qui se déploie en trois branches, un lasso autour de nodes reliés). Même fonctionnement : ouverture à l'appui, second appui pour refermer.

**Panneau CONNEXION / INVITÉ à chaque chargement** : un rechargement à la main (F5, Ctrl+Maj+R) montre de nouveau le panneau, comme avant ; seul le rechargement fait par un changement de langue reprend la session ouverte (un témoin d'onglet, `sessionStorage`).

**Barre du node et Configs** : le bouton portail de la barre d'outils du node s'appelle « Changer de dimension » ; Branche et Sélection quittent la pastille pour devenir deux boutons de cette barre (mêmes menus : ranger en arbre, replier ; amont, aval, tout). La pastille ne garde que « Gardien » (« Gardien · N nodes » en multisélection). Dans le dock, Compact devient **Configs**, visible seulement avec au moins deux nodes sélectionnés : même vue en texte net, cercles jaunes de sélection effacés, et un cinquième rangement, **Répulsion** (l'ancien Ordonner : la physique écarte puis pose les nodes, enregistré, un seul Ctrl+Z ; touche 5). La barre des rangements tient sur une ligne.

**Application en français et en anglais (lot 2)** :
- Agents & modèles (bibliothèque, réglages, Hugging Face, Mon IA, diagnostic) et consoles administrateur en anglais ; les réglages décrits par le serveur (libellés, aides, choix) aussi ;
- maison du Gardien dans la langue du compte : groupes, textes de départ, familles et les 84 outils avec leur mode d'emploi (`toolbox/tools_en.py`), nom de la dimension (Guardian) ; un compte qui change de langue voit sa maison réécrite, sauf les nodes qu'il a modifiés ;
- agents de départ d'un compte en anglais : Guardian, Writer, Coder, Illustrator (un compte existant garde ses noms) ; un invité reçoit la langue de sa page avant que ses agents et sa maison ne naissent ;
- erreurs du serveur traduites pour un compte en anglais (`toolbox/i18n.py`, intergiciel `TranslateErrors`, flux du Gardien), phrases de suivi du Gardien (« I'm creating… ») ;
- e-mails Premium et code de validation dans la langue du compte ;
- pages légales (confidentialité, conditions), remerciements et confirmation de contact en français et en anglais.

**Rectangles, maison du Gardien, dépli, cube** :
- un rectangle hors de l'écran au chargement d'une dimension n'était jamais mesuré (Nodz le cache, son texte y a une hauteur nulle) : il gardait sa largeur de départ et s'étirait en hauteur ; il s'ajuste maintenant dès qu'il apparaît (et après un dépli) ;
- la maison du Gardien se pose et s'ouvre entièrement dépliée (familles d'outils comprises, y compris une maison déjà repliée) ;
- déplier une branche ne range plus que cette branche : le reste de la dimension ne bouge pas et n'est pas réenregistré ; un node déjà à sa place n'est jamais réenregistré par un rangement ;
- le cube Hyperspace remonte : à 84 px du haut, en miroir de l'orbe du chat (84 px du bas).

**Application en français et en anglais (lot 1 : tout ce que voit un utilisateur)** :
- langue : celle du compte (nouveau champ `language`, migration nodzapp 0020), sinon le choix gardé dans ce navigateur (le même que la page d'accueil), sinon la langue du navigateur ;
- bascule FR | EN dans le guide et dans le profil (onglet Compte) : le choix va sur le compte et la page se recharge ;
- une session ouverte reprend directement au rechargement, sans la fenêtre CONNEXION / INVITÉ (un invité garde son univers) ;
- textes traduits (`toolbox/static/gardien/i18n.js`, dictionnaires `locales/fr.js` et `en.js`) : guide, chat, pastille et menus Branche / Sélection, barre du node, filtres, dimensions, rappels, salons, mode compact, visite, Importer / Exporter, galerie de modèles (noms et contenu des modèles), IDE, tour CPU/GPU, Premium, profil, connexion, contact ; les infobulles du dock restent en anglais, « Share » devient « Invite » ;
- le Gardien répond en anglais à un compte en anglais.
Restent en français pour le lot 2 : consoles administrateur, bibliothèque de modèles, erreurs du serveur, e-mails, maison du Gardien, pages légales.

**Pastille « +N » en miroir de la poignée de taille** : au coin haut-droit d'un rectangle, à 45° en haut à droite d'un rond, symétrique de la poignée (bas-droit) par rapport au diamètre horizontal.

**Branche et Sélection en ronds « orbe »** : même liseré dégradé violet → bleu que la carte Gardien, icônes tracées en dégradé, nodes en vert lumineux comme les yeux de l'orbe ; ouvert : fond dégradé, icône blanche.

**Nouvelle page d'accueil** (`/`, bilingue FR / EN, choix gardé, langue du navigateur par défaut) :
- un univers vivant en fond (nodes qui respirent, liens qui se dessinent, légère dérive au pointeur) où le Gardien parle ;
- sections Ce que fait Nodz, Le Gardien (démo d'un arbre qui pousse), Salons (curseurs nommés en direct) et Offres. Les plafonds du gratuit viennent de `toolbox/quota.py`, le prix Premium de `PREMIUM_PRICE_LABEL`, et le parrainage est rappelé ;
- tous les boutons mènent à `/universe` (l'ancienne page menait à `you`, qui n'existe plus) ;
- pas de témoignages ni de réseaux sociaux factices ; animations coupées si le système demande moins de mouvement ; lisible sur mobile, sans défilement horizontal.

`home.css` reste aux pages légales ; les logos de réseaux sociaux qui ne servaient qu'à l'ancienne page sont retirés.

**Zoom en un seul déplacement** : les pas d'un geste de pincement (14) ou d'un cran de molette (3) s'appliquent d'un coup à la valeur du zoom, puis la vue se déplace et les nodes à l'écran se recalculent une seule fois, au lieu d'une fois par pas (28 recalculs de toute la carte pour un pincement). Même zoom et même position au pixel près ; sur la dimension Gardien, un pincement passe de 60 à 6 ms de calcul.

**Zoom et dispatcher d'origine** : `zoom.js`, `dragUniverse.js` (dispatcher) et les compteurs de coin (`navigationLabels`) reviennent exactement à leur version d'avant le 5 octobre (`f461152`) : le dispatcher est de nouveau synchrone, appelé à chaque déplacement de la vue. Son report à l'image suivante (`frames.js`, introduit avec « Fluidité à plusieurs centaines de nodes »), ses écritures conditionnelles, son cache et le regroupement des événements de pincement sont retirés. Restent, sans lien avec le zoom : fond sans animation, boucles d'image sans réécriture, chargement par lot.

**Pastilles et poignée séparées, zone de saisie à jour** : la pastille « +N » d'une branche repliée passe au coin bas-gauche du node (elle était sous la poignée de taille, au coin bas-droit). La zone de saisie allumée au survol s'éteint dès que son node quitte la carte (Suppr, menu, Gardien, rechargement) au lieu d'attendre un mouvement de souris.

**Messages du Gardien redessinés** : une carte de verre à son nom, avec son orbe en petit qui cligne des yeux, « GARDIEN » en dégradé et un liseré de la couleur du message (violet pour le guide, vert pour les agents, bleu pour les notes, rouge pour les erreurs) vers le violet et le bleu de Nodz ; elle apparaît en montant et s'efface en douceur.

**Accueil de l'invité** : les messages du Gardien attendent que le guide soit fermé. Ensuite sa maison se pose, il la montre en entier (vue d'ensemble) en disant ce qu'elle garde, puis il ramène dans la dimension de départ : « À toi maintenant : double-clique dans le vide pour créer ton premier node. » Les enregistrements du rangement partent pendant la visite au lieu de la retarder. Au chargement d'une dimension, le cadre d'un rectangle reprend la couleur de son node (il gardait le vert par défaut).

**Zoom d'origine, page allégée** : le zoom de Nodz revient tel qu'il était (un pas par événement, molette et pincement), les essais de pincement proportionnel et d'aperçu sont retirés. Ce qui ralentissait chaque image est corrigé ailleurs, sans changer l'affichage : le fond de l'univers animait sans fin sa position (`gradient-animation`, sans effet visible sur un fond uni) et repeignait toute la carte à chaque image ; la poignée de taille, la barre du node et les pastilles de branches réécrivaient à chaque image les mêmes valeurs (`hidden`, transform), ce qui relançait le calcul du style de toute la page. Au repos : calcul du style de 380 à 42 ms par seconde ; zoom sur la dimension Gardien : image médiane de 33 à 16,7 ms.

**Dimension Gardien posée d'un bloc** : à la première connexion, la page ne crée plus les 108 nodes un par un. Le serveur écrit la dimension, ses nodes et ses liens en une transaction, déjà rangés en arbre (`home.build`, `POST toolbox/home {build: true}`, hors quota, identifiants après ceux du compte) ; la page charge la dimension comme une autre, replie les familles d'outils et ajuste l'arbre une fois, ses enregistrements groupés (6 requêtes au lieu de 108). Elle reprend les compteurs du serveur : le node suivant ne réutilise pas un numéro du Gardien. Message « Je m'installe » → maison affichée : environ 10 s → 1,5 s.

**Chargement d'une dimension sans mise en page par node** : chaque rectangle lisait la hauteur de son texte et chaque lien mesurait ses nodes (`getBoundingClientRect`), soit une mise en page de toute la carte à chaque fois (108 nodes : 7,4 s). Les hauteurs sont maintenant lues toutes d'un coup après la pose des nodes (`settleSquares`), les liens lisent la taille du cadre dans ses attributs (et visent enfin le bord d'un node caché hors de l'écran), et replier une branche ne force plus de mise en page par node. Toutes les dimensions en profitent.

**Dock toujours au-dessus** : la barre de boutons du bas passe devant tout le reste (nodes, flèches, pastilles, chat, cartes et fenêtres du Gardien).

**Pastilles des branches repliées** : elles passaient par-dessus le profil, la galerie ou l'export ; cachées tant qu'une fenêtre de Nodz est ouverte, et en mode compact.

**Mode compact refait** : il range la sélection (au moins deux nodes ; le reste de la carte s'efface) ou, sans sélection, toute la dimension, branches repliées laissées. Une barre en haut choisit le rangement (touches 1 à 4) : **Arbre** (de gauche à droite en suivant les liens, chaque parent au milieu de ses enfants), **Nuage** (les nodes les plus reliés au centre et en plus grand, en spirale), **Processus horizontal** ou **vertical** (une étape par niveau dans le sens des liens, boucles coupées, étapes ordonnées sur leurs prédécesseurs pour croiser moins de liens). Les nodes sans lien se rangent en grille à part. Les rangements se calculent en une passe, sans la séparation itérative qui faisait ramer (300 nodes : zéro chevauchement, quelques dizaines de ms) ; seuls les nodes à l'écran glissent pendant la transition. Le texte n'est plus enfermé dans le cercle effacé (plus de mots coupés), la vue reste passagère : C, Échap ou Éclaté rendent chaque node à sa place exacte, sans reste d'arrondi.


**Texte jamais rogné** : un node texte dont le texte déborde (grande police, texte long, mot plus large que le node) grandit juste assez, après la frappe, au chargement ou après un changement de police : la largeur garde le mot le plus long entier, puis la plus petite forme qui contient tout (un rond : son carré inscrit ; un rectangle : plus large que haut). Jamais plus petit qu'avant ; un rectangle étiré à la main garde ses proportions. Interligne à la mesure de chaque police (les lignes d'une grande police se chevauchaient) et plus de mot coupé en deux.

**Branches : replier, ranger en arbre, exporter** : la pastille d'un node qui a des enfants porte « Branche ▾ ». Ranger en arbre : ses descendants se rangent de gauche à droite, niveau par niveau, chaque sous-arbre dans sa bande, en glissant (un seul Ctrl+Z). Replier : ses descendants et leurs liens disparaissent, une pastille « +N » les rappelle (un clic déplie) ; le repli reste par dimension dans ce navigateur et revient au rechargement. Exporter : la branche en Markdown, OPML ou FreeMind (.mm), que lisent XMind, MindNode, MindMeister, Obsidian ou Workflowy ; « Exporter la carte » (Filtres) exporte toute la dimension. Les enfants suivent l'ordre de la carte (de haut en bas).

**Importer les cartes des autres outils** : « Importer un dataset » prend aussi Markdown (titres et listes), texte indenté, OPML, FreeMind / Freeplane (.mm) et XMind (.xmind, récent ou ancien format, lu par le serveur) : l'arbre se pose tel quel, rangé de gauche à droite, 800 sujets au plus.

**Import automatique de dataset** : « Importer un dataset » (panneau Filtres) prend un CSV, TSV, JSON ou Excel (lu par le serveur, rien n'est gardé) et en fait un arbre de nodes sans réglage : la colonne du libellé et celle du regroupement sont devinées (noms courants, sinon variété des valeurs), chaque ligne devient un node (libellé en gras, trois autres colonnes dessous), en anneaux autour de son groupe, les groupes autour d'un node racine au nom du fichier ; 500 lignes au plus, la caméra cadre le tout.

**Export CSV des nodes** : bouton CSV de la pastille de multisélection (les nodes sélectionnés : texte, type, couleur, forme, position, rappel, verrou, voisins), et « Exporter CSV » dans les Filtres (les nodes cochés, sinon tous ceux que les filtres gardent, de toutes les dimensions, avec dimension, auteur et dates). Séparateur « ; » et BOM : Excel l'ouvre tel quel.

**Nouvelle dimension** : elle oubliait de lâcher le node courant de l'ancienne ; le zoom suivant plantait sur ses liens disparus.

**Web, Dessin, Image dans le chat** : trois puces au-dessus de la saisie, ou `/web`, `/dessin`, `/image` en tête du message, imposent l'outil du prochain message (en mode Pensée). Web : la recherche est faite d'abord, ses résultats viennent avec la demande, le Gardien répond en nodes sourcés. Dessin : la nouvelle commande `draw`, le Gardien trace lui-même un croquis au trait sur un node canvas (ou un dessin vectoriel), avec son propre modèle. Image : `generate_image` seule, prompt anglais pour FLUX (ou dessin si FLUX manque). Le croquis se pose désormais à la bonne taille (node de 360, traits à l'échelle) ; le choix du type d'un node par l'IA (dessin, image, code) était cassé depuis la nouvelle barre d'outils des nodes.

**Recherche web plus fiable** : moteurs en cascade, le premier qui trouve répond : Brave Search (`BRAVE_API_KEY`), SearXNG (`SEARXNG_URL`, instance de l'administrateur, locale permise), DuckDuckGo HTML puis DuckDuckGo Lite (la page HTML refuse souvent les serveurs).

**Installer FLUX depuis l'interface** : dans Agents & modèles, colonne Image, « Installer stable-diffusion.cpp » (administrateur) compile `sd` avec CUDA si la carte le permet (`deploy/sd.sh`, journal suivi), relié en `var/sd/bin/sd` et trouvé sans redémarrage. Le suivi de compilation (CUDA de llama.cpp, stable-diffusion.cpp) est commun (`ScriptJob`).

**Node image carré ajusté à son image** : l'image arrivait après la pose du node (chargement, copie, Gardien) ; le cadre restait carré et l'image étirée. Le node prend ses proportions dès que l'image est chargée, image carrée comprise.

**Salon : nodes verrouillés protégés** : seul l'hôte supprime un node verrouillé. Chez un invité, Suppr est refusé sur place ; chez l'hôte, une suppression venue d'un autre est ignorée (le node et ses liens restent, son auteur les reçoit de nouveau).

**Salon : suivre à travers les dimensions** : chaque vue porte sa dimension ; quand l'hôte change de dimension, l'état de la nouvelle part avant sa vue, et qui le suit y arrive à l'endroit où il regarde (avant : la caméra partait vers des coordonnées de l'ancienne dimension). Un invité ne peut plus sortir de la dimension du salon par la liste des dimensions ou « nouvelle dimension ».

**Démarrage de Daphne réparé** : `nodz/asgi.py` initialise Django avant d'importer les consumers (le salon importait ses modèles trop tôt : « settings are not configured »).

**Salons multijoueur** : le bouton Partager du dock ouvre un salon sur la dimension de l'hôte, par un lien (`universe?room=…`, connexion ou invité d'abord). Les participants voient l'univers de l'hôte, les curseurs nommés de chacun, chaque création, déplacement, lien, suppression et la frappe en direct, et peuvent éditer ; « Suivre » cale sa caméra sur celle d'un autre ; l'hôte peut exclure et fermer le salon ; quand il change de dimension, le salon le suit. Le navigateur de l'hôte fait autorité : il enregistre les gestes des autres dans son univers (chaque invité reçoit sa plage d'identifiants, pas de collision) ; un invité n'écrit rien sur le serveur pendant le salon. Le serveur ne fait que relayer (`toolbox/rooms.py`, WebSocket `ws/room/<jeton>/`) : compte connecté, salon ouvert, exclus refusés, chaque message signé de son vrai auteur, état de l'univers, exclusion et fermeture réservés à l'hôte. Tout ce qui vient d'un autre compte est nettoyé (texte réduit à la mise en forme de Nodz, couleurs, images locales seulement, fichiers et portails de l'hôte inchangés). Migration `0011_rooms`. L'ancien lien de partage (copie en lecture, 1 jour) n'est plus proposé par le bouton.

**Nodes supprimés qui revenaient** : supprimer un node relié le réenregistrait au passage (en retirant ses liens), en concurrence avec son archivage ; il pouvait réapparaître au rechargement. Un node en cours de suppression n'est plus enregistré. Un lien vers un node supprimé n'empêche plus l'affichage des autres liens de la dimension.

**Penser, pas remplir** : une question ouverte donne 2 à 4 branches concurrentes (hypothèses, angles, options), chacune creusée en 2 ou 3 nodes courts (argument, risque, prochain pas), une branche creusée en parallèle par `explore` si elle le mérite, puis un node de synthèse relié aux branches qui convergent. Chaque node affirme quelque chose ; plus d'étiquettes vides ni de redites (consignes et exemple « deuxième café »).

**IA prête d'office pour un invité** : un compte neuf reçoit pour son Gardien, son Rédacteur et son Codeur le modèle partagé déjà en mémoire, sinon celui que les administrateurs ont choisi pour leur Gardien, sinon le plus léger des modèles locaux prêts ; plus de « Le Gardien dort » à l'arrivée. Jamais le connecteur personnel (la clé) d'un autre.

**Amont / Aval exacts** : ils remplacent la sélection par le node et sa seule lignée (une sélection précédente restait et semblait prise sans lien), et s'arrêtent aux nodes masqués par les filtres.

**Une seule mascotte, qui pense à voix haute** : l'ancien avatar « je réfléchis » et le logo animé de Nodz disparaissent ; l'orbe du Gardien est sa seule présence. Sa bulle écrit en direct la réflexion du Gardien (un champ `reflexion` en tête de sa réponse, aussi dans le flux de pensée du chat), puis chaque geste ; hors du coin, l'orbe vole jusqu'au node posé et rentre à la fin. Le fil de suivi de la pastille est retiré. **Actions une par une** : en mode Pensée, chaque commande s'exécute dès qu'elle est écrite, au lieu d'attendre la fin d'une liste de 40 appels ; les nodes apparaissent au fil de l'écriture. **Gardien plus agile** : `ask` (2 à 4 choix) est disponible en Pensée ; une demande vague donne une seule question, et le Gardien produit exactement ce qui est demandé (« 3 idées » = 3 nodes).

**Rappels en double** : Nodz tient la dimension ouverte tantôt en nombre, tantôt en texte ; le même rappel venait alors deux fois (une par la base, une par la page, parfois « (node vide) »), avec deux cartes à l'échéance. Dimension comparée en nombre, et un node n'a qu'un rappel (la page prime sur la base).

**Erreurs d'un modèle par API en clair** : au lieu de « injoignable (ConnectionError) » ou du texte brut du service, le Gardien dit quoi faire : vérifier l'adresse, clé refusée (401), sans accès (403), adresse ou nom de modèle inconnu (404), limite atteinte (429), service trop lent.

**Audit de l'interface (2)** : sans IA, le Gardien ne se contente plus de « Le Gardien dort » : le chat propose « Choisir mon IA », qui ouvre directement l'onglet de choix d'Agents & modèles. Sur téléphone, le dock débordait des deux côtés de l'écran (boutons du bord inaccessibles) : il passe sur plusieurs lignes, toute la largeur, et l'orbe du Gardien se pose au-dessus.

**Audit de l'interface (1)** : Échap ferme la galerie de modèles, le profil, l'export (la galerie restait ouverte et couvrait le dock) ; Agents & modèles et les consoles admin prennent le focus à l'ouverture : Échap les ferme toujours, et une touche tapée dedans ne déclenche plus de raccourci de Nodz derrière (Espace créait un node). Plus d'erreur réseau au chargement d'un invité (correspondance d'un compte sans Gardien : vide au lieu de 404 ; liste des dimensions lue après la connexion, plus de 401). Textes de Nodz restés en anglais traduits : accueil (Bienvenue dans Nod-Z, CONNEXION, INVITÉ), export, partage, nouvelle dimension, suppression d'une dimension, lien externe, image invalide, collage trop long. Le banc du feel vise le bouton invité par son id.

**Le Gardien ne s'arrête plus à « J'ai lu le node »** : avec un node sélectionné (« modele de velos »), le petit modèle relisait ce node, dont le texte entier est déjà dans sa demande, puis répondait « J'ai lu le node N-13 » sans rien faire. Relire un node texte déjà donné en entier (sélectionné, node message, cité, joint) est refusé avec la raison, et il agit au tour suivant ; un document se lit toujours. Une réponse qui ne fait que constater une lecture est relancée une fois vers la demande.

**Profil au style de l'app** : une fenêtre comme le Guide et Agents & modèles (ivoire, encre prune, fond flouté, « Fermer » en pastille), avec onglets Compte, Activité, Premium, Ton avis au lieu d'une longue page. Champ d'édition, icônes d'édition lisibles, confirmation de suppression et fenêtres d'e-mail au même style, en français ; les alertes du navigateur (avis, paiement) deviennent un message dans la fenêtre. Sans node, l'activité le dit au lieu d'un graphique vide.

**CUDA présent, carte illisible : le GPU d'abord** : quand nvidia-smi n'était pas lu (absent du PATH du service, comme sous WSL où il vit dans /usr/lib/wsl/lib, ou un champ refusé par le pilote), la VRAM comptait pour zéro et le modèle partait entier sur CPU : le GPU ne servait qu'à lire le prompt, et le Gardien relisait le disque à chaque mot. nvidia-smi est maintenant cherché aussi hors du PATH, et la mémoire est demandée seule (utilisation et température à part, facultatives). Si la carte reste illisible avec un llama-cpp-python CUDA, toutes les couches sont tentées sur le GPU ; si la carte refuse, le moteur recharge avec la moitié, puis le quart des couches, avant le CPU seul. La fiche du modèle le dit. Message de lenteur corrigé (« ne tient pas dans la mémoire libre »).

**Rectangles bas saisissables comme les ronds** : un rectangle peu haut ne se saisissait qu'à ses deux bouts (le disque laissé au texte se calculait sur sa seule largeur), et la surbrillance montrait des lobes au-dessus et au-dessous où rien ne se prenait. Sa zone suit maintenant celle des ronds : un peu dehors (+ 10, au zoom), une bande le long du bord toujours saisissable, le disque du centre rogné au rectangle intérieur pour le texte. La surbrillance dessine exactement cette zone (masque : contour moins trou). Un carré ne change presque pas.

**Le compagnon s'endort** : l'orbe ne suit plus le pointeur en permanence. Il démarre endormi (yeux clos, respiration lente, un « z » qui monte) et reste où il est ; le survoler, le cliquer ou une réponse du Gardien le réveillent, il suit alors 25 s puis se rendort.

**Rappels intégrés** : la date posée sur un node (calendrier de Nodz) devient un vrai rappel. Compte à rebours au-dessus de chaque node à rappel (« dans 24 min », « J-3 ») ; il pulse dans la dernière heure et passe au rouge à l'échéance. À l'échéance, page ouverte : une carte en haut (Aller, +10 min, Fait), un carillon, et la notification du navigateur si elle est permise (onglet en arrière-plan) ; les rappels échus pendant l'absence sont annoncés en une fois. La cloche du dock reste visible et ouvre le panneau de tous les rappels, toutes dimensions et sans la limite d'une semaine de Nodz : échus et à venir, voyage, +1 h, demain 9 h, retrait, activation des notifications du navigateur. Le Gardien rappelle : op remind (poser, déplacer, retirer un rappel sur un node de la page ou d'une autre dimension, ou créer le node rappel) et reminders (lister) ; il reçoit l'heure de l'humain quand la demande parle de rappel. Route `toolbox/reminders` (GET liste, POST pose ou retrait).

**Survol d'un node : sa zone de saisie s'allume** : là où Nodz prend le node (son curseur passe à « grab », `selectionArea` en mode 'up'), un anneau de verre se dessine, exactement à la taille de cette zone et à l'échelle du zoom : de 0,7 R à R + 10 pour un rond (un peu dedans, un peu dehors), le carré moins son disque central pour un carré. Le texte au centre reste à l'écriture. Rien ne change dans la saisie elle-même ; l'anneau ne prend pas la souris.

**Hyperspace : voyager au pointeur** : en plus de la dimension ouverte et des bouts de portails, les 500 nodes les plus proches du pointeur s'allument, toutes dimensions confondues (et non plus une colonne entière au survol) : les 40 plus proches en détail (texte mis en forme, image, document), les autres en étiquette légère, avec leurs liens. Promener le pointeur, glisser ou zoomer déplace la zone allumée ; un clic sur un node y voyage. Les répliques déjà construites sont gardées cachées, la vue reste fluide (20 mouvements en moins de 0,5 s avec 1 500 nodes).

**Molette dans les champs** : un écouteur de Nodz bloquait la molette partout dès que son pas n'était pas entier (Windows avec mise à l'échelle, zoom du navigateur, pavé tactile) : les champs, le chat et les panneaux ne défilaient plus. Seul le zoom du navigateur (Ctrl + molette, pincement) reste bloqué. Dans l'univers, un contenu défilant dans un node (sortie, aperçu) défile au lieu de zoomer tant qu'il le peut.

**Créer un node : double-clic sous le pointeur, Espace au centre** : le double-clic dans le vide pose le node exactement sous le pointeur, sans bouger ni zoomer la vue. Espace sans sélection le pose au centre de la vue ; avec un node sélectionné, sous le pointeur et relié à lui (inchangé). Le banc du feel crée ses nodes au double-clic.

**Modèles hybrides : le prompt n'est plus relu à chaque message** : pour Qwen3.5, Qwen3-Next, Mamba… (couches récurrentes), llama.cpp ne sait pas tronquer l'état au début commun et relisait tout le prompt à chaque demande. Le moteur garde maintenant l'état juste après le prompt système (3 prompts au plus) et le recharge : seule la suite (univers, demande) est lue. Les modèles classiques n'en ont pas besoin (llama.cpp réutilise déjà le début). En local, plus de lecture Python de tout le vocabulaire à chaque jeton (mots presque dits, gardés pour les modèles par API) : le GPU n'attend plus le CPU.

**Illustrateur sans modèle d'image** : FLUX / SD reste utilisé dès qu'il est installé ; sinon l'Illustrateur dessine avec un modèle de texte (le sien, ou celui du Gardien). Vectoriel (par défaut) : il écrit un SVG, nettoyé par liste blanche (ni script, ni objet étranger, ni attribut d'événement, ni lien externe) et servi avec une CSP sans script, posé comme image nette à tout zoom. Croquis (mode sketch) : ses traits se tracent un à un sur le canvas du node. Ses consignes s'ajoutent à celles du dessin.

**Portail en porte de verre** : le vortex laisse place à une porte de verre en 3D, du matériau du cube HYPERSPACE, qui pivote lentement avec un voile lumineux ondulant dans l'ouverture ; au survol, elle s'entrouvre et accélère (même place, mêmes gestes ; `portal-vortex.svg` retiré).

**Tour de contrôle en pastille** : en haut à gauche, une pastille de verre avec le point du modèle et un anneau de jauge par ressource (CPU, RAM, GPU, VRAM, disque), vert, ambre ou rouge ; un clic déplie le détail (modèle, barres, lien vers Agents & modèles). Le stop reste sur la pastille pendant que le modèle travaille. Le fil de suivi remonte sous elle.

**Chat du Gardien modernisé** : panneau de verre à liseré dégradé qui s'ouvre en douceur, avatar en tuile de verre qui respire pendant la réflexion, état « en ligne » / « réfléchit… », Mémoire, Échanges et Effacer rangés dans un menu ⋯ (qui s'allume quand des notes attendent), bulles qui apparaissent en fondu, indicateur « le Gardien écrit » à trois points, suggestions en pastilles (un clic pose la demande dans le champ), saisie flottante dans une capsule.

**Texte des nodes centré et plus lisible** : le curseur de saisie faisait défiler la boîte du node en fin de ligne longue, et le texte restait décalé et rogné jusqu'au survol ; la boîte ne défile plus (`overflow: clip`). Le centrage vertical passe en CSS (plus de mesure au chargement, juste même si la police arrive tard ; les rectangles de texte sont recalculés quand elle arrive). Texte en blanc pur, trait épaissi d'un quart de pixel (sans changer la chasse ni la taille des nodes), liseré plus net.

**Mode clair en blanc cassé** : fond `#f4efe6`, ton papier, à la place du gris froid `#f0f0f0`.

**Retour à l'origine dans la bonne dimension** : le drapeau retient sa dimension (champ `Param.originLayer`, migration 0017) ; le bouton origine y retourne d'abord, puis aux coordonnées. Annuler une suppression ne déplace plus l'origine (seule la téléportation quantique la déplace, avec sa dimension).

**Nettoyage** : gabarit `dimension_manager.html` inutilisé supprimé. La poignée de taille n'affiche plus d'infobulle.

**Image et fichier : changer ou retirer** : la barre d'un node image propose « Changer l'image » (le choix de fichier de Nodz, jusqu'ici au seul double-clic) et « Retirer l'image » ; celle d'un node fichier ajoute « Retirer le fichier ». Retirer ne détruit rien (le fichier reste sur le serveur) et Ctrl+Z remet l'élément. Une image choisie part en base aussitôt chargée (elle attendait une autre sauvegarde).

**Raccourcis muets pendant la saisie** : Maj (liste des dimensions), Espace, Suppr, Tab, Ctrl+Z… ne réagissent plus quand le focus est dans un champ, où qu'il soit (chat, recherche, panneaux, IDE), plus seulement dans le texte d'un node.

**Diagnostic du Gardien et test du vrai moteur** :
- *Diagnostic* (bouton dans la fiche du Gardien, route `toolbox/doctor`) : Gardien actif, modèle choisi, fichier présent, moteur installé, mémoire (besoin et libre, couches GPU), contexte comparé à son vrai prompt, essai réel de génération (lecture des consignes, jetons/s). Chaque ligne en vert ou en rouge, avec quoi faire ; il s'arrête à la première panne.
- *Chargement qui se rattrape* : si llama.cpp refuse le contexte (cache quantifié incompatible avec le modèle, flash attention absente du build), le moteur réessaie sans ces options au lieu de laisser le Gardien sans modèle.
- *Test du vrai moteur* (`toolbox/test_real_engine.py`) : un mini-modèle aux poids aléatoires, fabriqué sur le vocabulaire de llama.cpp (fixtures/, licence MIT), reçoit le vrai prompt du Gardien sur une machine simulée à court de RAM, puis l'arrêt dur en pleine lecture. Il échoue avec l'ancien plancher de 4096. Ignoré sans llama-cpp-python et gguf (ajouté à requirements-ai.txt).

**Filtres sur toutes les dimensions, plus simples** : une recherche par mot-clé et des filtres qui portent sur tout l'univers. Auteurs dans une liste à cocher (IA, l'utilisateur ; le dernier coché reste), période au double curseur de « toujours » à « maintenant » (échelle resserrée vers le présent), sur la création ou la dernière modification, ordre Récent / Ancien. Le compteur donne les nodes gardés et leurs dimensions ; ‹ › (Entrée, Maj+Entrée) mènent de l'un à l'autre en changeant de dimension. La route `toolbox/marks` donne aussi la dimension et le début du texte de chaque node, les auteurs et les noms des dimensions. Le crayon d'une dimension ferme la liste ; la barre s'efface quand un aperçu de document passe dessous.

**Partage et profil** : le lien d'invitation s'affiche dans un champ (sélection d'un clic) avec un vrai bouton COPY, qui copie aussi sur une page en http (sans API presse-papiers, il ne faisait rien). Le camembert du profil devient un anneau sans bordure : plus de trait du centre quand il n'y a qu'une catégorie.

**Rectangles étirables** : un node texte carré se redimensionne en largeur et en hauteur à part ; la double flèche est à son vrai coin bas droit et le suit. Ses proportions (`ratio`, largeur / hauteur) sont gardées par nodeSizing quel que soit l'appel, sauvegardées, rechargées et copiées avec le node ; sa hauteur n'est plus seulement celle du texte. Migration nodzapp 0016 : champ `ratio` du Node (ajout, 0 par défaut : les nodes existants ne changent pas). Cercles inchangés, bancs du feel identiques.

**Vue de côté refaite** : un cube de verre en 3D, en haut à droite, l'ouvre et la ferme (il tourne, plus vite au survol, et se met de profil quand la vue est ouverte ; le bouton du dock disparaît). Les nodes y gardent leur apparence (forme, couleur, texte mis en forme) : ce sont des répliques posées dans l'univers de Nodz, donc la molette, le glissé, Tab et les flèches s'y comportent exactement comme en vue standard ; les touches de création de Nodz sont bloquées et les nodes réels seulement cachés. Plus aucun chevauchement : dans une colonne, les nodes de même hauteur s'écartent, et les colonnes (dans l'ordre des numéros de dimension) s'écartent d'autant. La dimension ouverte pivote réellement, ses nodes de profil à mi-rotation ; la caméra cadre le tout avec les gestes de Nodz et revient à la vue de départ en sortant. Clic sur un node : retour et voyage jusqu'à lui.

**Filtres : dates et parcours dans le temps** : période de 1 h à 1 an, appliquée au choix à la date de création (« Créés ») ou de dernière modification (« Modifiés »). « Récents » et « Anciens » mènent de node en node dans l'ordre de cette date, parmi ceux que les filtres gardent : ‹ › pour avancer, « 3 / 24 · modifié il y a 2 h » ; un second clic arrête le parcours.

**Visite plus belle et traçable** : carte en verre profond au liseré dégradé, halo à la couleur du node visité, dimension en pastille, titre du node en grand et son texte dessous (les retours à la ligne sont respectés : plus de « 09:22Ikigai »). À chaque node, sa traçabilité en pastilles : écrit par (toi, le Gardien, un message au Gardien), créé et modifié il y a… (route `toolbox/nodes/meta` ; Nodz ne garde pas l'auteur de chaque modification, seulement sa date). Un clic hors de la carte quitte la visite ; un glissé ou la molette la met toujours en pause.

**Portail redessiné** : la vieille spirale laisse place à une image animée (img/portal-vortex.svg, nouveau nom pour qu'aucune ancienne copie en cache ne revienne) : cœur lumineux qui respire, trois anneaux en pointillés qui tournent à des vitesses et sens différents, une particule en orbite. Halo pulsé, 1,5× plus grand (même ancrage), plus vif au survol.

**Texte des nodes lisible** : clair (#eef2ff) sur le fond sombre au lieu du bleu #379be7, bleu nuit en mode clair, liseré de la couleur du fond pour rester net sur un lien ou une image, lissage fin. Taille et graisse inchangées : la place du texte et la taille des nodes restent celles de Nodz (bancs du feel identiques) ; les couleurs choisies dans le texte gardent la main.

**Les modèles de la galerie, outils du Gardien** : l'op `schema` pose un modèle déjà rempli. `title` nomme le node central ; `fill` associe l'intitulé d'une case à un texte ou à une liste d'idées, qui prennent la place et les liens des exemples (Idée, Tâche…) ; les idées en plus se posent en éventail autour de la case. La mise en forme du Gardien (gras, couleurs…) est convertie, la caméra rejoint le modèle posé. Le mode d'emploi de l'outil liste les intitulés des 24 modèles ; un exemple (SWOT d'un café) figure dans ses consignes.

**Glisser plusieurs nodes sans ramer** : mesuré sur 60 nodes sélectionnés, 110 ms par pas de souris avant, 63 ms après (autant que pour un seul node) ; le travail JavaScript passe de 3,6 s à 0,4 s pour 60 pas. Trois causes : `dragSelected` redessinait, pour chaque node, tous les liens déjà vus (nodes × liens par pas) : chaque lien est maintenant redessiné une fois, après le déplacement des nodes ; `updateLink` retirait et remettait chaque lien dans la page à chaque pas (le navigateur recalculait tout) : il ne le déplace plus que s'il n'est pas déjà derrière les nodes ; la barre d'outils du node et la pastille du Gardien le mesuraient à chaque image (mise en page forcée) : pendant un glissé, elles se cachent (`gesture.js`). Bancs du feel identiques.

**Modèle par API** : onglet « Par API » d'Agents & modèles : un serveur compatible OpenAI fait tourner le modèle à la place de la machine (Ollama, LM Studio, llama.cpp server, OpenRouter, OpenAI, Groq, Mistral : raccourcis fournis). URL de base, nom du modèle, clé facultative ; l'entrée est vérifiée par un petit appel avant d'être gardée (refus expliqué : injoignable, 401…), puis se choisit pour le Gardien ou un agent comme un modèle local. La réponse arrive en flux, le JSON du Gardien est demandé par schéma (json_object si le serveur ne le connaît pas), les mesures (jetons du prompt, vitesse) s'affichent pareil ; ni le broker ni la mémoire locale ne sont occupés. La clé reste sur le serveur Nodz (jamais renvoyée à la page) et se remplace depuis l'onglet ; administrateurs seulement. Migration 0008 : champs `endpoint` et `api_key` de LocalModel (ajout, sans perte).

**Gardien rapide sur petite machine** : la mesure (4 886 jetons lus en 48 s, puis 0,7 jeton/s) montrait un modèle qui ne tient pas dans la RAM : il relit le disque à chaque jeton écrit. Le chargement se règle maintenant sur la RAM libre une fois le modèle chargé (plus de plancher de 8 192 jetons : 4 096 au moins) ; quand elle est juste, cache KV en q8_0 et batch 512 (jamais si l'utilisateur les a choisis). La fiche du modèle dit s'il ne tient pas en RAM, et le Gardien l'explique dans le chat avec la taille de modèle conseillée. Moins de jetons à écrire : plan de 1 à 3 étapes de 60 caractères au plus, borné par la grammaire. Moins de jetons à relire à chaque demande (−29 % pour 30 nodes) : objets des nodes sans valeurs par défaut (auteur humain, pas encore sauvé), position seulement pour les nodes sélectionnés ou cités, 200 caractères par node (3 000 en tout).

**Galerie : seulement des schémas en nodes et liens** : les fonds dessinés (SWOT, matrices, pyramide… en image figée) quittent la galerie ; elle ne propose plus que des modèles faits de nodes et de liens de Nodz, 24 en quatre familles. Arborescences : arbre de décision, généalogique, carte organique, organigramme, 5 pourquoi. Matrices : SWOT, Eisenhower, BCG, Ansoff, TOWS, 3×3. Stratégie : Business Model Canvas, 5 forces de Porter, PESTEL, Ikigai, objectif SMART. Processus : PDCA, processus, frise chronologique, kanban, design thinking, entonnoir AIDA, pyramide de Maslow, Ishikawa (6M). Les fonds déjà posés dans une dimension se chargent toujours. Le Gardien suit la même règle : l'op `backdrop` devient `schema` (mêmes 24 modèles, construits par la page) ; un `backdrop` coché autorise désormais `schema`.

**Vue de côté** (bouton du dock, à côté d'Agents) : l'univers tourne d'un quart de tour autour de l'axe vertical. Le plan (X, Y) devient (numéro de dimension, Y) : chaque dimension est une colonne à son numéro, Y ne change pas, l'ancien X ne reste qu'en léger décalage. La dimension ouverte tourne réellement depuis ses nodes à l'écran, les autres apparaissent en colonnes nommées ; liens en traits fins, portails en arcs pointillés qui s'écoulent, texte à côté des nodes (jusqu'à 80, sinon au survol). Molette et glissé pour explorer ; clic sur un node : la vue revient dans le plan et va au node, dans sa dimension ; Échap pour revenir. Nouvelle route `toolbox/side` (tous les nodes en léger, liens, portails). Lecture seule.

**Galerie : de vraies arborescences** : en tête de la galerie de modèles, six structures faites de nodes et de liens de Nodz, prêtes à remplir : arbre de décision (questions en carrés), arbre généalogique, carte organique, organigramme, cycle PDCA, processus. Chaque carte en montre l'aperçu ; un clic construit la structure au centre de la vue (couleur par niveau, sauvegarde et annulation de Nodz), la caméra recule si elle dépasse l'écran. Les fonds dessinés (SWOT, matrices…) restent dessous, sous « Fonds de réflexion ».

**Indicateurs de coin animés** : les nodes hors de l'écran s'annoncent dans chaque coin par un quart de disque de verre (au lieu d'un triangle plat) qui entre avec un ressort, envoie une onde lente vers le bord, s'illumine au survol ; son nombre, droit et plus lisible, sursaute quand il change. Mêmes coins, même clic vers le node le plus proche.

**Police du texte** : en écriture, le bouton « Aa » de la barre du node ouvre un menu de polices (Cascadia Code, Sans, Serif, Manuscrite, Machine, Affiche), chacune montrée dans sa police. Elle s'applique à la sélection comme le gras, continue pendant la frappe et s'enregistre avec le node.

**La visite prend les portails** : un portail compte comme un lien ; la visite le traverse, charge la dimension de l'autre bout et continue (aller et retour, ⏮ ⏭ compris). Le fil d'Ariane marque chaque passage d'un « ⟿ », l'en-tête nomme la dimension visitée, les choix mènent aussi aux portails. Le portail devient un vortex : pastille de verre, anneau irisé qui tourne autour de la spirale, halo pulsé, accéléré au survol (même place, même taille).

**Nodz allégé** : les barres d'outils SVG de chaque node (texte, dessin, type et réglages) ne sont plus dans la page ; la barre HTML du Gardien les pilote toujours, Nodz y accède par `node.tools`. Un node passe de 91 à 22 éléments. Le groupe fichier reste (il affiche le nom du fichier). Le copier-coller lit ce nom dans le clone ; la taille de police se règle sans erreur. Bancs du feel identiques.

**Poignée de taille réparée, texte mis en forme par le Gardien** : la double flèche SVG du node (taille fixe en unités de l'univers, visible seulement au survol du bord d'un node non sélectionné, pastille transparente au zoom, flèches noyées dans le bord) est remplacée par une poignée HTML de taille constante au coin bas droit du node sélectionné ou survolé, bordée de la couleur du node ; la tirer donne au node le rayon de la distance au centre (même nodeSizing et même sauvegarde que Nodz). Le Gardien met en forme le texte de ses nodes comme les boutons de Nodz : **gras**, *italique*, __souligné__, [#couleur]…[/], ^^grand^^, ^^^très grand^^^, ,,petit,,, emojis ; il relit la mise en forme d'un node dans cette même syntaxe (aller-retour exact), et le texte est échappé d'abord (aucune balise libre). A− / A+ suivent les tailles de Nodz (XS, S, M, L, XL). Sélecteur d'emojis au style du Gardien (ses classes Tailwind n'étaient chargées nulle part).

**Visite : allers-retours à volonté, lecteur plus beau** : le parcours est gardé comme l'historique d'un navigateur ; ⏮ et ⏭ (← →) y font autant d'allers-retours qu'on veut (ils se bloquaient dès qu'on revenait en arrière), un fil d'Ariane aux couleurs des nodes y saute d'un clic ; au bout du parcours, ⏭ explore la suite, et quand tout est vu il continue de suivre les liens. Lecteur redessiné : barre de progression (nodes vus sur nodes atteignables), node courant avec sa couleur, branches proposées bordées de leur couleur, boutons ronds de lecture.

**Le Gardien fait pousser ses raisonnements** (`grow`, `layouts.organic`) : pour une explication ou un raisonnement long, il écrit un plan libre dans un seul texte (une idée par ligne, indentée par 2 espaces, puces ou #), bien moins coûteux en jetons que des listes JSON ; Nodz le fait pousser en étoile : l'idée au centre (plus grande), chaque branche sur une part d'angle proportionnelle à ses feuilles, un anneau par profondeur élargi pour que les nodes ne se touchent pas, une couleur par branche, un léger désordre fixe qui rend la forme vivante (jusqu'à 80 idées). Avec `ref` N-12, la structure pousse autour d'un node existant pour le développer. Exemple ajouté au prompt, vérifié contre la grammaire.

**Contexte trop petit : « erreur interne du Gardien (ValueError : Requested tokens (4261) exceed context window of 2048) »** : le contexte automatique sur CPU se calculait comme la RAM libre moins la taille du modèle ; sur un serveur où le modèle occupe l'essentiel de la mémoire, le budget devenait négatif et retombait à 2048 jetons, moins que le seul prompt du Gardien. Le plancher automatique passe à 8192 (cache d'environ 470 Mo pour un 7B). Si le prompt dépasse malgré tout le contexte (réglé à la main), le Gardien montre moins de nodes et de texte, puis oublie ses plus anciens tours, et réessaie ; sans issue, il dit d'augmenter le contexte dans Agents & modèles au lieu d'une erreur interne.

**Barre d'outils du node au style du Gardien** (`nodebar.js`) : les barres SVG que Nodz dessinait dans chaque node (réglages, mise en forme du texte, dessin, fichier) sont masquées ; une seule barre HTML, pilule de verre comme la pastille du Gardien, se pose au-dessus du node actif : mise en forme pendant l'écriture (gras, italique, souligné, A− A+, couleur, emoji), sinon type, couleur, forme, rappel, verrou, portail, plus les outils de dessin (trait, cercle, gomme, annuler, rétablir, tout effacer, couleur, épaisseur) ou de fichier selon le type. Chaque bouton déclenche le gestionnaire d'origine de Nodz (mêmes effets, sauvegarde, annulation), sans remonter jusqu'au node. La poignée de taille reste dans le node. Chargement d'une dimension de 150 nodes : 4,1 s → 2,8 s (la roue de couleurs n'est plus redessinée quand elle est fermée ; le centrage du texte est groupé par image au lieu de forcer une mise en page par node).

**Le Gardien lit et écrit chaque node en un seul objet** (`toolbox/perception.py`, à la manière du graphe v2) : fini les lignes de 80 caractères et les liens listés à part. Chaque node lui arrive sur une ligne JSON avec tout ce qu'il faut pour agir sans relire : type (texte, fichier, image, dessin), texte (400 caractères, entier pour les nodes sélectionnés, joints, cités ou le node message, `plus` compte le reste), liens, portails, auteur (`par` : humain, moi = créé par le Gardien, message), date de modification, position, couleur et forme quand elles changent. Les fichiers arrivent avec leur nom et le texte extrait ; un node cité d'une autre dimension est lu en base. Les valeurs restent stables (date du jour, positions arrondies) pour le cache de llama.cpp. Il écrit avec le même objet : `put` crée (new1) ou modifie (N-12) texte, apparence, liens et enfants en une action ; toujours permis, comme `ask`. Exemples du prompt revus (`put`), vérifiés contre la grammaire.

**Une IA à l'aise dans Nodz, qui parle avec son humain** :
- *Il suit la conversation* : les derniers échanges du chat (6, 200 caractères chacun) lui sont rappelés ; « Arbre » après sa question « un arbre ou une matrice ? » a un sens.
- *Il peut te poser une question* (`ask`) : quand la demande est ambiguë, une question courte et 2 à 4 choix, cliquables dans le chat ; ta réponse repart comme un message. Toujours permis, même avec une liste d'outils cochés.
- *Il lit ce que tu cites* : un node nommé dans la demande (« résume N-171 ») arrive en texte complet, sans tour de lecture (plusieurs minutes de moins sur CPU), même dans une autre dimension.
- *Il est présent dans l'univers* : son avatar glisse jusqu'au node qu'il crée, relie ou montre, avec ce qu'il fait, puis s'efface ; purement visuel.
- *Il apprend par l'exemple* : cinq exemples de réponses dans son prompt (salut, créer et relier, arborescence avec `build`, résumé d'un node cité, question), vérifiés contre la grammaire ; lus une fois, puis en cache.
- *Ses formes intuitives sont comprises* : `create` sur un node existant crée un nouveau node à côté ; `create` avec `children` fait une carte mentale.
- *Il relit moins* : le contexte est listé dans l'ordre des identifiants (et les liens triés), plus dans l'ordre des distances à la vue ; bouger un peu ne force plus llama.cpp à relire tout le bloc des nodes (environ 1000 jetons, plus d'une minute sur CPU).

**Mémoire du Gardien dans l'univers** : l'installation du Gardien pose aussi un node « Mémoire » (un souvenir par ligne) et un node « Cerveau » (gabarits gardés, champs du cerveau) dans la dimension Gardien, reliés au Prompt système. Le Gardien relit la Mémoire à chaque demande : ce que l'utilisateur y écrit ou efface devient sa mémoire ; `remember` et `forget` la réécrivent, `template_save` et `update_brain_field` réécrivent le Cerveau. Sur une installation existante, le bouton « Installer / compléter » n'ajoute que les pièces manquantes ; le bouton « Mémoire » du chat y emmène.

**Changer de dimension n'interrompt plus le Gardien** : une demande reste liée à la dimension où elle est partie ; si l'utilisateur en change pendant la réponse, le Gardien continue, ses créations, liens et modifications attendent son retour dans cette dimension (gardés dans le navigateur, même après un rechargement) et s'y appliquent alors ; ses travellings ne déplacent plus la caméra ailleurs. Le chat le signale.

**Recherche du haut** : elle remplace celle de la barre du bas (retirée du dock). Filtre en direct les nodes de la dimension ; Entrée cherche dans toutes les dimensions (score de la recherche de Nodz, nouvelle route `toolbox/search`) et parcourt les résultats en carrousel avec ‹ › (ou Entrée / Maj+Entrée), compteur « 2 / 12 · Budget », en voyageant vers la dimension du résultat.

**Node au style du Gardien** : icônes des barres d'outils du node d'un même trait clair avec halo au survol, choix du type en pilule sombre à chevron dessiné, poignée de taille en pastille de verre ronde ; tailles et positions inchangées (feel identique). Le chat et la liste des dimensions se ferment d'un clic en dehors.

**Profil** en cartes (identité, activité, parrainage, Premium, avis), coches dessinées au lieu d'emoji ; nouvelle icône du bouton Agents.

**Session conservée** : ouvrir `/universe` ne déconnecte plus. Un autre onglet, un rechargement ou un préchargement déconnectait la page ouverte (sauvegardes, profil, modèles et Gardien refusés). La fenêtre LOGIN / GUEST s'affiche toujours ; la déconnexion se fait par le profil. Un refus 401 dit s'il manque le cookie ou si la session est inconnue.

**Filtres globaux** (haut centre) : origine des nodes (Moi, Messages envoyés au Gardien, IA) et période de dernière modification (24 h, 7 j, 30 j) ; les nodes écartés et leurs liens s'estompent et ne captent plus la souris, rien n'est modifié dans Nodz. Les origines sont notées côté serveur (`NodeMark`, migration 0005) quand un message part au Gardien et quand l'IA crée un node.

**Le Gardien fait ce qu'il annonce** : un plan annoncé sans aucune action relance aussitôt le modèle (« rien n'a été fait, donne les actions ») ; les actions invalides lui sont renvoyées pour correction ; le node-réponse dit ce qui a été fait, au passé, et avoue l'échec quand rien n'a pu être fait. Le type d'un node (texte, image…) est de nouveau changé par le bon menu (le pont prenait le menu des polices).

**Images : FLUX.1 schnell** avec stable-diffusion.cpp (`SD_BIN`, voir DEPLOY.md) : pack en un clic (modèle et fichiers compagnons VAE, CLIP-L, T5-XXL, quantisation légère sur petite machine), l'Illustrateur dessine dans un node image (progression dans le fil de suivi), le modèle de texte est libéré pendant le dessin, réglages d'image par modèle (taille, étapes, guidage, échantillonneur, graine, threads, VAE par tuiles, tout sur CPU). Les images générées ne sont servies qu'à leur auteur.

**`/next` supprimé** : l'interface parallèle (`graph/static/nodz/`, `next.html`, route `/next`) est retirée ; `/universe` est l'unique interface. Le Gardien garde son petit client d'API (`toolbox/static/gardien/api.js`). Le modèle de données v2 et l'API `/api/v1` restent.

**Réglages fins des modèles** : panneau pleine largeur par modèle, en trois groupes décrits par le serveur (`toolbox/params.py`). GPU : offload par curseur de 0 à toutes les couches (lues dans l'en-tête GGUF) avec VRAM estimée et boutons CPU / Ce qui tient / Tout sur GPU, GPU principal, répartition multi-GPU et part de chaque carte, cache KV sur GPU, flash attention, cache K et V quantifiés (q8_0, q4_0). Mémoire et vitesse : contexte, batch, micro-batch, threads, threads du prompt, mmap, mlock, RoPE, libération. Échantillonnage : température, top P, top K, min P, typical P, pénalités de répétition, présence et fréquence, Mirostat, longueur, graine. Chaque agent peut avoir son propre échantillonnage. Un réglage de chargement modifié recharge le modèle à la demande suivante ; seuls les réglages choisis partent à llama-cpp-python.

**Tour de contrôle** (comme dans iAqua) : en haut à gauche de l'univers, CPU, RAM, GPU et VRAM (si NVIDIA), disque des modèles en barres vertes, ambres ou rouges, et le modèle en mémoire (pastille verte, bleue quand il travaille, file d'attente). Relue toutes les 3 s, traversée par les gestes (sélection, glissé) ; son en-tête ouvre Agents & modèles, qui l'affiche aussi.

**Barre de boutons permanente** : toujours visible en bas, dans le style de la tour de contrôle (verre sombre, coins de 14 px) ; la poignée qui l'annonçait disparaît.

**Interface modernisée** (`css/modern.css`, chargée en dernier, chrome seulement) : barre de boutons en dock de verre dépoli aux icônes claires, dimension courante et recherche en pilules, liste des dimensions en carte avec icônes dessinées (plus de ➕ ni de ✎), fenêtres et boutons arrondis (accueil, profil, renommage), variantes du mode clair. Les boutons Son et Export gardent enfin leur icône quand Nodz change leur état. Nodes, liens, roue de couleurs et navigation inchangés.

- `manage.py bootstrap` rend le compte local administrateur, même s'il existait déjà (installer des modèles demande un compte administrateur ; les invités consultent, et la fenêtre Agents leur explique comment passer administrateur).
- `GET /api/v1/toolbox/system` : ressources du serveur (`/proc`, `nvidia-smi`, disque de `MODELS_DIR`), modèle chargé et file du broker.
- App `toolbox`, portée de SquidMind (qui n'est plus un service à part) : modèles locaux (`LocalModel`), agents (`Agent`), broker à priorités, moteur llama-cpp-python optionnel (`requirements-ai.txt`).
- API `/api/v1/toolbox` : état du moteur, recherche et fichiers Hugging Face, recommandations, téléchargement et suppression de modèles (staff), agents par utilisateur (quatre agents de départ : Gardien, Rédacteur, Codeur, Illustrateur).
- Le Gardien (`POST /api/v1/toolbox/command`, flux SSE) : lit la demande et le plan courant, répond par un plan d'actions JSON contraint (créer, modifier, relier, archiver, nettoyer, déléguer), place les nodes sans chevauchement, délègue aux agents (texte, code) qui publient leur résultat dans le node visé. Tout naît en brouillon, rattaché à un `AIRun`.
- Outils du Gardien : créer, modifier le texte, apparence (couleur, forme, taille, verrou), mode d'affichage (texte, code, image…), lier et délier, portail vers un plan nouveau ou existant, supprimer (archiver), nettoyer, déléguer à un agent, brancher un modèle sur un agent, inventaire (plans, agents, modèles) suivi d'un nouveau tour de réflexion (3 tours au plus). Une action invalide est signalée et sautée, les autres s'appliquent.
- Navigation du Gardien : `focus` (travelling vers un node avec légende), `overview` (recul sur tout le plan), `travel` (voyage vers un autre plan) ; enchaînés, ils font une visite guidée ou un tutoriel. Le Gardien est un réalisateur qui navigue avec les gestes de l'humain (`navigation.js` : crans de molette, glissés, focus), joués avec un tempo de cinéma : départ en douceur, prise de hauteur pour les longs trajets, pinch ancré sur la cible, lent recul pendant la réflexion, cadrage des nodes créés. L'utilisateur reprend la main au premier geste.
- Parité avec Nodz v1 sur `/next` : Tab (saut de zoom), double-clic sur l'anneau (focus), flèches, drapeau et origine, liste des plans (Maj), recherche (Ctrl+F), plein écran ; liens de bord à bord en dégradé, trois styles, flèche au survol, clic = voyage, Suppr ; Espace chaîné (node relié de même couleur, ou liaison de la sélection) ; forme carrée ; poignée de taille ; outils du node à la sélection (type, couleur, forme, verrou, envoi vers un plan) ; bouton portail ; Ctrl+C/X/V ; défilement au bord pendant un glisser. Banc du feel : nouveau scénario `navigation` enregistré sur `/universe`, identique à 1e-3.
- Contenus sur `/next` : image, vidéo, audio, document (aperçu PDF, téléchargement, remplacement), 3D (visualiseur STL de v1 avec three.js, chargé à la demande), code, dessin (nouveau type `drawing`, format vectoriel de v1 : crayon, ligne, cercle, gomme, annuler/refaire, couleur, épaisseur) ; barre de mise en forme du texte (taille, gras, italique, souligné, couleur, emoji). Fichiers envoyés via `/api/v1/files` (12 Mo, réservés au propriétaire, texte extrait des PDF, Word, Excel, PowerPoint et TXT). Déposer des fichiers sur le canevas crée un node du bon type. La migration v1 → v2 reprend les dessins (`drawing`) et les images (`StoredFile`).
- Lien direct : clic droit glissé d'un node à un autre (en plus de l'Espace de v1).
- nginx : les statiques sont revalidés à chaque chargement (l'ancien `expires 7d` gardait d'anciens CSS et modules JS).
- Interface : `command.js` (barre de commande, flux SSE, réponse appliquée au store sans renvoi au serveur et annulable en un pas via `store.applyRemote` / `store.record`), `library.js` (bibliothèque, en bottom sheet sur mobile, suppression confirmée en deux temps), clavier virtuel pris en compte (`visualViewport`).
- nginx : bloc sans tampon et délai de 15 min pour le flux du Gardien.
- Réglages `.env` : `MODELS_DIR`, `HF_TOKEN`, `LLM_CTX` et `LLM_GPU_LAYERS` (auto par défaut), `LLM_THREADS`, `GUARDIAN_WORKERS`, `GUARDIAN_QUEUE`, `GUARDIAN_WEB`, `SD_BIN`.

## Phase 3 (en cours) : nouvelle interface

Ce qui a changé pour l'utilisateur : une nouvelle interface est disponible sur `/next`, à côté de `/universe`. Même navigation au pixel près (zoom, pan, glisser, sélection, téléportation), mais construite sur le nouveau modèle : nodes texte, liens, portails, annuler/refaire (Ctrl+Z / Ctrl+Y), sauvegarde automatique.

- Modules ES sans build (`graph/static/nodz/`) : store unique, catalogue d'actions (`create_node`, `update_node`, `move_nodes`, `delete_nodes`, `link_nodes`, `teleport`, `go_to_layer`, `select`) partagé par la souris, le clavier et bientôt l'IA ; transactions (un drag = un seul pas d'annulation).
- Caméra (`viewport.js`) reprenant exactement les maths de v1 ; le banc `tests/feel` passe sur `/next` (`NODZ_PAGE=/next npm run feel`).
- Rendu à la demande : un node rendu = un anneau + le contenu du type actif, monté seulement s'il est à l'écran ; plus aucun `children[N]`.
- Sauvegarde incrémentale groupée vers `/api/v1/changes`.

## Phase 2 : modèle de données v2 (gouvernance)

Ce qui a changé pour l'utilisateur : rien à l'écran pour l'instant. Le nouveau modèle de données et son API existent à côté de l'ancien ; la nouvelle interface s'appuiera dessus.

- App `graph` : plans, nodes à identifiant stable (UUID), contenu par type dans `payload`, provenance (humain, IA, import), statut brouillon/accepté/archivé, arêtes typées (lien, portail, dérivation, référence), historique append-only des versions (`NodeRevision`) et journal d'audit.
- API JSON `/api/v1` : plans, graphe d'un plan (avec l'autre extrémité des portails), écriture par lots transactionnels avec détection de conflit de version, historique d'un node, exécutions IA (`AIRun`).
- `python manage.py migrate_v1_to_v2` : copie idempotente des données existantes (plans, nodes, liens dédupliqués, portails) ; rien n'est supprimé côté v1, les contenus sans équivalent (dessin, rappels) sont conservés dans `payload.legacy`.
- Architecture : prise en compte du mobile (tactile, barre de commande, bottom sheets).

## Phase 1 (partielle) : version déployable en test

Ce qui a changé pour l'utilisateur : `/login/` ne plante plus, la date de création d'un node reste fixe, et Nodz fonctionne sans aucun CDN externe. Un serveur de test peut être installé en suivant `DEPLOY.md`.

- Corrections de l'audit : `Node.created_at` (auto_now_add), `uploaded_at` supprimé, doublon `generate_invite` supprimé, CSRF rétabli sur les codes de validation email, chemins statiques via `{% static %}`, redirection après connexion.
- Production : WhiteNoise pour les statiques, cookies sécurisés et en-tête proxy HTTPS hors debug, `CSRF_TRUSTED_ORIGINS` et chemin SQLite configurables, logs console, endpoint `/healthz`.
- Librairies auparavant chargées depuis des CDN non versionnés, désormais embarquées dans `static/vendor/` avec leur licence : htmx 2.0.11, jQuery 3.6.0, Chart.js 4.5.1, Velocity 1.5.2, jsPDF 2.5.1, svg2pdf.js 2.1.0.
- Déploiement : service systemd Daphne, site nginx avec WebSocket, script `deploy/update.sh`, `Procfile`.
- CI GitHub Actions : compilation, `check --deploy`, migrations, collectstatic, tests.
- Nodz peut être servi sous un chemin (`NODZ_URL_PREFIX=/nodz`) : statiques, `{% url %}`, appels `fetch` (via `static/js/base.js`), WebSocket et CSS relatifs. Déploiement de test sous `https://paintit.click/nodz/`.
- Cookies renommés `nodz_sessionid` / `nodz_csrftoken` (limités au préfixe) pour cohabiter avec paintit sur le même domaine. Les sessions existantes sont déconnectées une fois.
- WebSocket multi-utilisateurs : ne pointe plus sur `ws://localhost:8000`.
- Tutoriel supprimé (fenêtre d'aide et parcours guidé) ; ses nodes de démonstration provoquaient les erreurs de sélection, de glisser et de copier-coller. Il reviendra sous forme d'aide par l'IA.
- Intégration YouTube supprimée : type de node Video, lecteur, recherche, colonnes `video_content` / `video_link` (migration 0015). Les dépendances `requests` et `beautifulsoup4` disparaissent avec elle.

## Phase 0 : fork propre

Ce qui a changé pour l'utilisateur : rien dans l'interface. Nodz s'installe en local en 5 commandes, avec une base vide et un utilisateur local prêt à l'emploi.

- Configuration (clé secrète, debug, hôtes, SMTP, Stripe) lue depuis `.env` ; plus aucun secret dans le code.
- Emails affichés dans la console quand aucun SMTP n'est configuré.
- `.gitignore` (caches Python, `.env`, base SQLite, médias, fichiers statiques collectés).
- `requirements.txt` complet et épinglé à partir des imports réels.
- Commande `python manage.py bootstrap` : crée l'utilisateur local, son `Param` et son layer `Home` (idempotente, testée).
- Suppression du réglage inutilisé `WKHTMLTOPDF_CMD`.
