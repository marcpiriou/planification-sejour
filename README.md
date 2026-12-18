# Periplo — PWA

Planificateur de journées (week-end / vacances) : timeline avec heures de début/fin,
durées et trajets à pied ou en voiture. Version web installable (PWA).

## Prérequis
- Node.js 18+ (20/22 recommandé)

## Démarrer
```bash
npm install
npm run dev        # http://localhost:5173
```

## Build de production + test PWA en local
```bash
npm run build
npm run preview    # sert dist/ (service worker actif) ; --host pour tester depuis le téléphone
```

## Installer sur Android (PWA)
1. `npm run build && npm run preview -- --host`, ou déployez `dist/` sur un hébergement **HTTPS**
   (Vercel, Netlify, GitHub Pages…). Le service worker exige HTTPS (localhost excepté).
2. Ouvrez l'URL dans Chrome Android → menu ⋮ → **Ajouter à l'écran d'accueil**.
   L'app s'installe avec icône, plein écran et fonctionnement hors-ligne (précache).

## Points d'implémentation
- `src/escale.jsx` : le composant, **repris tel quel** depuis l'artefact Claude
  (facilite les futures mises à jour par simple remplacement du fichier).
- `src/storage-shim.js` : recrée l'API `window.storage` de l'artefact, adossée à
  `localStorage`. **Importé en premier** dans `main.jsx` (le composant calcule sa
  détection de stockage à l'évaluation du module). Les données sont donc persistées
  localement sur l'appareil (clé `escale:trips:v1`).
- PWA : `vite-plugin-pwa` (manifeste + service worker `autoUpdate`, précache).
- Styles : Tailwind CSS (classes standard) + utilitaires injectés par le composant
  (t10, t11, dim…) + police IBM Plex via `@import` (repli gracieux hors-ligne).

## Thème clair, sombre, ou celui du téléphone
L'écran Compte offre trois choix. « Clair » est la palette d'origine, inchangée
au pixel près. « Sombre » est une seconde palette complète. « Système » n'en fixe
aucune : il suit le réglage du téléphone et **change avec lui**, sans
rechargement — d'où l'écoute de `matchMedia` tant qu'il est retenu, et seulement
dans ce mode, un choix explicite n'ayant rien à suivre.

**Les couleurs sont devenues des variables CSS.** C'est la décision qui tient
tout le reste. La palette `C` ne porte plus `#16324A` mais `var(--c-ink)` ; les
quelque cinq cents endroits qui l'emploient n'ont pas bougé d'une ligne, et
changer de thème revient à poser un attribut sur `<html>`. Aucun rendu React
n'est déclenché : le basculement est immédiat et atteint jusqu'aux écrans qui ne
se redessinent pas — ce qu'un objet JavaScript échangé n'aurait pas fait, React
ne sachant pas qu'une constante de module a changé.

**Trois pièges, et ce qui les évite :**

- **Une `var()` ne se résout pas dans une image.** Les repères de la carte sont
  des SVG encodés en data-URI : aucune variable n'y vaut. Ils gardent donc des
  valeurs hexadécimales (`MARQUEUR_ETAPE`, `MARQUEUR_STAY`, et le `color` de
  chaque catégorie), ce qui est correct — ils se posent sur des tuiles Google.
  Chaque catégorie porte en plus une `teinte`, celle-là variable, pour tout ce
  qui relève de l'interface.
- **L'encre du TEXTE et l'encre en APLAT s'inversent.** `C.ink` est un marine
  foncé en clair, un quasi-blanc en sombre. Or il servait aussi de fond à la
  pastille active d'un sélecteur, avec un libellé blanc : en sombre, du blanc
  sur du quasi-blanc. D'où `C.encre` pour l'aplat et `C.surAccent` pour ce qu'on
  écrit dessus. La classe Tailwind `text-white`, qui supposait que tout aplat
  est sombre, a disparu au profit de `surAccent` — sur les accents éclaircis du
  thème sombre, du blanc tomberait à 2,3:1, quand le fond de nuit donne 8:1.
- **Le thème doit être posé avant le premier pixel.** Attendre React, puis la
  session, puis les métadonnées ferait commencer chaque ouverture par un éclair
  blanc. Un script en ligne dans `index.html` lit un miroir `localStorage` et
  pose l'attribut avant tout rendu. Ce miroir n'est pas la source de vérité — le
  compte l'est, pour valoir d'un appareil à l'autre — mais il est le seul
  lisible à cet instant.

**Ce que le thème atteint aussi.** `color-scheme` est déclaré, ce qui suffit à
faire suivre les listes déroulantes, les champs numériques et les barres de
défilement natives. Le logo est une image monochrome qu'aucune variable ne peut
atteindre : un filtre CSS l'éclaircit plutôt qu'un second fichier, qui finirait
par diverger du premier. Et la carte Google reçoit un style sombre, sans quoi
elle projetterait un rectangle blanc plein écran ; ses icônes de lieux restent
visibles, ce sont elles qu'on touche pour ajouter un point d'intérêt.

**Une réserve.** Avec un identifiant de carte vectorielle configuré
(`GOOGLE_MAP_ID`, voir plus bas), Google ignore `styles` : le fond de carte se
règle alors dans sa console, et l'application ne peut plus l'assortir seule.

## Carte de la journée
Le bouton carte de l'en-tête d'un séjour ouvre une carte Google **plein écran**,
déplaçable et zoomable, avec un repère par étape à sa couleur — indigo pour un
hébergement, teal pour le reste — le nom de l'étape écrit dans le repère.

Un hébergement qui ouvre **et** referme la même journée n'est pas une étape du
parcours mais son point fixe : il n'a qu'un repère, et sans numéro. Les numéros
restent ceux du parcours, de 1 à n, sans trou. Un hébergement présent d'un seul
côté de la journée — le soir de l'arrivée, le matin du départ — est bien une étape
et garde son numéro.

Un **point bleu** marque la position de l'utilisateur, suivie tant que la carte
reste ouverte (`watchPosition`, coupée à la fermeture — sans quoi le GPS
continuerait de tourner). Il est ancré en son centre, là où la goutte d'une étape
désigne du bout, et n'est pas cliquable : il informe, il ne doit pas intercepter
le toucher d'un repère qu'il recouvrirait.

Ce point n'entre **jamais** dans le cadrage de la carte, qui reste celui de la
journée : se trouver à 500 km de son séjour — la veille du départ, typiquement —
dézoomerait sinon la carte jusqu'à la rendre illisible. Le revers assumé est
qu'on est alors hors du cadre initial, et qu'il faut dézoomer à la main pour se
voir. Une permission refusée, ou un appareil sans position, ne laisse simplement
pas de point : c'est un repère de confort, pas une fonction dont l'écran dépend,
et rien ne justifierait un message d'erreur.

Toucher un repère ouvre la **fiche du lieu dans une bulle sur la carte**, sans
quitter l'application : c'est la fiche de Google elle-même (photos, note, avis,
horaires), rendue par le composant *Place Details* du **Places UI Kit**. Une seule
bulle est ouverte à la fois ; toucher la carte, ou le même repère à nouveau, la
referme. Un lien vers la page Google Maps complète reste sous la fiche.

Le chargement suit le contrat de `loading=async` : l'événement `load` du script ne
garantit rien, chaque bibliothèque (`core`, `maps`, `marker`, `places`) est attendue
par `importLibrary` avant usage. Sans cette attente, la toute première ouverture de
la carte tombait sur des classes encore absentes et restait blanche, la suivante
fonctionnant. `places` est la seule dont l'échec est toléré : sans elle, la carte
reste entière et les bulles se rabattent.

La fiche réclame un identifiant de lieu que l'application ne stocke pas : il est
résolu au premier toucher par l'Edge Function `place-photo`, qui le renvoie avec la
photo — une seule requête sert les deux, et le résultat est mis en cache avec celui
des vignettes de la timeline. Ce placeId passe la **même vérification** que la photo
(nom écrit par Google dans l'URL, distance au point épinglé) : une fiche de commerce
voisin serait aussi fausse qu'une vitrine en photo de domicile. Les fiches sont
facturées à l'affichage : ouvrir la carte n'en paie aucune, seul un toucher compte.

Deux cas sans fiche Google, où la bulle affiche ce que l'application sait du lieu
(nom, adresse ou coordonnées, lien Maps) : une étape sans lien Google — adresse
tapée, lien Airbnb ou Booking — et une fiche refusée par Google, dont la cause est
alors écrite dans la bulle. Le **Places UI Kit** doit être activé sur le projet
Google, en plus de l'API Maps JavaScript.

Une carte déplaçable aux repères cliquables ne peut pas être une image : elle vient
de l'API **Maps JavaScript**, dont le chargeur réclame la clé dans le navigateur.
Cette clé n'est donc pas dans le bundle : l'application la demande à l'Edge Function
`maps-key`, qui ne la remet qu'à un utilisateur connecté.

**Deux clés Google distinctes**, et c'est structurel — une seule ne peut pas servir
les deux usages :

| Secret Supabase | Restriction d'application | APIs |
|---|---|---|
| `GOOGLE_MAPS_BROWSER_KEY` | Référents HTTP du site | Maps JavaScript (+ Places UI Kit) |
| `GOOGLE_PLACES_KEY` | **aucune** | Places API (New), Routes API |

La clé serveur ne peut pas être restreinte par référent : un appel depuis une Edge
Function n'en a aucun, Google le refuserait (`Requests from referer <empty> are
blocked`). Ce qui la protège, c'est qu'elle ne quitte jamais la fonction, et que
les fonctions exigent une session utilisateur. À l'inverse, la clé de navigateur
est nécessairement visible de son porteur : seule la restriction par référent
borne son usage.

`maps-key` ne lit **que** `GOOGLE_MAPS_BROWSER_KEY`, sans repli. Le repli vers
`GOOGLE_PLACES_KEY` a existé, et il était piégeux : le secret manquant, la clé
serveur — non restreignable — partait dans le navigateur. Mieux vaut une carte en
erreur, visible, qu'un secret exposé en silence.

Un quatrième réglage s'ajoute, qui n'est **pas** un secret :
**`GOOGLE_MAP_ID`**, l'identifiant de carte vectorielle. Tout site à fond
vectoriel l'expose dans son code — mais il est propre au projet Google, comme les
clés, d'où le même canal (`maps-key`) plutôt qu'une valeur figée dans le dépôt.
Il est facultatif : absent, la carte se construit comme avant, en raster, sans
rotation proposée.

Un troisième secret, sans rapport avec Google Maps, complète la liste :
**`GEMINI_API_KEY`** pour les modes IA de l'écran Suggestions et pour le guide
d'un lieu (voir plus bas), avec `GEMINI_MODEL` en option. `place-reviews` est la
seule fonction à se servir des deux : `GOOGLE_PLACES_KEY` pour lire les avis,
`GEMINI_API_KEY` pour les résumer.

### Faire tourner la carte à deux doigts
Deux doigts qui pivotent changent le cap de la carte, et les libellés restent
lisibles — jamais couchés, jamais à l'envers.

**Ce qui rend cela possible, c'est le mode de rendu, pas un calcul de notre
côté.** Le fond servi jusqu'ici est **raster** : des tuiles d'image où les noms
de rues sont *dessinés*. Tourner une telle carte — par une rotation CSS du
conteneur, la seule voie possible sur du raster — retournerait chaque libellé
avec l'image. C'est précisément ce qu'il fallait éviter, et aucune contorsion ne
le rattrape : on ne redresse pas un texte déjà cuit dans un pixel.

Un fond **vectoriel** change la nature du problème. Google y dessine ses
libellés à chaque image, et les redresse lui-même à chaque changement de cap.
Nos repères, eux, sont posés en surcouche : ils ne tournent pas du tout. Il n'y a
donc **aucune contre-rotation** dans le code — et c'est vérifié comme tel : le
conteneur de la carte et toute sa pile de parents sont sans `transform`. Une
rotation qui apparaîtrait là serait le bug.

**Deux options, qui vont ensemble.** `headingInteractionEnabled` ouvre le geste,
mais n'a d'effet que sur un fond vectoriel, lequel demande un `mapId`. On ne pose
donc ni l'un sans l'autre : sans identifiant configuré, la carte est construite
exactement comme avant.

**L'inclinaison reste fermée** (`tiltInteractionEnabled: false`). Chez Google
elle vient du même geste à deux doigts, mais elle coucherait la carte en
perspective : nos repères, dessinés à plat, garderaient leur taille et
flotteraient au-dessus d'un sol fuyant. Seule la rotation a été demandée.

**Une boussole pour revenir au nord**, sous la croix de fermeture, et seulement
une fois la carte tournée : au nord, il n'y a rien à remettre au nord. Son
aiguille montre où le nord est passé — la carte ayant tourné de `cap`, le nord
est à `-cap`. Le retour s'anime sur un quart de seconde et par le plus court
chemin : depuis 350°, dix degrés, pas trois cent cinquante. Un saut de cap sur
une carte tournée fait perdre de vue ce que l'on regardait.

**Mise en service.** Créer un identifiant de carte dans la console Google Cloud
(*Google Maps Platform → Map management*), de type **JavaScript** et de rendu
**Vector**, puis le déposer dans le secret Supabase `GOOGLE_MAP_ID`. Rien
d'autre à changer. Attention au type : un identifiant de rendu raster, ou d'une
autre plateforme, ne donnera pas la rotation.

### Accès aux Edge Functions
Les neuf fonctions (`maps-key`, `resolve-place`, `travel-time`, `place-photo`,
`places-around`, `suggestions`, `place-reviews`, `place-guide`, `day-plan`)
consomment un quota facturé — Google, Gemini, ou les deux pour `place-reviews` :
elles vérifient donc chacune, en première instruction, que l'appel vient d'une
**session utilisateur** (`_shared/auth.ts`).

`verify_jwt` ne suffisait pas : la passerelle Supabase accepte aussi la clé
publiable comme jeton, et cette clé est dans le bundle public — les fonctions
étaient donc appelables par n'importe qui, sans compte. La
vérification s'appuie sur ce que la passerelle garantit déjà (la **signature**
du jeton, un JWT forgé étant refusé avant d'atteindre la fonction) et n'a donc
qu'à distinguer une session d'une clé d'API : lecture des revendications, sans
appel réseau ni secret supplémentaire. Une clé récente (`sb_publishable_…`) n'a
pas la forme d'un JWT ; une clé anon ou service_role héritée porte `role=anon`
ou `role=service_role`, jamais `role=authenticated`.

Côté client, rien à faire : supabase-js met le JWT de l'utilisateur connecté
dans `Authorization` et n'y met jamais la clé publique. Le préflight `OPTIONS`
reste libre, sans quoi le navigateur ne pourrait plus émettre l'appel.

### `resolve-place` : liste blanche des hôtes
La fonction va chercher l'URL qu'on lui donne. Sans garde, elle serait un relais
de requêtes sortantes (SSRF) : on ne suit donc que Google Maps, Airbnb et
Booking, et **la liste est revérifiée à chaque redirection** — `redirect: follow`
ne contrôlait que l'URL de départ, si bien qu'un lien court autorisé pouvait
mener n'importe où, service interne compris. Les sauts sont bornés à cinq.

Un hôte n'est accepté que si le libellé qui suit `google.` ou `airbnb.` est un
**suffixe public** (`fr`, `com`, `co.uk`…). C'est ce qui distingue `google.fr`
de `google.evil.com` : même forme, mais `evil.com` n'est pas un suffixe public,
et n'importe qui peut enregistrer ce nom puis le faire résoudre vers une adresse
interne. Le motif précédent, `/(^|\.)google\.[a-z.]+$/`, l'acceptait. Sont aussi
écartés : identifiants dans l'URL, port inhabituel, schéma autre que http(s).
Le point final d'un nom pleinement qualifié (`google.com.`) est normalisé avant
comparaison, sinon il déjouerait les tests de suffixe.

### Qui gère les accès d'un séjour
Le **propriétaire seul** (migration `0009`, fonction `is_trip_owner`). Les
policies d'écriture sur `trip_members` étaient conditionnées à `can_edit_trip()`,
donc satisfaites par un simple éditeur : en appelant l'API REST directement, un
collaborateur pouvait inviter des tiers, changer les rôles ou évincer les autres
membres. L'interface ne le proposait qu'à demi, mais l'interface n'est pas la
barrière — la RLS l'est.

Ce qui ne change pas : un éditeur modifie toujours librement le séjour et ses
activités, voit la liste des accès (l'écran de partage en a besoin), et peut se
retirer lui-même — d'où la clause sur son propre email dans `members_delete`.

## Suggestions
Le choix **Suggestions** du bouton « + » ouvre un écran de recherche de lieux.
Trois façons d'y chercher, choisies par un sélecteur à trois boutons bâti sur le
même modèle qu'« Auto / Heure fixe » dans le formulaire d'activité, le mode par
défaut en premier.

L'écran s'est d'abord appelé « Suggestions IA », quand Gemini était sa seule
source. Il ne l'est plus : son mode d'arrivée n'appelle aucune IA, et garder ce
nom aurait promis dans le menu ce que l'écran ne fait plus par défaut.

### Google Maps, le mode d'arrivée
C'est **le mode par défaut** : les lieux existent par construction, la liste
entière ne coûte qu'une requête là où la voie IA en dépense sept, et pour ce qu'on
cherche en cours de route — un parking, des toilettes, un glacier — l'annuaire
répond mieux qu'un modèle de langue. Le détail de ce mode est plus bas.

### Automatique (IA), à un toucher
Un **nuage de pastilles** — *activités*, *parking gratuit*, *parking*, *glacier*,
*restaurant*, *toilettes publiques* — et **un seul toucher lance la recherche** :
la demande est écrite pour vous à partir du lieu de référence. C'est le geste que
l'on fait neuf fois sur dix en cours de route, où l'on cherche un parking ou des
toilettes, pas une formulation.

Chaque pastille porte deux libellés : celui qu'on lit, court, et celui qui part
chez Gemini, au pluriel et parfois précisé. « **glacier** » devient ainsi « les
glaciers, c'est-à-dire les marchands de glaces » : seul, le mot se comprend aussi
comme une étendue de glace, et un modèle de langue n'a aucune raison de trancher
dans le bon sens.

Pendant la recherche, **toutes** les pastilles sont neutralisées et seule celle
touchée porte l'indicateur d'attente. Un second toucher ne relance donc rien :
chaque appel est facturé, et deux recherches concurrentes n'en afficheraient
qu'une.

Sans lieu de référence — journée encore vide, étape sans adresse ni lien — le
mode automatique **ne propose aucune pastille** et le dit, avec un raccourci vers
le mode manuel. « Les parkings autour de : » ne veut rien dire, et lancer la
recherche quand même dépenserait un appel pour rendre n'importe quoi. Quand
l'adresse est en cours de résolution, l'écran annonce l'attente plutôt que
d'affirmer qu'il n'y a pas de repère.

La demande composée **rejoint le champ du mode manuel** : passer en manuel après
une recherche automatique permet de l'affiner sans la retaper.

### Ce que fait le mode Google Maps
**Les mêmes pastilles, mais c'est l'annuaire de Google qui répond** (Edge Function `places-around`, *Nearby Search*). Un toucher,
et les lieux du type demandé autour du point de référence arrivent, du plus proche
au plus loin.

Le gain n'est pas seulement de quota, et il vaut d'être dit précisément :

| | Suggestions IA (Automatique) | Google Maps |
|---|---|---|
| Requêtes par recherche | 1 Gemini **+ 6 recherches Google** + 6 photos | **1 recherche Google** + 6 photos |
| Les lieux | écrits par un modèle, donc parfois inventés | existent, par construction |
| Position, note | à redemander lieu par lieu | dans la même réponse |

Six recherches Google deviennent une seule : c'est là que se joue l'essentiel de
l'économie, davantage que dans la différence de quota entre Google et Gemini. Et
une proposition inventée par un modèle, que personne ne reconnaît ensuite, ne peut
plus arriver.

Ce que le mode Google Maps ne sait pas faire, et pourquoi :

- **« Parking gratuit » n'y figure pas.** Google n'a pas de type pour cela, et
  distinguer le gratuit du payant demanderait `parkingOptions`, un champ du palier
  « Enterprise + Atmosphere » — le plus cher — pour une donnée qu'il ne renseigne
  que par endroits. La pastille est donc retirée de ce mode, et l'écran écrit
  pourquoi plutôt que de laisser croire à un oubli. Rendre des parkings payants
  sous une étiquette « gratuit » serait le pire des trois choix.
- **Aucune description rédigée.** Google n'en écrit pas : c'est la catégorie qu'il
  attribue au lieu (`primaryTypeDisplayName` — « Glacier », « Parking public »)
  qui en tient lieu. Elle a un mérite propre : un résultat hors sujet se voit d'un
  coup d'œil. Palier Pro, donc gratuite.
- **Une demande libre est impossible** : on cherche par type de lieu autour d'un
  point, pas par phrase. Pour « un musée d'art moderne ouvert le lundi », les
  modes IA restent les seuls.

Deux détails d'implémentation qui comptent :

- Les types de lieux (`tourist_attraction`, `parking`, `ice_cream_shop`,
  `restaurant`, `public_bathroom`…) vivent **dans l'Edge Function**, pas dans le
  bundle : le navigateur n'envoie qu'un mot-clé. Un type inconnu ferait refuser
  toute la requête par Google, et laisser la page en dicter un ouvrirait la porte à
  des recherches qu'on n'a pas prévu de payer. Un sujet non répertorié est refusé
  **sans consommer de quota**.
- `includedPrimaryTypes`, et non `includedTypes` : on veut ce que le lieu **est**,
  pas ce qu'il propose accessoirement — un supermarché qui vend des glaces n'a rien
  à faire dans une liste de glaciers.
- Rayon unique de **15 km**, large à dessein. Le classement par distance met de
  toute façon le plus proche en tête ; un rayon serré ne rendrait rien du tout en
  pleine campagne, et la distance étant écrite sur chaque carte, c'est à
  l'utilisateur de juger si 12 km valent le détour.

Ce mode reste **sourd à Gemini pour la liste**, mais déplier une carte y appelle
toujours la synthèse des avis, donc Gemini. C'est un geste à part, choisi carte par
carte.

### Manuel
Une demande en langage courant — « Recherche les activités à Biarritz ». Le champ
tient sur **deux lignes** : une demande dépasse souvent une ligne, et on veut la
relire en entier avant de lancer une recherche facturée. Le champ **grandit
ensuite avec son contenu** — une demande de cinq lignes ne se relit pas par une
fenêtre de deux — jusqu'à 200 px, au-delà de quoi il défile : sans cette borne, un
collage un peu long repousserait le bouton de recherche hors de l'écran. Le bouton
**Rechercher** reste inactif tant que rien n'est écrit, et se change en
indicateur d'attente pendant l'appel.

### La demande préremplie
Le champ s'ouvre déjà rempli de « **Recherche les activités autour de :** » suivi
du repère du lieu **qui précédera l'étape ajoutée**. On cherche presque toujours à
côté de là où l'on sera, et retaper une ville à chaque fois n'apporte rien ; « autour
de » cadre par ailleurs la recherche bien mieux qu'un nom de région.

Le lieu précédent dépend du chemin d'ouverture : le « + » d'un trajet désigne
l'étape qui précède ce trajet ; le bouton flottant, qui ajoute en fin de journée,
désigne la **dernière étape du jour**.

Le repère est **toujours une adresse postale, jamais une URL**. Un lien Google
Maps collé tel quel ne se cherche pas : « les activités autour de
https://maps.google.com/… » ne dit rien à un modèle de langue, qui ne suit aucune
adresse web.

Deux chemins, donc :

- Le lieu **porte déjà son adresse** — adresse tapée, proposition située par
  Google : elle est écrite d'emblée, sans aucune requête.
- Le lieu n'est connu que par son **lien Maps** : l'adresse est demandée à Google
  avec le nom que Google lui-même a écrit dans l'URL, ancré sur les coordonnées du
  lien. C'est le même appel `place-photo` que celui des vignettes de la timeline,
  qui renvoyait déjà cette adresse sans que personne la lise — le plus souvent
  elle est donc **déjà en cache** et arrive instantanément. Sinon une mention
  discrète signale l'attente, et le champ se complète à l'arrivée.

L'adresse n'écrase jamais une frappe : si le champ a bougé pendant la résolution,
elle est simplement abandonnée. Et si Google ne reconnaît pas le lieu, le nom
inscrit dans l'URL sert de repli — c'est un nom de lieu réel, lui, contrairement
à un libellé libre comme « Pique-nique », qui reste écarté.

Sans repère utilisable — un lieu sans adresse ni lien, ou une journée encore vide
— l'amorce est **écrite quand même** et s'arrête après les deux-points, espace
final compris : il n'y a plus qu'à compléter. Le revers assumé est que le bouton
**Rechercher** est alors actif alors que la phrase ne désigne aucun lieu ; lancée
telle quelle, la recherche ne rapportera rien (« Aucune suggestion pour cette
demande »), pour un appel dépensé.

Le préremplissage n'a lieu qu'**à l'ouverture** : ensuite le champ appartient à
l'utilisateur, qui l'efface ou le réécrit sans que l'application y revienne.

Deux services enchaînés, et non un seul :

1. **Gemini** écrit les propositions (Edge Function `suggestions`). La sortie est
   contrainte par un `responseSchema` — `{ nom, description, lieu }` — plutôt
   qu'analysée à la main : il n'y a ni texte d'accompagnement à retirer ni JSON
   approximatif à réparer. La consigne réclame le **nom usuel exact** du lieu,
   une description factuelle d'une à deux phrases, et un `lieu` de la forme
   « Nom, Ville, Pays » qui suffise à le situer sans ambiguïté.
2. **Google Places** situe chaque proposition (Edge Function `place-photo`, déjà
   en place pour les vignettes de la timeline) : photo, coordonnées, adresse,
   note et `placeId`. Cette seconde étape part **proposition par proposition, en
   parallèle**, et l'écran **attend qu'elle soit revenue** avant d'afficher la
   liste — le classement par distance suppose de connaître les distances, et une
   liste qui se réordonne sous le doigt pendant qu'on la lit serait pire qu'une
   seconde d'attente. Une mention dit ce qui se passe pendant ce second temps,
   pour qu'il ne passe pas pour un écran figé.

### Classées par distance, note affichée
Quel que soit le mode, les propositions sont rangées **du plus proche au plus
lointain** du lieu de référence, et chaque carte porte en haut à droite, en
petit : la **distance** et la **note Google** (`3,2 km · 4,6 ★`).

- L'ordre de pertinence de Gemini est refait : sur la route, ce qui décide n'est
  pas ce qu'un modèle juge remarquable mais ce qui est à cinq minutes.
- Une proposition que Google n'a pas reconnue n'a ni position ni note : elle passe
  **en fin de liste**, sans chiffre inventé. Un lieu sans avis n'affiche pas
  d'étoile plutôt qu'un « 0/5 » mensonger.
- Les distances sont **à vol d'oiseau** (haversine côté client, aucune requête) et
  l'écran le dit. Un temps de trajet réel coûterait un appel Directions par
  proposition, pour un chiffre qui ne sert qu'à comparer.
- Sous le kilomètre, l'affichage passe en mètres arrondis à la dizaine ; une
  proposition qui est le lieu de référence lui-même indique « sur place ».

Les deux chiffres sont sur **leur propre ligne**, au-dessus du nom, et non à côté :
la carte est étroite — vignette à gauche, bouton d'ajout à droite — et deux
chiffres posés en bout de titre réduisaient « Jardim de Santa Bárbara » à une
colonne d'un mot par ligne.

D'où vient le point de mesure : les **coordonnées du lieu de référence** quand
elles sont connues (cas courant, et gratuit) ; sinon celles de l'étape d'avant, en
remontant la journée ; sinon une recherche Google sur son adresse, faite **au
moment de la recherche** et pas à l'ouverture de l'écran — inutile de payer une
requête pour un écran qu'on refermerait sans rien chercher.

La note vient du même `searchText` que la photo, via un drapeau `avecNote`. Les
champs `rating` et `userRatingCount` font passer la requête du palier **Pro** au
palier **Enterprise** chez Google (~32 → ~35 $ / 1000 au-delà du quota gratuit) :
c'est pourquoi seul l'écran Suggestions les demande, les vignettes de la
timeline restant au palier Pro. L'alternative — une fiche détaillée par
proposition — serait une **seconde requête** facturée à chaque fois.

Un modèle qui écrit des noms de lieux peut en inventer, et la vérification de
`place-photo` est la même que pour la timeline (mots entiers, distance au point
épinglé) : une proposition que Google ne reconnaît pas garde **l'icône de
bâtiment générique** et n'emporte aucune coordonnée — mieux vaut une étape sans
point sur la carte qu'une étape posée au mauvais endroit. La mention sous la
liste le dit à l'utilisateur : ce sont des propositions, à vérifier.

### Déplier une carte
Toucher **la photo ou le texte** d'une proposition agrandit sa carte. Elle passe
alors en pleine largeur — photo en bandeau au-dessus, texte dessous — plutôt que
de garder sa vignette à gauche : à côté d'une image et d'un bouton, le texte
n'aurait qu'un tiers de la largeur, et « voir le texte complet » reviendrait à le
lire dans un couloir de trois mots. Le descriptif n'est plus tronqué à trois
lignes, l'adresse s'affiche en entier.

La carte dépliée montre en plus une **synthèse en trois points des avis Google**
du lieu (Edge Function `place-reviews`) : la fiche Google donne les avis et la
note, Gemini en tire trois phrases courtes. La consigne lui demande de rendre
compte de ce qui revient réellement, **critiques comprises** — un lieu bien noté
qui fait attendre mérite que l'attente soit dite, sinon la synthèse n'est qu'une
brochure.

Trois précautions, parce qu'un résumé automatique d'avis se croit facilement plus
solide qu'il n'est :

- Google ne communique que **cinq avis** par son API, ceux qu'il juge les plus
  pertinents — pas un échantillon représentatif. L'écran l'écrit noir sur blanc
  (« Résumé par Gemini des 5 avis que Google communique, non de tous ») plutôt
  que de laisser croire à un résumé des 12 000 avis que la note recouvre.
- Un lieu **sans avis rédigés** affiche sa note et le dit ; aucune synthèse n'est
  fabriquée à partir de rien, et Gemini n'est même pas appelé.
- Le texte des avis vient de tiers. La consigne est donc posée en
  `systemInstruction`, séparée de ce texte, et la sortie est contrainte par un
  schéma : un avis qui contiendrait des instructions n'a rien à détourner — au
  pire il fausse un résumé.

L'appel part **à l'ouverture d'une carte, jamais en lot**. Résumer d'emblée les
six propositions coûterait six fiches Google et six appels Gemini pour un texte
qu'on ne lira peut-être pas. Le résultat est mis en cache par `placeId` : replier
puis rouvrir, ou relancer la même recherche, ne repaie rien.

Le « + » d'une carte ajoute l'étape **directement à la journée affichée**, sans
passer par le formulaire : 60 minutes, le descriptif en
note, et l'heure suivant la règle habituelle (fixe à 09:00 pour la première du
jour, « auto » ensuite). La carte ne disparaît pas — on parcourt la liste en en
prenant plusieurs, il faut voir où l'on en est. L'écran reste ouvert d'autant.

La **catégorie suit la pastille touchée** : un restaurant devient une étape
« repas », un parking un « transport », un glacier un « café / pause ». Tout ranger
en « visite » obligeait à corriger chaque étape après coup, alors que la pastille
disait déjà de quoi il s'agissait. Une demande libre, elle, ne dit rien de la
nature du lieu et retombe sur « visite ».

Son « + » devient alors une **croix rouge qui retire l'étape de la journée** :
même bouton, même taille, il bascule. Se tromper de proposition se répare donc
d'un toucher, sans quitter l'écran ni rouvrir la timeline. C'est bien une
suppression, explicite en base comme celle de l'éditeur.

Deux points que cela impose :

- La carte retient l'**identifiant** de l'activité qu'elle a créée, non un simple
  drapeau : c'est ce qui lui permet de retirer celle-là et pas une autre. Un ajout
  qui n'aurait rien créé ne fait pas basculer le bouton, faute de quoi il offrirait
  de retirer une étape inexistante.
- L'ancre d'insertion est une **pile**. Elle avance à chaque ajout pour que les
  propositions se suivent dans l'ordre pris, mais un retrait la fait reculer —
  sans quoi retirer la dernière étape ajoutée laissait l'ancre sur une activité
  disparue, et l'ajout suivant repartait silencieusement en fin de journée.

Une **nouvelle recherche** rend toutes les cartes à leur « + » : la liste s'est
renouvelée, mais les étapes déjà ajoutées restent au programme.

Deux économies de requêtes, l'API Places étant facturée à l'appel :
`place-photo` renvoie désormais coordonnées, nom et adresse **avec** la photo —
`searchText` vient de les lire, les redemander ailleurs serait une seconde
recherche pour rien — et le cache des vignettes est **amorcé** au moment de
l'ajout, si bien que la timeline n'interroge pas Google pour un lieu qui en
revient à l'instant.

Le nom affiché reste celui de Gemini, mais c'est celui de **Google** qui est
enregistré dans `place.mapsName` : c'est lui qui retrouvera la photo une fois
l'étape sur la timeline (« Musée de la Mer » chez Gemini, « Aquarium de
Biarritz » chez Google).

Configuration : la clé vit dans le secret Supabase **`GEMINI_API_KEY`**, jamais
dans le dépôt ni dans le bundle. Sans elle, la fonction répond en clair
« aucune clé Gemini configurée » plutôt que d'échouer sans explication.
Garde-fous : demande tronquée à 500 caractères, six propositions au plus —
chacune coûtant ensuite une recherche Google.

Depuis 2026, une clé Gemini est une **« auth key »**, liée à un compte de
service que Google crée pour vous : c'est toujours une simple chaîne envoyée
dans `x-goog-api-key`, sans échange de jeton OAuth, mais les anciennes clés
« standard » ne sont plus acceptées. Le plus court pour en obtenir une reste
[AI Studio](https://aistudio.google.com/api-keys), qui fait la liaison seul —
la console Cloud impose sinon un `gcloud beta services api-keys create
--service-account=…`. À ne pas confondre avec une **clé de compte de service**
(le fichier JSON sous IAM), qui est un autre objet, souvent interdit par une
règle d'organisation, et dont on n'a pas besoin ici.

L'appel à Gemini — liste de modèles, repli, sortie contrainte par un schéma —
est mutualisé dans `_shared/gemini.ts` : `suggestions`, `place-reviews`,
`place-guide` et `day-plan` s'en servent, et une mise à la retraite de modèle ne
se corrige qu'à un seul endroit.

### Les modèles, et pourquoi il y en a trois
`gemini-3.6-flash`, puis `gemini-3.5-flash`, puis `gemini-3.5-flash-lite` en
dernier recours (liste dans `_shared/gemini.ts`). Google retire ses modèles
vite et sans préavis utile : `gemini-2.0-flash`, premier défaut de cette
fonction, répondait déjà `404 no longer available` le jour de sa mise en
service. Un second nom transforme cette coupure en simple perte de qualité au
lieu d'une panne.

Le repli joue sur **deux familles d'échec** : un 404, modèle retiré, et un
**503 / 500 / 502 / 504**, qui décrit la capacité de ce modèle-là et non la
validité de la demande. Ce second cas a mis l'écran à l'arrêt en production :
`gemini-3.5-flash` répondait « This model is currently experiencing high demand »
et le repli, restreint au 404, n'entrait pas en jeu — une saturation passagère
devenait une panne, affichée par un « recherche impossible » qui ne disait rien.

Tout le reste — clé refusée, quota du compte, demande invalide — échouerait à
l'identique sur le modèle suivant : insister ne ferait que doubler la latence d'un
échec certain. Le secret facultatif `GEMINI_MODEL` impose un modèle unique —
c'est un choix explicite, on ne lui cherche pas de remplaçant.

Une seule passe sur la liste, et non deux : Google met parfois plus de vingt
secondes à prononcer son 503, si bien qu'insister ferait attendre une minute pour
rien. Chaque appel est par ailleurs borné à **25 secondes** (`AbortSignal.timeout`) :
sans cette borne, un appel qui ne revient pas laisse la passerelle Supabase couper
la requête, et le client reçoit une erreur sans corps lisible — précisément le
« recherche impossible » muet. Les deux modèles saturés, l'écran affiche
« Gemini est momentanément saturé — réessayez dans un instant » : relancer est
alors le geste de l'utilisateur, en un toucher sur la même pastille.

**Le relais (décembre 2026).** Une troisième sorte de panne : `gemini-3.6-flash`
et `gemini-3.5-flash` ne répondaient plus du tout — ni 503 ni 404, une requête
pendue au-delà de 45 s, même pour « Réponds juste OK » — alors que
`gemini-3.5-flash-lite`, avec la même clé, répondait en moins de 3 s. Essayés en
série, deux modèles muets coûtaient 50 s avant tout repli : une panne de fait.
Désormais, un modèle resté muet après **un quart du délai** (6 s sur 25 s) n'est
pas abandonné, mais le suivant part **en parallèle**, et la première réponse
valable l'emporte ; les appels encore en vol sont alors coupés (jamais celui qui
a répondu, dont le corps reste à lire). Un 404 ou un 503 fait passer au suivant
sans attendre ; une clé refusée arrête tout. Pire cas, trois modèles muets :
2 × 6 s + 25 s ≈ 37 s, sous les 150 s de la passerelle — 2 × 10 s + 40 s pour
`day-plan`, qui élargit son délai.

L'appel passe par `:generateContent`, que Google qualifie désormais de
« legacy » au profit de l'*Interactions API*, mais qu'il déclare pleinement
supporté et sans date de fin. Rien à migrer tant que c'est vrai.

## Planifier la journée
Le choix **Planifier la journée**, en tête des menus « + », compose une journée
entière — ou le créneau compris entre deux étapes — à partir d'un point de
départ et de quelques réponses, puis l'insère dans la timeline. Suggestions
propose des lieux un par un autour d'un repère ; ici, c'est l'enchaînement qui
compte : l'ordre, les durées, le repas de midi, le retour à l'hébergement.

Les menus « + » portent donc cinq choix : Planifier la journée, Suggestions,
Hébergement, Activité depuis la carte, Activité. Le nouveau se place **en
haut**, loin du pouce : on ne planifie pas une journée toutes les cinq minutes.

### Un questionnaire, pas une conversation
Un seul écran, déjà rempli : départ, créneau, envies (randonnée, nature,
activités enfants, culture, baignade, gastronomie, sport, détente), avec qui —
et l'âge des enfants —, rythme, déplacement et rayon, repas de midi, budget, et
une précision libre de 300 caractères au plus. Chaque réponse se donne d'un
toucher, et l'ensemble se relit avant de lancer un appel facturé : c'est la
règle de l'écran Suggestions. Une conversation avec Gemini aurait coûté un appel
par échange, pour une attente impossible à prévoir.

Rien n'est mémorisé d'une fois sur l'autre : les valeurs par défaut reviennent à
chaque ouverture (rythme équilibré, voiture, 30 minutes, restaurant). C'est un
choix ; le jour où retaper « En famille, 3-6 ans » pèsera, ce sera une
préférence du compte, dans ses métadonnées — sans migration.

La question du repas n'apparaît que si le créneau couvre midi : sinon la demande
part sans étape repas.

### D'où part le programme, et où il s'arrête
L'**ancre** est l'étape qui précède le « + » touché ; le programme s'insère juste
après elle. Deux cas particuliers :

- le **coucher** d'un hébergement n'est jamais l'ancre : le soir, on y rentre. On
  recule d'une entrée, et le coucher devient l'arrivée du programme. Le bouton
  flottant, qui désigne la dernière entrée du jour, tombe ainsi sur la dernière
  étape avant le retour à l'hébergement ;
- une journée **vide**, sans hébergement : rien n'ancre le programme. Le départ
  se tape, l'heure de début se choisit, et la première étape la porte en heure
  fixe — comme la première étape saisie à la main.

Le **début** du créneau découle de l'ancre — sa fin, ou l'heure de départ d'un
matin — et ne se règle pas dans le questionnaire : le départ d'un matin se règle
sur l'hébergement, et deux réglages pour une même heure finiraient par
diverger. La **fin** proposée est l'heure fixe de l'étape suivante quand elle en
a une (réservation, arrivée réglée), sinon 18 h, l'heure d'arrivée proposée pour
un hébergement. Une étape suivante en « auto » sera simplement décalée, et
l'écran le dit.

Le **départ** est l'adresse de l'ancre, calculée comme l'amorce de Suggestions
(`repereDepuis`, remontée de la journée comprise quand l'ancre n'a pas de
coordonnées). Il reste modifiable : un départ réécrit est situé chez Google au
moment de la demande, pas à chaque frappe.

### Gemini écrit, Google vérifie
L'Edge Function `day-plan` appelle Gemini par `_shared/gemini.ts` (mêmes
modèles, même repli). Sa sortie est contrainte par un `responseSchema` :
`titre`, `resume`, `etapes[]` (`nom`, `lieu`, `categorie`, `duree_min`,
`description`, `conseil`, `rando`) et `avertissements[]`, chaque champ étant
vérifié et borné avant de repartir.

- **Le navigateur n'envoie que des mots-clés** — `randonnee`, `famille`,
  `equilibre` —, que la fonction traduit en phrases. Une clé inconnue est
  refusée en 400 **sans appeler Gemini** : la page ne décide ni de ce qu'on
  demande, ni donc de ce qu'on paie. C'est le principe des sujets de
  `places-around`.
- **Les textes libres restent dans le message**, jamais dans la consigne : la
  précision et l'affinage disent des préférences, ils ne réécrivent pas les
  règles.
- **Le rythme devient un nombre d'étapes** (2-3, 3-4 ou 5-6, repas non compris) :
  c'est ce qu'un modèle sait respecter, là où « tranquille » se lit de mille
  façons.
- **La date en toutes lettres** — « dimanche 11 octobre 2026 » — donne le jour
  de la semaine et la saison, qu'une date ISO obligerait à calculer.
- **Les lieux déjà au programme du séjour** sont envoyés pour ne pas être
  reproposés : le lac de la veille n'a pas à revenir.
- **Randonnée** : `lieu` est le départ du sentier. Distance, dénivelé et niveau
  ne sont donnés que si le modèle les connaît avec assurance, et s'affichent
  précédés d'un « ≈ » — ils viennent de sa mémoire, pas d'un relevé de terrain.
  La consigne lui interdit d'inventer un sentier.
- **Ni horaire ni tarif** dans ce qu'écrit Gemini : les horaires viennent de
  Google.
- **40 s par modèle** au lieu de 25 (option `delaiMs` de `demandeJson`) : une
  journée s'écrit plus lentement que six suggestions. Deux essais restent sous
  les 150 s d'inactivité au-delà desquelles la passerelle Supabase répond 504.
  L'option est facultative et sa valeur par défaut inchangée : les trois autres
  fonctions n'ont pas à être redéployées pour elle.

Chaque étape est ensuite située par `place-photo` — position, photo, note,
horaires —, en parallèle, comme les propositions de Suggestions ; l'écran attend
que tout soit revenu avant d'afficher.

L'**ancrage de Gemini sur Google Maps** a été écarté : 25 $ les 1 000 requêtes,
obligation d'afficher les sources Google Maps juste sous le texte, compatibilité
avec une sortie contrainte par un schéma non documentée, et une documentation
qui le dit limité aux demandes en anglais.

### Les horaires, sans surcoût
`place-photo` accepte `avecHoraires` : `places.regularOpeningHours` rejoint alors
le masque de champs. Ce champ est du **même palier « Text Search Enterprise »**
que la note, déjà demandée : il ne coûte rien de plus. `fetchLieu` le demande
donc à chaque fois — un seul cache sert Suggestions et ce nouvel écran —, tandis
que les vignettes de la timeline restent au palier Pro. Sans le drapeau, la
réponse est exactement celle d'avant.

L'aperçu en tire, pour l'heure estimée de chaque visite : « Ouvert 10:00–19:00 »,
« Ouvert le dimanche 14:00–18:00 seulement » quand la visite déborde, « Fermé le
lundi ». Une période qui passe minuit est rattachée au bon jour, du samedi au
dimanche compris. Un lieu sans horaires déclarés — un sentier, une plage — n'a
aucune mention, plutôt que d'être cru fermé. Limite assumée : ce sont les
horaires **habituels**, une fermeture exceptionnelle n'est pas vue.

### L'aperçu : écarter, affiner
Les étapes gardent l'ordre de Gemini : c'est un itinéraire, pas une liste à
trier par distance. Chaque carte porte une case, l'heure estimée, la durée, la
distance au départ et la note.

Sont **décochées d'office**, la raison écrite sur la carte :

- ce que Google ne reconnaît pas — sans doute inventé, et sans position il n'y
  aurait aucun trajet à calculer ;
- ce qui est fermé ce jour-là ;
- ce qui est à plus d'une fois et demie le rayon demandé — un homonyme reconnu
  ailleurs.

Rien n'est supprimé : la case se recoche d'un toucher.

Les **heures estimées** se calculent comme la timeline les calculera — même
`legBetween`, même départ depuis l'ancre —, et les trajets réels sont demandés à
`travel-time` dès l'aperçu. Mis en cache, ils servent tels quels à la timeline
après l'insertion : rien n'est payé deux fois. Décocher une étape recalcule
tout. La fin estimée est comparée à l'heure fixe de l'étape suivante — la
dépasser la ferait repasser en « auto » à l'insertion, et une réservation
glisserait sans qu'on l'ait voulu — ou, à défaut, à la fin souhaitée.

**Affiner** renvoie les mêmes réponses, le programme affiché et une demande libre
(« moins de route »). Les cases décochées y comptent comme un avis : Gemini
reçoit ces étapes marquées « écartée par l'utilisateur », et la consigne lui
interdit de les reproposer. Une étape inchangée est déjà dans le cache de
`fetchLieu` : la situer ne repaie rien.

Le bouton **retour** du téléphone ramène de l'aperçu au questionnaire, réponses
intactes ; une réponse qui arriverait ensuite est ignorée, comme une recherche
chassée par la suivante dans Suggestions.

### Une insertion, une sauvegarde
« Ajouter N étapes à la journée » pose toutes les étapes retenues après l'ancre,
dans l'ordre du programme, puis referme l'écran.

Boucler sur `addSuggestion` ne convenait pas : il part du séjour tel qu'au
dernier rendu, si bien que chaque ajout aurait effacé le précédent et que seule
la dernière étape aurait survécu. `insereEtapes` enchaîne donc les insertions —
chacune part du résultat de la précédente, l'ancre avançant d'étape en étape —
et `addPlan` n'appelle `commit` qu'une fois : une sauvegarde, un seul `upsert`.
`activitesAvecInsertion` est sortie de `SejourApp` pour cela ; elle ne dépendait
que de ses paramètres.

Chaque étape est bâtie comme une proposition de Suggestions
(`etapesEnActivites`) : nom Google gardé dans `place.mapsName` pour retrouver la
photo, cache des vignettes amorcé, description, conseil et fiche de randonnée en
notes. Le mode de trajet suit le questionnaire, à une nuance près : « Voiture »
vaut le mode **automatique** et non la voiture — entre le parking et le départ du
sentier, on marche.

Aucune donnée nouvelle n'est enregistrée : ce sont des activités ordinaires,
**sans migration**.

### Coût d'un programme
| Poste | Volume | Gratuit / mois | Au-delà |
|---|---|---|---|
| Gemini (`day-plan`) | 1 appel, +1 par affinage | quota Gemini du projet | — |
| Text Search Enterprise (`place-photo`) | 8 au plus, en cache | 1 000 | 35 $ / 1 000 |
| Compute Routes (`travel-time`) | 9 au plus, en cache, réutilisés par la timeline | 10 000 | 5 $ / 1 000 |

Soit environ 120 programmes par mois dans la franchise Enterprise, partagée avec
Suggestions, et environ 0,33 $ le programme au-delà.

### Déploiement
Deux fonctions à déployer **avant** que le front n'arrive en ligne : `day-plan`,
nouvelle, et `place-photo`, rétrocompatible. Sans la première, l'écran
afficherait son message d'erreur ; sans la seconde, les horaires manqueraient
simplement à l'aperçu.

## Rappels avant chaque étape
Dans « Modifier le séjour », la rubrique **Rappels** envoie une notification
sur le téléphone avant chaque activité et chaque départ du matin d'un
hébergement — « Dans 15 min · Lac d'Orédon », l'heure et le lieu dessous. Le
délai se choisit parmi 5, 10, 15, 30 min et 1 h. Toucher la notification ouvre
le séjour sur le jour de l'étape.

Le réglage est **personnel** : chaque membre d'un séjour partagé active ses
rappels, choisit son délai, et les reçoit sur ses propres appareils. Ni
l'arrivée du soir dans un hébergement, ni le point de départ et de retour ne
déclenchent de rappel.

### Pourquoi le serveur, et pas le téléphone
Une application web ne peut pas programmer une notification : aucune minuterie
du navigateur ne survit à la fermeture de l'application. Le rappel part donc du
serveur, par **Web Push**, à l'heure dite :

1. pg_cron interroge la base chaque minute (`rappels_en_attente()`), et
   n'appelle l'Edge Function `send-reminders` que s'il y a quelque chose à
   envoyer ;
2. `send-reminders` **réserve** les rappels dus (`rappels_a_envoyer()`, qui les
   inscrit dans `reminders_sent`) puis les envoie. Réserver avant d'envoyer
   garantit qu'un rappel ne part jamais deux fois, même si deux appels se
   chevauchent ;
3. le service de push du téléphone (Google, Apple) le remet, et le service
   worker (`public/push-sw.js`) l'affiche.

Un rappel en retard de plus de dix minutes — après une panne — est abandonné
plutôt qu'envoyé pour une étape déjà annoncée depuis longtemps. Le service de
push ne le garde pas au-delà du début de l'étape (`TTL`).

### L'heure réelle d'une étape est publiée par l'application
Les heures « auto » se déduisent des temps de trajet Google, mis en cache dans
le navigateur ; le serveur ne saurait les recalculer sans repayer Google. Après
chaque modification, et quand des temps de trajet réels arrivent, l'application
publie donc l'heure de chaque étape à venir dans `trip_schedule`. Une empreinte
évite de réécrire ce qui n'a pas bougé.

Limite assumée : un jour jamais affiché est publié avec les trajets **estimés**.
L'écart se compte en minutes, et disparaît dès que le jour est ouvert.

Seuls les éditeurs publient (la base le refuse aux lecteurs) ; un lecteur reçoit
ses rappels à partir des horaires publiés par les éditeurs.

### L'icône de la notification
Android affiche de lui-même l'icône de l'application à gauche du texte :
la notification ne passe donc **pas** d'`icon`, qui ajouterait la même image en
grand à droite. Elle ne passe que le `badge`, l'icône de la barre d'état
(`public/badge-notification.png`) : Android n'en lit que le canal alpha, d'où un
repère blanc sur fond transparent. Avec l'icône carrée de l'application, il
n'aurait affiché qu'un carré plein.

### Android et iPhone
- **Android** : Chrome demande l'autorisation au premier allumage de
  l'interrupteur.
- **iPhone** (iOS 16.4 ou plus récent) : Safari n'offre les notifications qu'à
  l'application **ajoutée à l'écran d'accueil** et ouverte depuis son icône.
  Dans un onglet, l'interrupteur est grisé et explique la marche à suivre.
- Autorisation refusée : l'interrupteur est grisé, et le message renvoie aux
  réglages du téléphone.

Le bouton « Envoyer une notification de test » vérifie toute la chaîne, du
serveur jusqu'à l'écran du téléphone.

### Les clés, sans secret à saisir
Chaque envoi est signé par une paire de clés **VAPID**. L'Edge Function
`rappels` la crée au premier besoin, en WebCrypto, et la range dans le coffre
de Supabase (vault) : la clé privée ne quitte jamais le serveur, et aucun
secret n'est à poser à la main. La clé publique, elle, est servie au navigateur,
qui en a besoin pour s'abonner — c'est prévu par le protocole.

Le chiffrement des messages (RFC 8291) et la signature (RFC 8292) sont écrits en
WebCrypto dans `supabase/functions/_shared/webpush.ts`, plutôt qu'avec la
bibliothèque `web-push`, qui dépend de modules Node que le runtime Deno des
Edge Functions n'émule qu'en partie.

### Données — migration `0013_rappels.sql`
| Table | Contenu | Accès |
|---|---|---|
| `push_subscriptions` | les appareils de chaque utilisateur | ses propres lignes |
| `trip_reminders` | réglage par utilisateur et par séjour | sa propre ligne, s'il voit le séjour |
| `trip_schedule` | heure publiée de chaque étape à venir | lecture : membres ; écriture : éditeurs |
| `reminders_sent` | rappels déjà envoyés (purgés après deux jours) | service seul |

`send-reminders` est déployée **sans vérification de jeton** : pg_cron
l'appelle sans session. Elle ne sait faire qu'envoyer les rappels déjà dus, une
fois chacun ; un appel venu d'ailleurs ne fait donc rien d'autre que ce
qu'aurait fait la minute suivante, et sa réponse ne dit rien de qui a reçu quoi.
`rappels` (clé publique, notification de test) exige une session, comme les
autres fonctions.

### Déploiement
Dans cet ordre : migration `0013` (tables, fonctions, extensions pg_cron et
pg_net, tâche planifiée), puis les fonctions `send-reminders` et `rappels`,
puis le front.

## Activités « Hébergement »
Un hébergement est enregistré **une seule fois**, à sa date d'arrivée, avec son nombre
de nuits (colonne `activities.nights`, migration `0005`). Sa présence dans les journées
en est déduite, aucune ligne n'est dupliquée : il referme chaque journée dont il couvre
la nuit et rouvre la journée suivante — on part toujours du lieu où l'on a dormi. Ces
deux entrées sont figées en tête et en queue de journée : rien ne se glisse avant ou
après, et elles ne se déplacent pas.

Sa carte n'affiche **pas de photo** — la requête n'est même pas lancée. À la place
de la vignette, son icône en grand sur le tiers droit de la carte : un lit pour une
nuitée, une maison pour le point de départ. Le nombre de nuits, lui, s'écrit sans
icône.

Toucher sa photo (ou l'icône d'un hébergement, dans le tiers droit de sa carte) ouvre
désormais l'édition complète de l'étape, comme le crayon — deux chemins vers le même
formulaire. Le nom ne s'édite plus en tapant dessus dans la timeline : cette édition
sur place a disparu, au profit de ces deux boutons.

L'heure de départ le matin et l'heure d'arrivée le soir sont chacune propres à
**chaque matin/soir** du séjour (colonnes `activities.night_times` / `night_arrivals`,
migrations `0007`/`0008` : `{ "AAAA-MM-JJ": "HH:MM" }`), pas partagées par tous.
Ouvrir l'édition depuis un matin ne change que le départ de ce matin-là ; depuis
un soir, elle vise le départ du lendemain matin. Symétriquement, l'arrivée
éditée depuis un soir ne change que ce soir-là, et depuis un matin vise
l'arrivée de la veille au soir. Un créneau jamais réglé individuellement
retombe sur le réglage par défaut du séjour (`start_time` / `arrive_time`).

Les deux heures ne fonctionnent pas de la même façon, et c'est voulu :

- **Le départ du matin** est une heure fixe, 9 h 00 par défaut. On décide de
  l'heure à laquelle on quitte les lieux ; rien ne permet de la déduire.
- **L'arrivée du soir** est **« Auto » par défaut** : elle découle du trajet
  depuis l'étape précédente, exactement comme l'heure d'une activité ordinaire.
  C'est le comportement juste dans la plupart des cas — on arrive quand on
  arrive. Un sélecteur *Auto / Heure fixe* permet de la figer soir par soir,
  pour une arrivée contrainte (enregistrement qui ferme à 20 h, train). Basculer
  en heure fixe pré-remplit le champ avec **l'heure réellement calculée** pour ce
  soir-là, pas avec une valeur arbitraire ; `STAY_ARRIVE_TIME` (18 h 00) ne sert
  que de repli quand aucun calcul n'est disponible.

Le sélecteur revient à Auto à tout moment : `AUTO` est alors stocké tel quel dans
`night_arrivals` pour ce soir précis, ce qui rend le calcul sans toucher aux
autres soirs. Un hébergement enregistré avant cette carte n'a pas de réglage
d'arrivée et calcule donc déjà — le défaut n'a fait que rejoindre ce
comportement.

Son champ **Lieu** ne porte que le **lien de réservation** (Airbnb, Booking, Google
Maps) : l'adresse a son propre champ, et les coordonnées en découlent. Y afficher des
coordonnées ne servait à rien et empêchait de rouvrir le lien. Le champ est suivi d'un
bouton **Ouvrir**, qui lance le lien — présent seulement quand le champ en contient un.

Les champs **Lieu** et **Adresse** portent chacun un bouton coller et un bouton
copier, celui-ci tout à droite. Une adresse se recopie d'un e-mail de réservation vers l'application, et de
l'application vers un autre outil. Renseignée, c'est elle qu'ouvrent l'épingle et
l'itinéraire de la carte — un lien de réservation ne montre qu'un quartier, l'adresse
de l'hôte mène à la porte.

### Le trajet du matin, propre à chaque matin
Un hébergement de plusieurs nuits n'est enregistré **qu'une fois**, et le trajet
vers l'étape suivante est décrit par l'étape de départ : son mode, sa durée
manuelle et son commentaire vivaient donc sur la réservation, donc sur **tous ses
matins à la fois**. Or la destination change chaque jour.

Le défaut était net : régler « 7 min » sur le trajet d'un matin l'imposait aux
suivants — 7 min pour 5,8 km, puis pour 23 km, puis pour 66 km. Le mode subissait
le même sort : choisir « à pied » un matin faisait partir à pied pour 66 km le
surlendemain.

Ces réglages se rangent désormais dans `night_travel`, par date ISO du matin
concerné, comme `night_times` (départ du matin) et `night_arrivals` (arrivée du
soir) le font déjà pour les heures :

```json
{ "2026-08-20": { "travelMode": "car", "travelMinutes": 7, "travelNotes": "" } }
```

Un matin absent de cette carte **retombe sur les champs de l'hébergement
lui-même**. C'est ce qui préserve les réglages faits avant la migration 0011 :
ils restent le défaut de tous les matins jusqu'à ce qu'on en règle un, plutôt
que d'être silencieusement perdus.

Le trajet automatique, lui, était déjà correct : il se calcule des coordonnées de
l'hébergement à celles de la première étape du jour, qui diffèrent bien d'un jour
à l'autre. Seules les valeurs saisies à la main étaient partagées.

**Et ces réglages ne doivent pas disparaître en réglant autre chose.** Modifier
l'heure de départ d'un matin les effaçait — mode, durée et commentaire, pour tous
les matins de l'hébergement. Le formulaire d'étape RECONSTRUIT l'étape de zéro à
l'enregistrement, champ par champ, si bien que tout champ oublié dans cette
reconstruction est effacé en base. `nightTravel` l'était : il n'y figurait pas.

Le piège n'est pas nouveau — `travelNotes` le portait déjà, avec sa propre ligne
de reprise et son commentaire — mais il est structurel : la liste des champs
reconstruits doit rester alignée sur celle des champs persistés (`actRow`), et
rien dans le code ne le garantit. Les deux listes ont donc été comparées
explicitement ; `nightTravel` était le seul manquant.

Ces réglages se font dans le popup du trajet (`reglageTrajetMatin`), jamais dans
le formulaire d'étape : celui-ci n'a aucune raison d'y toucher, il les reprend
tels quels.

**Et la vue ne change plus de jour toute seule.** Enregistrer renvoyait à la date
STOCKÉE de l'étape dès qu'elle différait du jour affiché. Pour une activité cela
ne se voyait pas — on l'édite depuis son propre jour — mais la date stockée d'un
hébergement est celle de son **arrivée**, alors qu'on l'édite depuis n'importe
lequel de ses jours. Corriger l'heure de départ du matin du 16 d'une réservation
arrivée le 15 ramenait donc au 15, sans l'avoir demandé.

La comparaison porte désormais sur la date que l'étape avait **à l'ouverture du
formulaire**, et non sur le jour affiché : on ne suit l'étape que si sa date a
vraiment changé. Déplacer une étape d'un jour à l'autre continue de suivre —
c'est le seul cas où rester sur place ferait perdre de vue ce qu'on vient de
faire — et déplacer l'arrivée d'un hébergement aussi.

### Checklist avant le départ
Un encart au-dessus de la timeline du **premier jour** d'un séjour ouvre une page
dédiée, plein écran, listant des éléments à cocher — papiers, valises, tout ce
qu'on prépare avant de partir. On y ajoute un élément par le champ du bas (comme
Google Keep), on le coche ou le décoche, on le supprime. Un élément coché reste
dans la liste, simplement grisé : cocher n'efface rien, ce n'est pas un tri.

Rangée dans une seule colonne JSON du séjour (`trips.checklist`, migration `0006`,
défaut `[]`), lue et réécrite en bloc à chaque modification — pas de table à part,
la checklist n'a ni recherche ni tri à faire dessus côté base. L'encart affiche le
compte fait/total dès qu'elle contient un élément.

Coller un texte à plusieurs lignes dans le champ d'ajout crée un élément par ligne,
plutôt qu'un seul élément portant tout le texte bout à bout : pratique pour reprendre
une checklist toute faite. Les lignes vides sont ignorées. Un collage d'une seule
ligne suit le comportement normal du champ (position du curseur, sélection).

La barre du haut porte aussi un bouton coller, qui lit le presse-papier directement
(`navigator.clipboard.readText`) sans dépendre de l'événement `paste` du champ — celui
du clavier ne se déclenche pas de façon fiable sur mobile. Même découpage par ligne
que le collage clavier.

Le texte d'un élément s'édite sur place, au clic — même geste que le titre d'une
activité : le texte devient un champ, Entrée ou la perte du focus valide, Échap
annule. Aucune autre page ni popup. Un texte vidé ou inchangé rétablit l'original
plutôt que de supprimer l'élément.

#### Checklist par défaut
Un bouton **Checklist par défaut**, dans le menu Compte, ouvre le même écran
plein écran que la checklist d'un séjour — ajout, coche, suppression, édition
sur place, collage multi-lignes, tout identique (`ChecklistSheet` est
paramétrée par un titre et un sous-titre, réutilisée telle quelle).

Rangée dans les métadonnées du compte (`default_checklist`), comme le lieu de
départ ou l'application d'itinéraire : propre à l'utilisateur, pas au séjour.
Chaque nouveau séjour créé reprend ses éléments (nouveaux identifiants, tous
décochés), qui deviennent alors propres à ce séjour — cocher ou modifier l'un
n'affecte plus jamais l'autre.

### Un seul champ Lieu, hébergement compris
Un hébergement avait **deux** champs : « Lieu », réservé au lien de réservation, et
« Adresse », qui portait l'adresse postale et, seule, situait la porte. Deux champs
pour une même question, dont l'un rejetait en silence ce que l'autre acceptait —
c'est ainsi que des coordonnées tapées au mauvais endroit disparaissaient.

Il n'en reste qu'un, **« Lieu »**, au comportement identique à celui d'une
activité : il accepte **un lien** (Google Maps, Airbnb, Booking), **une adresse
postale** ou **des coordonnées GPS**. Le collage d'un lien continue de remplir le
nom et les dates de réservation ; une adresse est géocodée ; des coordonnées sont
prises telles quelles.

Le recalage qui vivait à part — « l'adresse prime sur le lien pour situer la
porte » — n'a plus d'objet : il n'y a plus qu'une saisie, et c'est elle qui situe
le lieu. Les hébergements déjà enregistrés avec les deux valeurs **ne perdent
rien** : le champ montre le lien, et réenregistrer sans y toucher conserve
l'adresse (le lieu déjà résolu est réutilisé tel quel).

### Le champ Lieu rend ce qui y a été saisi
Des coordonnées GPS tapées dans le champ **Lieu** étaient bien prises en compte —
`lat`/`lng` enregistrés, trajets estimés, étape placée sur la carte — mais le champ
revenait **vide** à la réouverture pour un hébergement, et **reformaté** pour une
activité : `41.5548,-8.3776` se relisait `41.5548, -8.3776`, espace ajouté et zéro
final rogné.

La saisie est donc conservée telle quelle dans `place.raw`, et c'est elle qu'on
réaffiche. Aucune migration : `place` est déjà une colonne `jsonb`, la clé s'y ajoute.

Ce qui reste **caché**, et c'est voulu : les coordonnées **déduites**. Pour un
hébergement, elles découlent du champ Adresse ; les montrer dans le champ Lieu
n'apprenait rien et empêchait de rouvrir le lien de réservation. La règle est donc
« le champ Lieu montre ce qu'on y a tapé — un lien, ou des coordonnées », et rien
d'autre.

Vider le champ efface aussi la saisie conservée : pas de valeur fantôme. Un lien,
lui, n'est pas dupliqué dans `raw`, il vit déjà dans `place.url`.

### Formulaire d'une étape : le lieu d'abord, la durée obligatoire
Le champ **Lieu vient en premier**, avant le nom. C'est lui qui fait le travail :
un lien Google Maps collé là remplit le nom tout seul, situe l'étape sur la carte
et permet d'estimer les trajets. Le demander après le nom faisait taper à la main
ce que le lien allait donner.

Il accepte **trois formes** : un **lien** (Google Maps, et Airbnb ou Booking pour
un hébergement), une **adresse postale**, ou des **coordonnées GPS** « latitude,
longitude ». C'est le texte d'invite qui le dit — « **Lien maps, adresse, gps** » —
et rien d'autre : la phrase d'explication qui suivait le champ a été retirée. Elle
faisait quatre lignes sous le premier champ du formulaire, pour redire ce que trois
mots suffisent à annoncer. Le texte tient dans le champ (170 px pour 258
disponibles) malgré les deux boutons de presse-papier, qui avaient fait couper un
libellé plus long.

Ce champ était présenté dans un cadre blanc arrondi qui en faisait un bloc à part.
Il a maintenant la même forme que les autres — étiquette en petites capitales,
champ au style commun.

**Aucune durée n'est proposée d'office**, et l'enregistrement est refusé tant
qu'aucune n'est choisie : le bouton reste éteint et l'écran écrit « Choisissez une
durée. » Une heure par défaut se retrouvait sur des étapes qui duraient dix minutes
comme sur d'autres qui prenaient la journée, sans que personne s'en aperçoive. La
valeur non choisie est `null`, distincte de **0** qui reste une durée légitime — un
passage, un rendez-vous à heure dite.

Un hébergement n'est pas concerné : il n'a pas de durée, mais un nombre de nuits.

### Liste des jours, sans le rang « J1 »
La liste déroulante « Jour » d'une activité, comme « Arrivée » d'un hébergement,
n'affichait plus que la date une fois le rang retiré : « J2 · dim. 16 août » est
devenu « dim. 16 août ». Le rang dans le séjour ne disait rien que la date ne
dise déjà, et créait deux façons de repérer le même jour dans le formulaire.

### Durées proposées
Onze pastilles — `0, 15, 30, 45, 1h, 1h30, 2h, 2h30, 3h, 3h30, 4h` — plus le
bouton `…` de saisie libre, soit douze, disposées en **grille de six colonnes
sur deux rangées**. Une grille plutôt qu'un simple retour à la ligne : celui-ci
aurait laissé neuf pastilles sur la première rangée et trois sur la seconde.

Le défilement horizontal qui précédait cachait les durées longues, qu'il fallait
deviner. Le `0` sert aux étapes qui ne durent pas — un passage, un rendez-vous à
heure dite — et le quart d'heure manquait pour tout ce qui est bref.

**Les mêmes pastilles dans les deux écrans.** Le réglage rapide, ouvert depuis la
timeline en touchant la durée d'une étape, n'en proposait que sept
(`30 → 3h`), en bande défilante. Il reprend désormais la même grille et la même
liste. Une seule constante, `DUREES`, alimente les deux : deux jeux séparés
avaient précisément fini par diverger.

Le réglage rapide n'affiche pas le douzième bouton `…` : ses champs *Heures* et
*Minutes* sont déjà à l'écran, la saisie libre n'a pas besoin d'un détour.

### Bouton « + » d'ajout
Un seul bouton flottant en bas à droite, **blanc cerclé au « + » teal** comme
les pastilles de la timeline — c'est son ombre portée, plus marquée qu'ailleurs,
qui le décolle du fond, pas un aplat de couleur. Le toucher déploie les trois ajouts,
empilés au-dessus de lui : **Activité en bas**, au plus près du pouce puisque
c'est de loin le plus fréquent, **Hébergement** au-dessus, **Suggestions** en
haut. Côte à côte en permanence, ces boutons occupaient tout le bas de l'écran
et recouvraient la fin de la journée.

La croix n'est que le « + » pivoté de 45° : même dessin, l'état se lit d'un coup
d'œil sans changer d'icône. Trois façons de refermer — le « + » lui-même, un
toucher à côté (voile), ou le bouton retour du téléphone.

Ce menu est une couche d'historique comme les autres, avec une nuance : choisir
un ajout ne lance l'action qu'**après** la fermeture. Le menu retire son entrée
en se refermant et l'éditeur pose la sienne ; enchaînés dans le même rendu, le
retrait aurait emporté l'entrée de l'éditeur au lieu de celle du menu. La
fermeture passe donc par l'historique, et l'action attend le rappel.

**Octobre 2026 : le bouton flottant est retiré.** Les « + » posés dans la
timeline — sur chaque trajet, entre réveil et coucher d'un hébergement, en fin
de journée — portent tous les mêmes choix, et ajoutent là où l'on regarde. Le
bouton flottant ne faisait plus que doubler celui de fin de journée, en
recouvrant le bas de l'écran. Seule une journée **vide** n'avait aucun autre
« + » : elle en reçoit un sous son message, sans ancre (l'ajout part de la
journée elle-même, comme le faisait le bouton flottant) et sans trait de rail,
puisque rien ne le précède. La marge basse de la timeline, qui laissait la
place au bouton, est réduite d'autant. Ce qui suit décrit l'historique.

### Un « + » sur chaque trajet
Le bouton flottant ne sait ajouter qu'**en fin de journée**. Or c'est en lisant
un trajet qu'on se dit « il manque quelque chose entre ces deux étapes » : chaque
ligne de trajet porte donc son propre « + », dans le flux de la timeline.

Il se pose **sur le trait vertical, dans la colonne de gauche** — exactement là
où la pastille de durée se pose sur le trait d'une activité. C'est la colonne des
commandes de la timeline, et il en prend le dessin entier : **30 px**, fond
blanc, liseré `C.line`, « + » teal qui pivote en croix. Un disque teal plein
tranchait sur le trait qu'il recouvre ; une pastille blanche s'y pose comme les
autres.

Il est ancré **en haut** de sa colonne, et non centré : le menu ouvert fait
grandir la ligne, et un bouton centré descendrait au milieu des choix qu'il vient
d'ouvrir au lieu de rester en face du trajet.

Le menu s'ouvre **au niveau du trajet touché**, dans le flux plutôt qu'en
surimpression : une position absolue se ferait rogner par le défilement de la
liste. Ses deux boutons se rangent dans la colonne de contenu, alignés sur la
pastille de trajet. Deux choix seulement, **Activité** et **Suggestions** — un
hébergement ne s'insère pas au milieu d'une journée, sa place y est déduite de
ses nuits. Le menu réutilise la mécanique de couche d'historique du bouton
flottant, ce qui lui donne les mêmes trois façons de refermer.

Un seul menu à la fois, l'état ne retenant qu'une ancre. Menu ouvert, le voile
couvre l'écran : viser le « + » d'un autre trajet referme d'abord le menu courant,
comme pour le bouton flottant.

**Où atterrit l'étape ajoutée.** Juste après l'étape qui précède le trajet, donc
exactement là où le trajet était affiché. L'insertion se fait dans la **séquence
affichée**, comme le déplacement manuel : c'est l'ordre du tableau qui porte la
cascade des heures « auto », et `enforceManualOrder` recalcule ensuite heures et
trajets de proche en proche. Les entrées d'hébergement de cette séquence sont
dérivées et ne s'enregistrent pas : elles sont retirées après le recalcul.

Deux détails qui se voient à l'usage :

- Depuis l'écran Suggestions ouvert par un trajet, l'ancre **avance** à chaque
  ajout. Sans cela la deuxième proposition retenue se glisserait avant la
  première, et la liste sortirait dans l'ordre inverse de celui où on l'a composée.
- Si la date est changée dans le formulaire, l'ancre est **abandonnée** :
  l'activité part sur un autre jour, où ce trajet-là n'existe pas.

### Bouton « retour » du téléphone
Il referme l'écran le plus haut : un écran interne d'abord (checklist, carte,
éditeur, modale de partage), puis le séjour — qui ramène à la **liste** —, et
seulement ensuite il quitte l'application. Depuis la liste, il en sort : c'est
le comportement attendu d'un écran d'accueil.

L'application tient sur une seule page : sans rien à dépiler, le retour
remontait à ce qui précédait le site, autrement dit il la quittait depuis
n'importe quel écran. Chaque couche empile donc son entrée d'historique
(`pushState` sans troisième argument : l'URL ne change pas, rien à servir de
plus côté GitHub Pages).

Trois pièges, et ce qui les évite :

- **`popstate` prévient tous les écouteurs à la fois.** Un écouteur par écran
  aurait refermé toute la pile d'un seul appui. Il n'y en a donc qu'**un**, qui
  ne dépile que le sommet.
- **Un écran refermé par l'interface** (croix, flèche, suppression du séjour)
  laisserait son entrée empilée, et le retour suivant la dépilerait dans le
  vide — en refermant l'application. Le nettoyage de l'effet retire donc
  lui-même cette entrée, sans que les chemins de fermeture aient à y penser.
- **Ce retrait provoque lui-même un `popstate`**, qui serait pris pour un appui
  de l'utilisateur et refermerait la couche du dessous. Fermer la checklist à la
  main renvoyait ainsi à la liste au lieu de la timeline. Un marqueur signale
  le saut programmé, et l'écouteur l'ignore. Les fermetures simultanées sont
  regroupées en un seul `go(-n)` — un `back()` par couche risquait d'être fusionné.

### Le partage a quitté la timeline pour la carte du séjour
Gérer qui accède à un séjour est une décision qui porte sur le **séjour**, non
sur la journée qu'on avait sous les yeux au moment d'y penser. L'icône est donc
partie de la barre du haut de la timeline pour rejoindre la carte, à l'accueil,
là où le séjour se choisit.

Le déplacement n'a rien coûté en câblage : `ShareModal` était déjà rendu **au
niveau de la racine**, piloté par un `shareTripId` que `trips.find` résout sur la
liste complète — et non sur le séjour ouvert. Il suffisait donc de passer
`onShare` à `Home`. Le calque étant en `fixed inset-0 z-50` et rendu hors de la
branche `Home`/`TripView`, il se superpose à l'accueil sans qu'aucun séjour soit
ouvert. Le bouton « retour » du téléphone était déjà géré par le `useRetour` en
place.

`traitContinu` distingue les deux emplois : entre deux cartes le rail traverse
de haut en bas (mesuré 36/36 px), alors qu'en fin de journée il s'arrête à la
pastille (21 px) — rien ne suit, et un trait qui continuerait dans le vide
annoncerait une étape absente.

L'ancre d'insertion est l'identifiant de l'entrée qui PRÉCÈDE, ici celle du matin
(`s1#am`). C'est un identifiant **dérivé**, absent de la base — mais
`activitesAvecInsertion` cherche l'ancre dans la séquence AFFICHÉE, qui contient
ces entrées : l'activité se glisse donc bien entre les deux nuits.

**Crayon en haut, partage en bas, même axe.** La colonne de droite passe en
`items-stretch` pour courir sur toute la hauteur de la carte, et le partage porte
un `mt-auto` : sans lui, la carte d'un séjour partagé en lecture seule — où le
crayon n'a pas lieu d'être — l'aurait laissé remonter tout en haut.

Le partage reste offert **à tous**, propriétaire ou non, comme il l'était sur la
timeline : l'un y gère les accès, l'autre y trouve de quoi quitter le séjour.

### Écrire seulement ce qui a changé
Supabase a signalé que le projet épuisait son budget d'entrées-sorties disque.
La mesure a d'abord montré où le problème n'était **pas** : sur neuf heures,
Postgres avait lu 841 blocs, écrit 134, et produit 329 ko de journal — la base
entière tient dans quelques centaines de kilo-octets et ne quitte jamais le
cache. Aucun slot de réplication. Et 98 % du volume de journaux venait des
sondes de surveillance de Supabase elle-même (`user=pgbouncer` depuis `[::1]`,
connexion et fermeture en `age=0s`, toutes les quarante secondes), pas de
l'application.

Le trafic applicatif n'explique donc pas le message : deux mois d'usage
totalisent environ 6 200 requêtes et 28 Mo de journal. Restait à supprimer ce
qui, dans ce peu, était du pur gaspillage — et il y en avait.

**Une sauvegarde réécrivait tout.** `saveTrips()` renvoyait toutes les activités
de tous les séjours modifiables, à chaque modification : corriger une heure
réécrivait les cent soixante-dix lignes du voyage. `pg_stat_statements` chiffrait
le coût : 428 206 blocs touchés pour 495 sauvegardes, soit **865 blocs par
sauvegarde** sur une table qui en occupe quatorze.

Une empreinte de ce qui a déjà été écrit, tenue en mémoire, réduit cela à la
ligne modifiée. La règle est **dissymétrique**, à dessein : l'empreinte ne sert
qu'à sauter une écriture dont on est certain qu'elle a déjà eu lieu, à
l'identique, dans cette session. Tout le reste écrit — première sauvegarde,
erreur précédente, autre compte, sérialisation différente. Une écriture qui
échoue **efface toute l'empreinte** : la base est alors dans un état qu'on ne
connaît plus, et la sauvegarde suivante doit tout renvoyer. Une suppression
retire l'entrée correspondante, sans quoi une étape recréée sous le même
identifiant et au même contenu passerait pour déjà écrite et ne repartirait
jamais. `updated_at` est exclu de la comparaison : il vaut l'instant présent,
donc il ferait différer chaque séjour à chaque appel — et rien ne le relit.

**Le jour consulté n'écrit plus à chaque changement.** Il voyage dans les
métadonnées du compte, donc chaque changement était un `update auth.users` —
la requête la plus lourde du projet, 2,2 Mo de journal pour 1 217 appels — suivi
de la ré-émission du jeton et des cinq lectures que le service d'authentification
enchaîne derrière. Feuilleter une semaine coûtait une quarantaine
d'allers-retours. Seule la dernière valeur d'une rafale compte : l'écriture
attend cinq secondes de calme. Elle est vidée à la mise en arrière-plan
(`visibilitychange`, et non `beforeunload` — sur téléphone, une application tuée
par le système ne voit jamais ce dernier), sinon quitter dans les cinq secondes
perdrait le dernier jour regardé.

**Et l'identité n'est plus vérifiée ligne à ligne.** `auth.uid()` et `auth.jwt()`
lisent puis analysent le JSON du jeton ; écrits tels quels dans une policy, ils
étaient réévalués à chaque ligne examinée. Enveloppés dans un sous-select
(migration `0012`), Postgres les reconnaît comme un InitPlan et les évalue une
fois par requête. La sémantique ne bouge pas — au sein d'une requête, l'appelant
ne change pas d'identité — et le linter `auth_rls_initplan` de Supabase ne
signale plus rien.

Une première version de cette migration ajoutait aussi un index sur
`lower(email)`, en croyant `trip_members_email_idx` posé sur `email` brut. Il
l'était déjà sur `lower(email)` : l'index était un doublon exact, signalé comme
tel, et il a été retiré. S'il passe pour « inutilisé », c'est que la table tient
sur une page et que Postgres la parcourt plus vite qu'il ne lirait l'index.

### « session illisible (Failed to fetch) » : un message qui accusait la session
Le bandeau rouge « Modifications non enregistrées » s'affichait avec ce motif, en
déplacement. Les journaux Supabase ont montré que le serveur n'y était pour rien :
**toutes** les requêtes `/auth/v1/user` du jour répondaient 200. « Failed to
fetch » est une erreur du NAVIGATEUR — la requête n'est jamais partie ou jamais
revenue — donc absente des journaux, ce qui est en soi la signature du problème.

**Une dépendance réseau qui n'avait pas lieu d'être.** `saveTrips()` appelait
`getUser()`, qui interroge le serveur, avant toute écriture. Enregistrer une
modification demandait donc un aller-retour vers `/auth/v1/user` EN PLUS de
l'écriture. Sur un téléphone en déplacement, une coupure sur ce premier appel
suffisait à tout annuler — et le message accusait la session, alors qu'elle était
intacte dans le stockage local et que rien n'avait même été tenté.

`utilisateurCourant()` la lit désormais par `getSession()`, sans réseau. Aucune
garantie perdue : ce qu'on en tire est un identifiant et une adresse, jamais un
droit — c'est la RLS de la base qui décide de ce qu'une session peut écrire, et
elle vérifie le jeton de son côté. Les sept appels du fichier y passent.

**Et une coupure se réessaie.** L'écriture, elle, a bien besoin du réseau. Elle
est donc retentée d'elle-même, deux fois, à une puis trois secondes : sur un
téléphone qui change d'antenne, une requête perdue est ordinaire et n'a pas à se
solder par un bandeau rouge. Un refus de la base — RLS, contrainte, colonne
inconnue — n'est PAS réessayé : il se reproduirait à l'identique, et le bandeau
est alors la bonne réponse. `estPanneReseau()` sépare les deux sur le libellé du
navigateur (`Failed to fetch`, `NetworkError`, `Load failed`, délai dépassé).

### Un lien vers une ADRESSE ne porte ses coordonnées nulle part
Un lien de partage vers une épingle posée — une adresse, non un commerce
référencé — résistait à toute la chaîne. Mesuré sur un cas réel
(`maps.app.goo.gl/LYjErorBtvXaiuDk6`) :

| Route | Résultat |
|---|---|
| `@lat,lng` ou `!3d!4d` dans l'URL dépliée | **rien** |
| Toute paire plausible dans la page (224 Ko parcourus, deux UA) | **rien** |
| `?cid=…` puis lecture de la page | **rien** |
| Géocodage du nom « Av. Pinto Branco 5, Portugal » | échoue — une adresse sans ville |

La page **`?cid=<décimal>&output=embed`**, en revanche, tient en **2,4 Ko** et
porte la position juste après l'identifiant du lieu. C'est la route ajoutée : le
`data=…!1s0x…:0x…` de l'URL donne l'identifiant, sa seconde moitié convertie en
décimal donne le CID, et l'embed rend `[lat,lng]`.

Elle passe **avant** le géocodage du nom : elle désigne le lieu exact plutôt
qu'une étiquette, et c'est justement sur ce genre de nom que le géocodage cale.

L'extraction s'**ancre sur l'identifiant** plutôt que de prendre la première
paire de nombres : la page porte aussi un triplet de réglage de caméra, et une
page listant plusieurs lieux donnerait sinon la position du mauvais.

Vérifié sur le lien réel : **41.0817, -8.0709**, confirmé indépendamment par
OpenStreetMap à **20 m près**, soit 20,8 km de l'étape précédente — le trajet
redevient estimable. Un lien qui porte déjà ses coordonnées ne passe pas par
cette route.

### Un lien Maps sur un hébergement, et aucun trajet calculé
Le trajet vers un hébergement restait « non estimé » alors qu'un lien Google Maps
y avait été collé. Deux défauts se combinaient, dont un qui se refermait sur
lui-même.

**Le piège qui se verrouille.** La réutilisation du lieu déjà résolu acceptait un
demi-résultat : `prevPlace.lat != null || prevPlace.mapsName`. Or une résolution
peut rendre un NOM sans position — un lien court que Google refuse de déplier
pour un serveur, un géocodage qui échoue. Ce demi-résultat était alors figé, et
tout enregistrement suivant le recopiait **sans jamais retenter**. L'étape restait
sans coordonnées à vie, donc sans trajet estimable, et la rouvrir pour la
réenregistrer n'y changeait rien. La condition exige maintenant les coordonnées :
un lieu qui n'en a pas mérite une nouvelle tentative.

**Le repli qui manquait.** Quand le lien ne livre qu'un nom, ce nom est désormais
**géocodé** — ce que la saisie en texte libre faisait déjà, et pas la branche des
liens. C'est une seconde chance par une autre route que le dépliage du lien.

**Un nom encore encodé se paie deux fois.** Le nom tiré du chemin d'un lien
arrivait parfois tel quel : « Av.+Pinto+Branco+5 ». La carte affichait ces plus au
lieu d'espaces, et surtout le géocodage de cette chaîne échouait. `nomLisible`
remet les espaces et décode les accents (`Caf%C3%A9` → « Café ») avant l'affichage
comme avant le géocodage.

Mesuré, la chaîne causale de bout en bout : sans coordonnées `legBetween` rend
`min: null` et l'écran dit « Trajet non estimé » ; avec elles, **30 min · 2,3 km**.

### Août 2026 : le modèle Gemini coupé, et un message trompeur
L'écran affichait « Gemini a refusé la demande » suivi d'un 404 sur
`gemini-2.5-flash`. Les **journaux de la fonction** ont montré que ce n'était pas
une panne mais **deux**, et que le message remonté désignait la moins pertinente :

| Modèle | Rôle | Réponse de Google |
|---|---|---|
| `gemini-3.5-flash` | principal | **503** « experiencing high demand » — il existe, il était saturé |
| `gemini-2.5-flash` | repli | **404** « no longer available to new users… use `models/gemini-3.6-flash` » |

La boucle ne rapporte que le **dernier** échec. Le 404 du repli écrasait donc le
503 du principal, et le lecteur voyait « modèle supprimé » là où « réessayez »
était la bonne conduite.

La liste devient `["gemini-3.6-flash", "gemini-3.5-flash"]`. Le 3.6 prend la tête
parce que Google le nomme lui-même dans son 404 — c'est l'API qui le dit, pour la
clé de ce projet, et non une supposition. Le 3.5 reste en repli : son 503 prouve
qu'il répond encore. Le 2.5 est **retiré** et non relégué : mort pour ce projet,
il ne coûtait pas qu'un aller-retour inutile, il faussait aussi le diagnostic.

Le module `_shared/gemini.ts` est recopié dans chaque bundle : les **trois**
fonctions qui l'importent — `place-guide`, `suggestions`, `place-reviews` — ont
dû être redéployées. En oublier une l'aurait laissée sur l'ancienne liste.

Les journaux ont aussi confirmé, au passage, que le secret `GEMINI_MODEL` n'est
pas posé : les modèles essayés étaient exactement ceux de `MODELES_DEFAUT`.

### Un jour passé sélectionné : la police se grise
Le bandeau des jours grisait déjà un jour révolu — fond pâle, texte `inkSoft`,
opacité 0,55 — mais SEULEMENT tant qu'il n'était pas sélectionné. Le choisir lui
rendait un blanc pur sur fond teal plein, identique à un jour futur actif : rien
ne distinguait plus visuellement qu'on regardait le passé.

Le fond plein reste voulu — il signale où l'on se trouve dans la bande, et le
retirer aurait fait perdre ce repère au premier jour révolu qu'on rouvre. Seule
la police change : blanc à 65 % d'opacité plutôt que blanc pur, un gris qui se
lit sur le teal sans se confondre avec un jour à venir. Un jour non passé,
sélectionné, garde son blanc plein.

`passe` ne s'annule plus quand le jour est actif (`!active && d < aujourdhui`
devient `d < aujourdhui`) : c'est justement le croisement des deux qui distingue
maintenant le cas à traiter — actif ET passé — de l'actif tout court.

### Un livre pour le guide, plutôt qu'un « i »
Le « i » annonçait « information », mot qui vaut pour n'importe quel écran. Un
guide touristique se reconnaît à son livre : `BookOpen`, choisi parmi les
candidats pour sa lisibilité à 16 px — `BookOpenText` y aurait réduit ses lignes
de texte à une bouillie.

### L'heure d'arrivée d'un hébergement, sur une seule ligne
Le bloc coûtait **134 px** pour une information qui se dit en « Heure fixe ·
17:28 » : le libellé, deux boutons étirés sur toute la largeur, puis les cases
« Heure » et « Minute » avec leurs légendes, empilées dessous. Sur un formulaire
d'hébergement déjà long, c'était le poste le plus cher de l'écran.

Il en fait **56** — mesuré avant et après, en remettant la version précédente le
temps de la relever. Trois changements : les boutons perdent leur `flex-1` et ne
prennent plus que la largeur de leur texte ; les cases se resserrent à 48 px et
passent **à droite des boutons**, sur la même ligne ; et les légendes cèdent la
place à un **deux-points**, qui dit la même chose sans coûter une ligne.

`TimeFields` gagne donc une forme `compact`, la logique d'émission et de bornage
restant partagée : elles sont trop faciles à faire diverger pour être écrites
deux fois. Le champ y est rendu par une **fonction**, et non par un composant
local — celui-ci serait remonté à chaque rendu et perdrait le focus sous les
doigts de l'utilisateur.

Un détail qui ne se voit que sur écran large : à 48 px, les flèches d'un
`input[type=number]` prendraient le tiers du champ. La classe `sansfleches` les
retire — et il fallait une règle CSS, ces pseudo-éléments ne s'atteignant pas en
style inline. Sur mobile, où le clavier numérique fait le travail, elles
n'apparaissaient de toute façon pas.

L'heure de **départ le matin** garde sa forme large : sans boutons Auto/fixe à
loger, sa ligne n'était pas encombrée.

### L'épingle : même dessin, même geste, partout
Ouvrir un lieu dans Google Maps se fait à deux endroits — la rangée d'une étape
sur la timeline, et le champ **Lieu** de son formulaire. Le second portait une
flèche « lien externe », qui nommait le moyen (on sort de l'application) plutôt
que la destination. C'est **la même épingle** aux deux endroits désormais.

**Trois façons d'être situé, une seule épingle.** Le champ Lieu accepte un lien
Maps, une adresse ou des coordonnées — mais l'icône ne s'affichait que sur un
lien. `lieuSaisiUrl` traite les trois : le lien s'ouvre tel quel, l'adresse et
les coordonnées passent par une recherche Maps.

**Le trou côté timeline.** `placeDirectUrl` ne rend une URL que d'un lien collé ;
d'un lieu connu par ses **seules coordonnées**, il rend `null`. Or c'est le cas
courant d'un hébergement, dont on saisit volontiers le point GPS : la carte
restait sans épingle alors que Google savait parfaitement l'ouvrir.
`placeOuvrableUrl` ajoute donc le repli — lien, puis adresse, puis coordonnées.
Une étape qu'aucun des trois ne situe n'a toujours pas d'épingle, et c'est juste :
il n'y aurait rien à ouvrir.

L'ordre reste inversé sur un hébergement, où l'**adresse passe devant le lien** :
un lien de réservation ne montre qu'un quartier, l'adresse de l'hôte mène à la
porte.

### L'icône Maps de la fiche ouvre la FICHE, non un point
Elle pointait sur `mapsPlaceUrl`, qui cherche un couple de coordonnées : Maps y
posait une épingle anonyme — sans nom, sans horaires, sans avis — alors que
l'identifiant du lieu était en main et que sa fiche existait.

`mapsFicheUrl` ajoute `query_place_id`, le paramètre documenté par Google pour
désigner un lieu nommément. Le `query` reste obligatoire à côté, Google le
voulant comme repli si l'identifiant ne lui dit plus rien : on y met le **nom**,
qui retrouve le lieu mieux qu'un couple de coordonnées ne le ferait.

Sans identifiant — cela arrive — on retombe sur l'ancienne URL par coordonnées,
plutôt que d'envoyer un `query_place_id` vide.

### Un lieu déjà sur la carte s'ajoute sans être cherché
Toucher un point d'intérêt du fond de carte — un musée, un restaurant que Google
affiche de lui-même — ouvrait la bulle de Google : elle ne sait rien du voyage et
n'offre que d'aller voir ailleurs. Il fallait donc chercher un lieu déjà sous les
yeux pour pouvoir l'ajouter.

L'événement de clic porte le `placeId` du lieu touché. `e.stop()` retient la
bulle de Google, et on affiche **notre** fiche du bas — la même que pour un
résultat de recherche, donc le même bouton au même endroit. Vérifié en comparant
les deux : même enveloppe, mêmes commandes.

**La fiche est demandée au serveur, et le navigateur n'est que le repli.**
Elle venait d'abord de la bibliothèque Places du navigateur, celle déjà chargée
pour les bulles d'étape : rien à déployer, rien à configurer. Mais cette
bibliothèque appelle Google avec la clé Maps **du navigateur**, restreinte aux
référents du site et à l'API Maps JavaScript — et une fiche de lieu relève de
l'API Places, qui n'a aucune raison d'y être autorisée. Le loader tournait donc
puis disparaissait sans rien afficher.

`place-photo` accepte désormais un `placeId` en plus d'un `query` : une requête,
la fiche complète, avec la clé serveur — la même qui sert déjà les photos et la
recherche autour de la carte, donc démontrée bonne en production. Rien à vérifier
dans cette branche, contrairement à la recherche par nom : l'identifiant vient de
Google au clic, il EST le lieu. La bibliothèque du navigateur reste essayée
ensuite, au cas où le serveur soit indisponible.

**Un échec se voit.** Le vrai défaut n'était pas la clé, c'était mes deux
`catch { return null; }` : la fonction échouait **en silence**, et l'écran ne
pouvait rien dire d'autre qu'un loader sans suite. La recherche de fiche rend
maintenant soit un lieu, soit un motif — affiché à la place du loader, et
journalisé côté fonction. Un refus de Google arrive à l'écran sous son nom
(« fiche du lieu indisponible (Places API not enabled) ») au lieu de se
confondre avec un lieu introuvable.

**Deux jeux de champs, essayés dans l'ordre** — dans le repli navigateur. Google
refuse toute la requête si un seul nom de champ lui est inconnu : une version
d'API un peu ancienne priverait la fiche de TOUT. Le repli garde le nom,
l'adresse et la position — de quoi afficher et ajouter le lieu.

**La catégorie vient du type Google.** Un résultat de recherche tient la sienne de
la pastille touchée ; un lieu touché sur la carte n'a aucune pastille derrière
lui. Sans traduction, toute épicerie et tout parking arriveraient en « visite »,
avec l'icône d'un monument. `categorieDepuisTypes` fait la conversion — un
restaurant devient un repas, un parking un transport — et ce qui n'est pas
reconnu retombe sur « visite », le défaut déjà retenu pour une recherche libre.

### Un hébergement s'ajoute depuis n'importe quel « + »
Les menus « + » de la timeline — celui d'un trajet, celui posé entre le réveil et
le coucher d'un même hébergement, celui de fin de journée — offraient trois choix
quand le bouton flottant en offrait quatre : l'hébergement leur manquait. Le motif
inscrit dans le code était qu'« un hébergement ne s'insère pas au milieu d'une
journée, sa place y est déduite de ses nuits ».

C'est exact, mais cela ne justifiait pas de retirer le choix. La place d'un
hébergement se déduit en effet de ses nuits, et **le bouton flottant ne fait pas
autrement** : `newStay()` ne prend aucune position, il ouvre l'éditeur sur la
journée affichée. Proposer l'hébergement depuis un « + » de la timeline n'y
change donc rien — le même appel, la même règle, le même résultat. Ce qui
manquait n'était pas une possibilité, c'était un chemin pour y accéder.

Les quatre menus affichent maintenant les mêmes quatre choix, dans le même
ordre : Suggestions, Hébergement, Activité depuis la carte, Activité. La seule
différence tient à ce que la position VEUT dire pour chacun — une activité et une
suggestion se glissent après l'étape touchée, un hébergement se range selon ses
nuits. Cette différence-là est celle de l'hébergement, pas celle du menu.

### « Activité depuis la carte », dans les menus d'ajout
Les menus « + » — le bouton flottant, celui d'un trajet, celui de fin de
journée — proposent un choix de plus, qui ouvre la carte pour y CHERCHER l'étape
plutôt que de la saisir.

**L'insertion tombe au bon endroit.** Le mécanisme existait déjà : `pileAncres`,
la pile d'ancres de l'écran Suggestions. La carte s'en sert à l'identique, et
pour la même raison — l'ancre doit **avancer** à chaque ajout, sinon le deuxième
lieu retenu se glisserait AVANT le premier et la journée sortirait à l'envers.
Un seul de ces deux écrans étant ouvert à la fois, la pile est partagée sans
conflit.

Ouverte depuis le bouton flottant, la carte n'a pas d'ancre : l'ajout tombe en
fin de journée, comme pour les autres choix de ce menu.

**L'insertion n'est pas muette.** L'en-tête de la carte annonce « s'insérera
après <étape> », et le bouton de la fiche dit « Insérer ici » au lieu d'« Ajouter
au voyage ». Sans cela on ne découvrirait où le lieu a atterri qu'après avoir
refermé la carte.

Deux informations distinctes servent cela : `insertion` (la carte vient-elle d'un
« + » ?) et `apresQuoi` (le NOM de l'étape visée, quand il est connu). Le libellé
du bouton tient au premier, jamais au second — à le faire dépendre du nom, un nom
introuvable faisait basculer le bouton d'« Insérer ici » à « Ajouter au voyage »,
qui changeait de sens sans que rien ait changé.

### Chercher et ajouter un lieu depuis la carte de la journée
La carte montrait la journée, et rien de plus : on la consultait, on la
refermait, puis on rouvrait l'écran Suggestions pour chercher un restaurant. Or
c'est **là**, sur la carte, qu'on voit qu'il manque quelque chose entre deux
étapes — et là qu'on sait où.

Elle porte donc les trois gestes ensemble :

1. **Chercher par sujet** — cinq pastilles (activités, parking, glacier,
   restaurant, toilettes) au-dessus de la carte ;
2. **Toucher un résultat** — sa fiche s'ouvre au bas de l'écran : photo, type
   selon Google, note, adresse ;
3. **Ajouter au voyage** — sans quitter la carte. La fiche dit ensuite « Ajouté »
   et refuse le doublon, plutôt que de laisser poser deux fois le même musée.

**Rien de neuf côté serveur.** `places-around` existait pour l'écran Suggestions
et rend déjà exactement ce qu'il faut. Ses sujets vivent **côté serveur** et le
client n'envoie qu'un mot-clé : c'était déjà le choix, pour qu'un navigateur ne
puisse pas dicter les types Google qu'on paie. Le chemin d'ajout est celui des
propositions (`addSuggestion`), et la catégorie de l'étape créée vient de la
pastille touchée — un restaurant devient un repas, un parking un transport.

**La recherche part du centre de la carte**, non des étapes du jour : déplacer la
carte puis relancer suffit donc à chercher ailleurs. Un glissement fait
apparaître **« Rechercher ici »** au lieu de relancer une requête payante à
chaque mouvement — ou de laisser des résultats hors champ sans le dire.

**Les repères se distinguent sans légende.** Un résultat reprend la goutte d'une
étape, dans la couleur de sa catégorie, mais **sans numéro** : `markerIcon`
acceptait déjà `numero == null`. Le vide dit qu'il ne fait pas partie du
parcours. Les étapes gardent un `zIndex` supérieur — la journée reste le sujet de
l'écran.

**La carte s'ouvre désormais sur une journée VIDE.** Son bouton était grisé sans
étape située, ce qui fermait la porte exactement quand elle sert le plus. Sans
repère il n'y a aucun cadre à déduire, et une carte sans centre ni zoom ne rend
qu'un fond gris : on pose donc une vue large (`VUE_LARGE`), que le premier relevé
de position resserre. Avec des étapes, ce relevé ne touche pas au cadre — se
trouver à 500 km de son séjour dézoomerait la carte jusqu'à l'illisible.

Deux détails de finition : les commandes de zoom de Google remontent au centre
droit, la fiche occupant le bas ; et toucher un résultat remonte le lieu de
110 px pour qu'il reste visible au-dessus d'elle.

### Le filet de l'icône d'un hébergement
La zone d'icône d'une activité est séparée du texte par un filet `C.line` ; celle
d'un hébergement ne l'était pas, et le lit flottait au bord de la carte.

`C.line` ne pouvait pas y servir : ce gris (#E4EAEC) et le fond d'un hébergement
(#E7EAF7) sont si proches que le trait s'y serait perdu — écart mesuré **3, 0,
11** sur les trois canaux, invisible à l'œil. `STAY_LINE` (#CFD4E9) garde donc la
teinte indigo de la carte, à un écart au fond de **24, 22, 14**, calqué sur celui
que `C.line` creuse dans le blanc d'une carte d'activité (**27, 21, 19**).

Le filet vaut aussi pour le point de départ/retour, qui partage cette zone.

### La vignette d'une étape sans photo
Elle montrait un **bâtiment** générique sur un fond `C.paper` — exactement la
couleur de fond de l'application. Deux défauts qui se cumulaient : le cadre se
lisait comme un trou découpé dans la carte plutôt que comme une vignette en
attente d'image, et le bâtiment ne disait que « lieu », ce qui sonnait faux d'une
baignade ou d'un plein de carburant.

C'est désormais l'**icône de la catégorie** de l'étape, dans **sa couleur** : une
fourchette pour un repas, des vagues pour une plage, une tasse pour un café. La
donnée existait déjà (`CATEGORIES`), elle n'était simplement pas exploitée là.
Et le fond passe à `C.line`, le gris des filets, qui s'écarte d'un cran du fond
de l'application tout en restant discret.

**Un piège dans `catOf`.** Son repli est le DERNIER élément de la liste —
« dormir » — si bien qu'une étape sans catégorie aurait reçu un **lit**. La
recherche écarte donc explicitement l'hébergement, qui a sa propre vignette, et
retombe sur « autre ».

La carte d'une **suggestion** avait le même fond que l'application : corrigé de
la même façon. Son bâtiment reste, lui : une proposition n'a pas encore de
catégorie.

### Le « + » là où aucun trajet ne pouvait le porter
Les « + » qui intercalent une étape vivent dans `TravelLeg`, lequel n'est rendu
qu'entre deux étapes **séparées par un trajet**. Cela laissait deux trous :

- **après la dernière étape**, où il n'y a pas de trajet : la timeline s'arrêtait
  sur sa carte, et allonger la journée supposait le bouton flottant, dont l'ancre
  est le jour et non le bout de la liste ;
- **entre les deux entrées d'un même hébergement** — le réveil et le coucher, sur
  le jour du milieu d'un séjour de plusieurs nuits. `TravelLeg` y est écarté à
  raison (`!sameStay`) : on ne voyage pas d'un lieu à lui-même. Mais c'est
  justement la journée entière qui s'écoule entre les deux, et donc l'endroit le
  plus naturel pour poser une visite — il n'y avait aucun moyen de le faire.

`AjoutEtape` sert les deux, avec la **même pastille** que ses sœurs —
blanche cerclée, « + » teal de 30 px, posée sur la colonne des commandes de
largeur 66 — et les deux mêmes choix, Suggestions ou Activité. Elle s'appuie sur
le même état `ajoutTrajet`, ce qui lui donne gratuitement le voile de fermeture
et le bouton « retour » du téléphone. La clé est l'identifiant de la dernière
étape, que nul `TravelLeg` n'utilise (ils emploient ceux des étapes 0 à n-2) :
aucun risque que deux menus s'ouvrent ensemble.

Le trait vertical s'arrête au centre de la pastille : il conduit l'œil de la
dernière carte au « + », et rien au-delà. Masqué pendant un déplacement, où la
liste bouge sous le doigt.

### Le guide du lieu, sous l'icône « i »
Une quatrième icône sur la carte d'une activité, après l'épingle, l'itinéraire et
le crayon : un **« i »** qui ouvre le guide touristique du lieu, écrit par
Gemini (Edge Function `place-guide`).

Un écran plein, et non une fenêtre : le guide fait un résumé et jusqu'à quatre
sections, qu'une modale obligerait à lire par une meurtrière.

**Sur une activité seulement, et seulement si son lieu est renseigné.** D'un hôtel
il n'y a rien à visiter, et le seul nom d'une étape — « Déjeuner » — ne désigne
aucun lieu dont on puisse dire quoi que ce soit. Un invité en lecture seule y a
accès comme les autres : lire un guide ne modifie rien.

**L'adresse exacte, d'abord.** La première version n'envoyait que le **nom** du
lieu — celui que Google écrit dans le lien collé. C'était trop peu : beaucoup de
lieux partagent un nom, et le modèle décrivait alors l'**homonyme le plus
célèbre**, à mille kilomètres du séjour. Deux symptômes pour une seule cause : le
guide parlait d'ailleurs, ou bien il se réduisait à un résumé sans aucune
section, faute d'avoir de quoi identifier le lieu.

Le lien Google Maps est donc **résolu** avant l'appel, pour en tirer l'adresse
postale complète (`repereGuide` côté client). Partent alors : le nom Google, le
libellé du carnet s'il diffère, l'**adresse exacte** et les **coordonnées**. La
consigne dit que l'adresse fait foi, et nomme le piège : « décrire l'homonyme le
plus célèbre au lieu de celui qui est situé à cette adresse est l'erreur la plus
grave ». Elle refuse aussi un résumé livré sans sections.

Cette résolution **ne coûte rien** : la vignette de la timeline a déjà interrogé
Google pour la même étape, et le cache de `fetchPlaceInfo` est partagé.

**Le guide se clôt sur ses anecdotes.** Une dernière section, titrée
« Anecdotes », qui en **vise trois** — un épisode du passé du lieu, un détail que
le visiteur ne remarquerait pas seul. La consigne interdit le générique qui
vaudrait pour n'importe quel lieu du même genre, et y redouble l'interdiction
d'inventer : une anecdote se fabrique plus facilement qu'une description et se
démasque moins vite.

Surtout, **la vérité primera sur le nombre**, et le repli est écrit pas à pas
plutôt que laissé à l'interprétation : trois si trois sont sûres, sinon deux,
sinon une, sinon la section entière est omise. « Ne complète JAMAIS jusqu'à trois
pour atteindre le compte » — un objectif chiffré, sans cette clause, est une
invitation à combler le manque. « Trois dont une inventée valent moins que deux
vraies » lui en donne la raison.

Le plafond de longueur d'un texte a suivi, de 700 à 1000 caractères. C'est cette
seule section qui le fixe : elle porte ses trois anecdotes dans **un seul** champ,
et trois anecdotes de deux phrases mesurent ~610 caractères — à 700 il ne restait
que 88 de marge, or la coupe est franche et sans ellipse.

Le plafond de sections a dû monter de 4 à 5 **en même temps** que cette consigne.
Le tri final coupe par la fin (`slice(0, SECTIONS_MAX)`) — c'est exactement la
place des anecdotes : à plafond inchangé, la section demandée aurait été
supprimée, et elle seule, dès que le modèle aurait rempli ses quatre entrées
thématiques. D'où les deux constantes, `SECTIONS_THEME_MAX` pour la consigne et
`SECTIONS_MAX = SECTIONS_THEME_MAX + 1` pour le garde-fou.

**Ce que la consigne interdit au modèle : ne rien inventer.** Un lieu qu'il ne
connaît pas doit ressortir *vide* — l'écran affiche alors « Rien à en dire »
plutôt qu'un guide plausible et faux, qui est le pire résultat possible pour
quelqu'un qui prépare un déplacement. Aucun horaire, tarif ni numéro de
téléphone non plus : ces valeurs changent, et la connaissance d'un modèle est
datée — une valeur périmée envoie le voyageur devant une porte close.

**Appelé au toucher, jamais en lot** — même règle que la synthèse des avis :
écrire d'emblée le guide des huit étapes d'une journée coûterait huit
générations dont on n'en lirait qu'une. Le résultat est mis en cache sur le nom
et sur tout ce qui situe le lieu — adresse et coordonnées comprises : une adresse
arrivée après coup doit produire un nouveau guide, pas resservir celui écrit
quand on ne savait pas encore où l'on était. Le bouton **« Réessayer »**, lui, vide cette entrée avant de relancer —
sinon il rendrait l'échec déjà mémorisé sans rien redemander.

**La vignette a payé la place.** Quatre icônes de 36 px font 170 px dans une
colonne qui en offrait 174 : la ligne serait passée au ras du bord sur un écran
de 390 px. La vignette du lieu est donc ramenée de 112 à 96 px, ce qui porte la
colonne à 190 px.

**Le crayon a quitté les cartes, définitivement.** Trois cibles y menaient au
même écran : la vignette d'une activité, l'icône d'un hébergement, et lui. Une
seule manquait pour qu'il devienne superflu — le **bloc de texte** lui-même, nom
et notes comprises, qui ouvre désormais l'édition. C'est cela qui a permis de le
retirer sans laisser d'étape orpheline : une activité SANS lieu n'a ni vignette
ni icône de lit, et le crayon avait dû y survivre un temps faute d'autre porte
d'entrée. La rangée compte donc trois icônes pour une activité située, deux pour
un hébergement, aucune sans lieu.

Le bloc change de balise plutôt que de dupliquer son contenu : `<button>` quand
l'édition est permise, `<div>` en lecture seule — un bouton inerte s'annoncerait
à tort comme touchable. Et pas de `active:scale-95` comme sur les pastilles :
sur un bloc large, la mise à l'échelle décale visiblement le texte de ses
voisins ; l'opacité donne le même retour sans rien déplacer.

Conséquence à ne pas manquer : la rangée d'icônes n'est plus rendue que si
l'étape a un lieu, ses trois icônes en dépendant toutes. Sans ce resserrement,
une activité sans lieu produisait une rangée **vide** dont la marge haute creusait
un blanc au bas de la carte.

**Alignées à gauche, et groupées.** Elles ont été RÉPARTIES par `space-evenly`,
du temps où elles étaient quatre dans une colonne saturée — 144 px de cibles pour
les 130 px qu'offre un écran de 360, elles débordaient, et il fallait leur
trouver de l'air en les resserrant à 32 px. Ce calcul se retourne dès qu'elles
sont moins nombreuses : distribuant tout l'espace libre, il écartait les deux
icônes d'un hébergement de plus de 50 px, ce qui se lit comme une erreur de mise
en page. Groupées, l'écart ne dépend plus du nombre — mesuré à 24 px partout, sur
une, deux ou trois icônes, à 360 comme à 390 px. La cible retrouve du même coup
ses 36 px standard, la contrainte qui l'avait rabotée ayant disparu avec la
quatrième icône.

La marge négative aligne le **premier glyphe** sur le texte au-dessus, et non le
bord de sa zone tactile : un glyphe de 16 px centré dans une cible de 36 est en
retrait de 10 px, d'où `-ml-2.5` et non `-ml-1`.

Leçon de méthode, laissée ici car elle a coûté un aller-retour : un banc d'essai
qui mesure une marge doit reproduire le **conteneur réel**. Le premier rendait la
carte sans la gouttière horaire ni le `px-4` de la timeline, donc 32 px trop
large, et annonçait 62 px de reste à droite là où le téléphone n'en montrait que
quelques-uns.

### Un seul nœud par étape, à son début
La colonne montrait deux nœuds par étape : un **plein** à son heure de début, un
**cerclé** à son heure de fin — teal pour une activité, indigo pour un hébergement.
Le cerclé a été retiré.

Le nœud plein reste : c'est lui qui accroche la carte au rail, et qui donne à
l'étape sa couleur dans la timeline. Le cerclé, lui, tombait **au milieu**, entre la
pastille de durée et l'heure de fin, et ne disait rien de plus que cette heure
écrite juste dessous. La colonne se lit donc : heure de début, nœud, durée, heure de
fin — un seul point d'accroche par étape au lieu de deux.

Deux autres marques y ont figuré avant d'en être retirées.

La mention **« auto »**, qui s'affichait en petit sous les heures de début
calculées, a disparu avec le nœud de fin. L'enchaînement automatique étant la règle — seule la
première étape du jour porte une heure fixe —, elle apparaissait sous presque toutes
les étapes et ne signalait donc rien. Le réglage lui-même n'a pas changé : il se lit
et se modifie dans le formulaire de l'étape, où « Auto » et « Heure fixe » sont deux
boutons explicites.

**L'heure courante en rose** a existé quelques heures, sous plusieurs formes : un
trait en travers de la journée, puis un point et l'heure sur le rail, puis l'heure
seule rangée dans la plage de l'étape en cours. Elle a été retirée faute d'usage :
sur une journée qu'on lit de haut en bas, savoir où l'on en est se voit aux heures
déjà écrites. Son retrait supprime au passage le seul **intervalle d'une minute** de
l'écran, qui redessinait la timeline entière pour déplacer une pastille.

Ce qui reste de cette idée, et qui sert vraiment : la timeline **s'ouvre cadrée sur
l'étape de l'heure qu'il est** (section suivante). Le cadrage se calcule une fois, à
l'arrivée.

### Où la timeline se positionne
Sur **aujourd'hui**, la journée s'ouvre cadrée sur **l'étape de l'heure qu'il
est** : à 17 h, le haut de la matinée n'a plus d'intérêt, et c'est l'étape en
cours qu'on vient regarder. Les autres jours repartent du haut — la position de
défilement d'un jour ne doit pas s'appliquer au suivant.

L'étape visée, dans cet ordre : celle **en cours**, sinon la **prochaine** — être
entre deux étapes, c'est être en route vers la suivante — sinon la **dernière**,
la journée étant finie. Un hébergement ne dure pas (fin = début) : il n'est donc
jamais « en cours », mais il peut être la prochaine ou la dernière.

Trois précautions :

- Le défilement décale de la **hauteur de l'en-tête collant**, sans quoi la carte
  visée se rangerait dessous, invisible.
- Si la cible est la **première étape** du jour, on reste tout en haut : la cadrer
  sous l'en-tête ferait glisser hors de vue ce qui la précède — bandeau de
  checklist, rappel de départ — pour quelques pixels de gagnés.
- Le recadrage n'a lieu qu'**une fois par arrivée** sur une journée, mémorisée dans
  une référence. Les temps de trajet réels arrivent après coup et recalculent les
  heures : sans ce garde-fou, la timeline sauterait sous le doigt de qui vient de
  défiler à la main.

### Jour affiché à l'ouverture d'un séjour
Deux règles, dans cet ordre :

1. **Séjour en cours** — aujourd'hui tombe entre ses dates : on ouvre sur
   **aujourd'hui**. Pendant le voyage, c'est la journée qu'on veut voir, celle
   qu'on est en train de vivre, plutôt que la dernière consultée qui n'était
   souvent qu'un coup d'œil en avant sur la suite du programme.
2. **Sinon** — avant le départ, après le retour — on reprend le **dernier jour
   consulté**, à défaut le premier jour du séjour. On prépare, ou on relit, là
   où on s'était arrêté.

Rouvrir un séjour affiche donc le dernier jour qu'on y a consulté, plutôt que toujours le
premier. C'est rangé dans les métadonnées du compte (`last_day_by_trip`), comme le
lieu de départ ou l'application d'itinéraire préférée : la reprise vaut donc aussi
après fermeture de l'application et sur un autre appareil. Propre à l'utilisateur,
et non au séjour, pour qu'un séjour partagé n'impose pas à un collaborateur la
position de lecture d'un autre. Un séjour supprimé est élagué de cette carte à la
prochaine sauvegarde, pour qu'elle ne grossisse pas indéfiniment — les métadonnées
d'un compte Supabase voyagent dans le jeton d'authentification.

### Bande des jours fixe et balayage pour changer de jour
Sur l'écran d'un jour, la barre du haut et la bande des dates restent collées en
haut de l'écran (`sticky top-0`) : elles ne défilent plus avec la timeline, donc
toujours visibles même tout en bas d'une longue journée.

Les **jours révolus sont grisés** dans la bande, pour que le regard tombe
d'abord sur ce qui reste à venir. Ils restent lisibles et consultables — on
revient volontiers sur la veille : ce n'est pas un grisé « désactivé », le
bouton répond normalement. Le jour **sélectionné** garde toujours son fond
plein, même passé, sans quoi on ne saurait plus où l'on se trouve dans la
bande. La comparaison se fait sur la date du jour en ISO local, calculée au
rendu : un séjour resté ouvert d'un jour sur l'autre se remet à jour au
prochain affichage, ce qui suffit pour un repère visuel.

Rester appuyé sur la timeline puis glisser horizontalement change le jour affiché :
vers la droite ouvre le jour suivant, vers la gauche le précédent — sans effet au
delà du premier ou du dernier jour. Le geste (hook `useSwipeDay`) est capté en
Pointer Events, donc valable aussi bien au doigt qu'à la souris. Son seuil de
déclenchement (60 px horizontaux, pas plus de 70 px de dérive verticale) est
délibérément plus large que les 10 px qui annulent l'appui long de réorganisation
des activités (`useLongPress`) : un vrai balayage a donc toujours déjà annulé toute
réorganisation en cours avant même d'atteindre son propre seuil, sans code de
coordination entre les deux — `dragging` sert simplement de garde-fou
supplémentaire pendant qu'une réorganisation est en cours. Le conteneur porte aussi
`touch-action: pan-y` (le geste horizontal doit rester piloté à la main plutôt que
d'être capté par le défilement natif du navigateur) et la page `overscroll-behavior-x:
none` (pour qu'un balayage horizontal ne déclenche jamais le retour en arrière du
navigateur).

Changer de jour — bande des dates ou balayage — remet aussi le défilement en
haut de la page : la position atteinte dans un jour ne doit pas se reporter
sur le suivant.

### Point de départ et de retour
Le point de départ saisi à la création d'un séjour est un hébergement de **zéro
nuit** : on n'y dort pas, mais on en part et on y rentre. Il en a donc la couleur,
la place inamovible et le repère unique sur la carte. Il ouvre la journée qu'il
porte — le premier jour — et referme le **dernier** jour du séjour. Un hébergement
réservé garde toujours la priorité sur un créneau ; sur un séjour d'un seul jour, le
départ tient les deux bouts et ne fait qu'un repère, sans numéro. La carte de
l'étape annonce « Départ » ou « Retour » au lieu d'un nombre de nuits.

Zéro nuit est une marque interne, non saisissable : l'éditeur d'un hébergement à
zéro nuit masque le réglage des nuits et le réenregistrement le conserve. Les
séjours créés avant cette règle sont repris une fois au chargement, sur la seule
signature qu'écrivait alors la création d'un séjour — première activité du premier
jour, catégorie « autre », aucune durée, trajet en voiture. Au moindre écart, rien
n'est touché : une activité ordinaire promue point de retour se retrouverait figée
en fin de dernier jour.

Un hébergement réservé (nuits > 0) apparaît matin et soir tant qu'il couvre le
séjour, avec le numéro de la nuit — « Nuit 1/3 », « Nuit 2/3 »… — commun aux deux
créneaux qui l'encadrent : le soir où elle commence, le matin où on la quitte. Les
deux seuls créneaux qui portent en plus une mention sont les bornes du séjour dans
cet hébergement : « Arrivée » le premier soir, « Départ » le dernier matin — jamais
sur les nuits intermédiaires. Le point de départ/retour du voyage (zéro nuit), lui,
garde ses propres mentions « Départ »/« Retour » : il ne compte aucune nuit.

Le champ « Lieu » accepte un lien Google Maps, Airbnb ou Booking. L'Edge Function
`resolve-place` déplie les liens de partage courts et en tire les dates de réservation
(`checkin`/`checkout` pour Booking, `check_in`/`check_out` pour Airbnb), le nom de
l'hébergement (chemin de l'URL chez Booking, titre de la page chez Airbnb) puis ses
coordonnées. Les URL longues portant déjà leurs dates, l'application les lit sans
réseau. Un titre de page d'erreur ou de consentement est écarté plutôt que retenu
comme nom.

## E-mails de connexion (français)
Les gabarits d'e-mail vivent dans la configuration du service Auth, pas dans le dépôt :
ils ne sont donc pas déployés par `git push`. Les versions françaises sont conservées
dans `supabase/templates/` et se posent à la main, une fois :

1. Tableau de bord Supabase → **Authentication** → **Emails**.
2. Onglet **Magic Link** : coller `supabase/templates/magic_link.html` dans le corps,
   et `Votre lien de connexion` dans **Subject**.
3. Onglet **Confirm signup** : coller `supabase/templates/confirmation.html`,
   et `Confirmez votre adresse e-mail` dans **Subject**.

Les deux sont nécessaires : `signInWithOtp()` laisse `shouldCreateUser` à `true`, donc
une adresse inconnue reçoit **Confirm signup** et non **Magic Link**. Ne traduire que le
second laisserait l'anglais à toute première connexion.

À savoir : sans SMTP personnalisé, le service d'envoi intégré de Supabase ajoute son
propre pied de page (« powered by Supabase », « Opt out of these emails ») et expédie
depuis `noreply@mail.app.supabase.io`. Ce bloc n'est pas modifiable par le gabarit ;
il disparaît en configurant un SMTP à soi (**Project Settings** → **Authentication** →
**SMTP Settings**), ce qui lève aussi la limite de débit des e-mails de test.

## Marque et icônes
Le logo fourni — repère cartographique dont la queue devient une route, au-dessus du
mot « Periplo » — sert de source à tous les visuels. Il est détouré sur la luminance
(l'encre du logo à ~#4F4F4F sur son papier à ~#FCFCFC devient un aplat #434343 sur
fond transparent), puis découpé en deux :

- `public/logo-periplo.png` : le logo complet, 600 px de large. Il tient l'en-tête de
  la page d'accueil des séjours, à la place du titre et de la baseline. Chargé via
  `import.meta.env.BASE_URL` : le site étant servi sous `/planification-sejour/`, un
  chemin absolu manquerait sa cible.
- `public/icon-192.png`, `icon-512.png`, `icon-512-maskable.png` : le **symbole seul**
  (repère + route) en blanc, sur le vert `#0F8A80` de l'application — celui de ses
  boutons et de son `theme_color`. Le mot serait illisible à 192 px, d'où le symbole ;
  et un aplat de couleur porte mieux qu'un fond clair au milieu des autres icônes d'un
  écran d'accueil. La variante *maskable* réduit le symbole à 52 % de la hauteur pour
  tenir dans les 80 % centraux que réclame le masque d'Android.
- `public/favicon.svg` : le même symbole redessiné à la main sur le même vert. À 16 px,
  le logo complet serait illisible et un tracé sur fond clair disparaîtrait.

## Aller plus loin
- Icônes : remplacez `public/icon-*.png` par les vôtres (192, 512, 512 maskable).
- Passage éventuel à une app Android native : envelopper cette PWA avec **Capacitor**
  (`@capacitor/android`) ou **Bubblewrap** (TWA) pour publier sur le Play Store.
- Temps de trajet routés (au lieu de l'estimation haversine) : Google Routes API
  via un petit proxy (clé API), à brancher dans `estimateTravel`.
