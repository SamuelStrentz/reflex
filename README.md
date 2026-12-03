# Reflex

Gestion du stock de nourriture de la maison. PWA mobile, synchronisée entre nos deux téléphones via Firebase.

## Lot 12 : doublons, contenant à la relecture, partage de ticket

- **Priorité aux denrées existantes** : quand une entrée plus précise du référentiel (« Beurre doux AOP ») contient entièrement une denrée du catalogue de la même famille (« Beurre »), c'est la denrée du catalogue qui est retenue (ticket et scan). Le libellé devient un alias ; le seuil, les lots et l'historique restent sur la même denrée. Au scan, un lien permet quand même de créer la denrée précise.
- **Fusionner avec…** (fiche d'une denrée) : lots (convertis si les unités diffèrent), codes-barres, libellés appris, marques, coches de courses et lignes d'historique passent sur la denrée cible ; le nom fusionné devient un alias, le seuil et le code Ciqual sont repris s'il en manquait. Les anciens identifiants sont gardés dans `fusions` (mouvements passés).
- **Mode modifiable** : à la relecture d'un ticket, chaque ligne peut être comptée à l'unité, au poids (g) ou au volume (ml), avec la contenance (ex. sac de pommes de terre de 1,5 kg). Pour une denrée existante, son mode change à la validation et ses lots sont convertis. Le mode se change aussi dans la fiche d'une denrée, même avec du stock (conversion des lots).
- **Partage vers Reflex** (Android, appli installée) : « Partager » une photo de ticket → Reflex s'ouvre sur l'entrée de stock et lance la lecture. Web Share Target (`share_target` du manifeste, interception de `./partage` par le service worker).

## Lot 11 : repas envoyés par Macroc

- Macroc dépose ses repas cochés dans `reflex_foyers/{foyer}/demandes/{id}` (même projet Firebase, même compte Google) :
  `{ source: "macroc", auteur, nomAuteur, date, statut: "attente", repas: [{ id, nom, date }], lignes: [{ repasId, nom, ciqual, ean, quantite, unite: "g" | "ml" | "portion" }] }`.
- Reflex affiche un bandeau « N repas à sortir du stock » (et les compte dans la pastille de l'onglet Stock). L'écran de relecture propose, pour chaque aliment, la denrée en stock : code Ciqual, puis code-barres, puis nom (même méthode que les tickets). Les quantités sont converties : grammes → unités avec le poids unitaire des lots (œufs, steaks…), pâtes, riz, semoule et légumineuses pesés cuits → poids sec (÷ 2,5). Chaque ligne peut être décochée, corrigée ou reliée à une autre denrée.
- Validation : sorties de stock (motif « repas »), puis `statut` passe à `validee` (avec `bilan`, `traiteLe`, `traitePar`) ou `refusee`. Les envois traités sont effacés après 30 jours.
- Notification : envoyée par Macroc via le relais Cloudflare, vers tous les téléphones abonnés du foyer ; un clic ouvre Reflex sur `#demandes`. Reflex écrit son adresse dans le document du foyer (`appUrl`) pour que Macroc sache quoi ouvrir.
- Règles Firestore : rien de nouveau pour `demandes` (règle des membres du foyer) ; `firestore.rules` contient aussi le bloc `macroc_users`.

## Lot 10 : dates automatiques (DLC, DDM, DCR)

- **Calcul automatique** (`js/conservation.js`) : chaque sous-catégorie a une durée de conservation selon le lieu (frigo, congélateur, placard) et l'état (fermé, ouvert, décongelé), affinée par le nom pour une vingtaine de cas (viande hachée, lait UHT ou frais, fromages à pâte dure, râpé, jambon, saucisson, pain de mie, confiture, café, pommes de terre…). Type affiché : DLC (périssables), DDM (épicerie, boissons, surgelés) ou DCR (produits bruts, pain, œufs, restes). Pas de date pour le sel, le sucre, le miel, le vinaigre, les spiritueux et le non alimentaire.
- **Ce qui fait bouger la date** : la date d'entrée ; l'ouverture (première sortie partielle d'un contenant, case « Déjà entamé » ou état « Ouvert » dans la fiche du lot) ; le passage au congélateur (compté depuis la congélation) ; la sortie du congélateur (durée « décongelé »). Un contenant redevenu plein est considéré comme refermé.
- **La date saisie à la main prévaut toujours.** Les dates automatiques sont marquées « ≈ » et « auto » ; elles alimentent les alertes « à consommer vite », la pastille du stock et l'ordre de consommation des lots.
- Réglage **Dates automatiques** (activé par défaut) dans *Réglages*, propre à chaque téléphone.

## Lot 9 : marques et courses simplifiées

- **Base commune de marques** (`js/marques.js`, ~380 marques courantes en France) : marque → produit typique et sous-catégorie (Barilla → spaghetti, Badoit/Perrier → eau gazeuse, Lactel → lait, Skip → lessive, Doliprane → paracétamol…). Les marques de distributeur (Carrefour, Reflets de France, Marque Repère…) sont simplement retirées du libellé.
- **Lecture des tickets** : la marque est retirée du libellé avant la recherche ; elle oriente vers sa catégorie et vers les denrées déjà achetées sous cette marque. Un libellé qui ne porte que la marque (« BADOIT 1L ») est reconnu comme la denrée liée à la marque, sinon comme le produit typique de la base. Badge bleu avec la marque dans la relecture.
- **Marques apprises** (collection `marques`) : chaque ticket validé et chaque scan (marque Open Food Facts) relie la marque à sa denrée. Marques modifiables dans la fiche de la denrée et dans *Réglages → Alias, abréviations et marques*.
- **Courses** : plus de liste libre. L'onglet n'affiche que les manquants (sous le seuil), à cocher en magasin ; les cochés passent dans « Dans le panier » et ne comptent plus dans la pastille. L'entrée de stock d'une denrée retire sa coche. Les anciennes lignes libres sont effacées.

## Lot 8 : apprentissage des tickets (alias)

- **Alias** : chaque libellé de ticket validé (après correction éventuelle) est mémorisé, nettoyé (sans quantités ni codes), comme autre écriture de sa denrée (ex. Pomme de terre : « pom ter bintje », « pomm de te », « potato wedges »). Les alias servent de candidats supplémentaires à la lecture des tickets suivants et à la recherche.
- **Abréviations apprises** : les mots raccourcis repérés sur les libellés (initiales comme « pdt », squelettes de consonnes comme « chcl » → chocolat, « nr » → noir) sont retenus pour tout le foyer et réutilisés sur tous les produits (collection `abreviations`).
- Badge « appris » dans la relecture d'un ticket quand une ligne est reconnue grâce à un alias.
- Alias modifiables dans la fiche de la denrée ; liste complète et nettoyage dans *Réglages → Apprentissage des tickets*.

## Lot 7 : refonte des catégories (v8)

- Nouvelle arborescence : 3 grands groupes (Cuisine, Maison, Animaux), 16 familles, 99 sous-catégories (fichier de référence : `js/categories.js`).
- Migration automatique au premier lancement : chaque denrée passe de son ancienne sous-catégorie à la nouvelle selon `js/migration.js` (règles par mots-clés du nom), puis est marquée `catV: 8`. Une denrée dont le nom contient « surgelé » ou « congelé » passe au congélateur.
- Corrections apportées à la proposition : laits végétaux rangés dans Lait, alcools saisis au contenant (6 × 75 cl), mot-clé « eau » réservé aux noms qui commencent par « Eau ».
- Référentiel, catégories des codes-barres (Open Food Facts) et icônes des catégories recalés sur la v8.
- L'entrée de stock et l'écran Stock affichent les grands groupes en titres.

## Lot 6

- L'écran Stock s'ouvre sur le filtre **Frigo**.
- **Notifications** : quand un membre du foyer valide une entrée de stock, les autres téléphones abonnés reçoivent une notification (nombre d'articles, magasin, montant, premiers articles). Web Push standard via un petit relais Cloudflare Workers gratuit : voir `serveur/README.md`. Réglage dans *Réglages → Notifications*.
- **Icône « ? »** : quand plusieurs icônes différentes conviennent presque autant, ou que la correspondance est faible, une denrée créée depuis un ticket reçoit l'icône « ? » (environ 15 % des denrées du référentiel, nettement moins sur des courses courantes). On la choisit en touchant l'icône (fiche du stock, relecture du ticket) ; le catalogue propose un filtre « Icônes à choisir ».
- Toute icône peut être changée en touchant l'icône dans la fiche du stock, ce qui ouvre la banque d'icônes.

## Lot 5

- **Déplacer le stock** : « Tout déplacer » dans la fiche d'une denrée (tous les lots et le lieu par défaut). Changer le lieu par défaut d'une denrée propose aussi de déplacer les lots existants (avant, seul le lieu par défaut changeait, le stock restait à l'ancien emplacement).
- **Historique** : chaque entrée indique sa source (🧾 Ticket ou ✋ Manuelle), avec un filtre en haut de l'écran.
- **Suppression groupée** : appui long sur une entrée → mode sélection (cases à cocher, « Tout sélectionner »), suppression de l'historique seul ou avec retrait du stock restant.
- **Lecture des tickets** : nouveau calcul de correspondance qui combine les mots du produit retrouvés, les mots du libellé expliqués et la ressemblance des lettres (paires de lettres communes). « TAB CHOC LAIT NOIS » donne désormais « Chocolat au lait » et non plus « Lait ».

## Lot 4 : banque d'icônes

- 8 139 pictogrammes (banque créée par Noémie), convertis en WebP 128 px (≈ 31 Mo, téléchargés à la demande puis gardés en cache).
- Chaque denrée reçoit automatiquement l'icône dont le nom lui correspond le mieux (rayon cohérent avec sa catégorie, surgelés seulement à défaut) ; 94 % du référentiel a une icône dédiée. Les denrées déjà créées sont équipées au premier lancement.
- Icône modifiable à la main depuis la fiche de la denrée (recherche dans toute la banque), retour possible à l'automatique.
- Les catégories ont aussi leur icône. À défaut d'icône, l'émoji reste affiché.
- Bouton retour : les fiches fermées autrement que par « retour » sont retirées de l'historique immédiatement.

## Lot 3.1

- Plus de « rechargement » visible des feuilles : le contenu n'est redessiné que s'il change, et le clavier ne redimensionne plus la page.
- Case **Déjà entamé** à l'ajout d'un article : quantité inconnue, jauge hachurée, sortie du stock par « Terminé » (ou « Tout est fini »). Un entamé compte pour un demi-contenant dans les seuils.
- **Code-barres inconnu** : création immédiate de sa fiche (nom du produit, denrée, contenance), reconnue dès le scan suivant.
- **Bouton retour** fiable : une entrée d'historique par geste (entrée, niveau de catégorie, recherche, feuille, scanner) ; il ne fait plus quitter l'appli par erreur.

## Lot 3 : ergonomie

- Les feuilles se ferment complètement : glisser la languette vers le bas, la toucher, toucher à côté ou faire « retour ».
- Après l'ajout d'un article, l'entrée de stock revient à l'écran des catégories, recherche vidée et clavier fermé.
- Dans l'entrée de stock, « retour » remonte d'un niveau de catégorie (ou vide la recherche) ; il ne quitte l'entrée que depuis le premier écran.
- Plus de brouillon : quitter l'entrée abandonne le panier (confirmation s'il contient des articles).
- Ticket : chaque ligne est une carte (denrée, catégorie, quantité, libellé lu) ; un appui ouvre la correction du nom, de la catégorie, de la quantité, de la contenance et du prix. Les lignes à identifier sont en rouge.
- Catégories : « Bœuf » et « Veau » séparés, « Poulet » et « Autres volailles » séparés (denrées existantes rangées automatiquement).

## Lot 2 : nouveautés

- **Ticket de caisse** (bouton 🧾 de l'entrée de stock) : photo du ticket, lecture sur le téléphone (Tesseract, hors ligne), puis interprétation :
  - enseigne (une quarantaine de chaînes reconnues, avec tolérance aux erreurs de lecture), adresse, code postal, ville et date ;
  - articles avec prix, quantités (« 2 x 1,25 »), pesées (« 0,524 kg x 2,85 €/kg »), remises déduites de l'article, contenance lue dans le libellé (500G, 4X125G, 2L, X12) ;
  - chaque libellé est rattaché à une denrée (libellé déjà appris, sinon catalogue, sinon référentiel) ; les libellés corrigés ou confirmés sont **appris** pour les tickets suivants ;
  - écart signalé si la somme lue diffère du total.
- **Magasin** enregistré sur l'entrée (enseigne et ville), visible dans l'historique.
- **Stock minimum** par denrée → **Manquants** en tête de l'onglet Courses (remplacé au lot 9 par une liste de manquants à cocher).
- **Alertes DLC** : bandeau sur le stock et pastille sur l'onglet (périmé ou sous 3 jours), liste « À consommer vite » sur 7 jours.
- **Perte** avec motif (périmé, abîmé, jeté, autre), journalisée à part des consommations.
- **Non alimentaire** : familles Entretien, Hygiène et Animaux, nouveau lieu « Réserve ». Le scan interroge aussi Open Beauty Facts et Open Products Facts.
- **Référentiel simplifié** : « Clémentine », « Carotte », « Filet de poulet », sans détails superflus (1 780 denrées).
- **Codes-barres** : un code inconnu est retenu dès la validation de l'entrée, quel que soit le chemin (catégories, recherche, création). On peut aussi associer un code à une denrée depuis le catalogue.
- **Feuilles rétractables** : glisser la languette vers le bas (ou la toucher) réduit la feuille, la toucher la rouvre.
- **Synchro** : diagnostic dans Réglages si la configuration Firebase est absente ; à la première connexion, proposition d'envoyer dans la base partagée les données saisies en mode local.

## Lot 1

- **Stock** : une vignette par denrée, avec une jauge de remplissage (contenant entamé), le nombre de contenants et la quantité restante. Filtres Frigo / Congélateur / Épicerie et recherche.
- **Fiche denrée** (appui sur une vignette) : sorties rapides (−50 g, −½ paquet, −1 carotte…), « Tout est fini », annulation de la dernière sortie, correction du stock, détail des lots (lieu, DLC, prix) modifiables.
- **Entrée de stock** (bouton ＋) :
  - **Scan EAN** : le produit est identifié par Open Food Facts puis rattaché à une denrée sans marque (« Spaghetti », pas « Barilla n°5 »). Le code est mémorisé : au scan suivant, la fiche est pré-remplie. Rescanner un produit déjà dans le panier ajoute un contenant.
  - **Sans code-barres** : navigation catégorie → sous-catégorie → denrée, ou recherche. Les denrées brutes viennent de la table Ciqual 2025 (Anses), déjà rangée dans nos catégories.
  - Au contenant (le paquet de 500 g) pour le sec, à l'unité (6 carottes, 2 steaks) pour le frais, avec le poids réel en option (sinon estimé).
  - Lieu de stockage, DLC (affichée d'office pour la viande, les laitiers et les pâtes fraîches, optionnelle ailleurs) et prix optionnels.
  - **Historique** : chaque entrée avec ses lignes, quantités, prix et total mensuel. Une entrée peut être annulée.
- **Courses** : liste partagée libre (remplacée au lot 9 par les manquants à cocher).
- **Réglages** : catalogue des denrées (modifier, retirer un code-barres, supprimer), scan en rafale, ajout express, export et import JSON.
- **Hors ligne** : l'appli s'ouvre sans réseau (service worker) et Firestore met les modifications en file d'attente jusqu'au retour du réseau.
- Chaque mouvement de stock (entrée, sortie, correction) est journalisé dans la collection `mouvements` pour les statistiques du lot 4.

## Si l'appli ne demande pas de connexion Google

C'est qu'elle tourne en **mode local** (Réglages → « Mode local : pas de synchronisation »). Vérifier dans l'ordre :

1. `js/firebase-config.js` : la ligne active doit être `export const firebaseConfig = { apiKey: …, projectId: …, … };` (et non `null`, ni la config collée dans le bloc de commentaire `/* Exemple */`).
2. Le fichier modifié est bien poussé sur `main` et le workflow *Déploiement GitHub Pages* est vert (onglet Actions).
3. Ouvrir `https://<pseudo>.github.io/reflex/js/firebase-config.js` dans le navigateur : on doit y voir la config.
4. Sur chaque téléphone : fermer complètement l'appli puis la rouvrir (deux fois si besoin, le temps que la nouvelle version remplace l'ancienne).

## Mise en route

1. Créer le dépôt GitHub `reflex` et y pousser ces fichiers. Dans *Settings → Pages*, choisir la source **GitHub Actions** : le workflow `.github/workflows/deploy.yml` publie à chaque push sur `main`.
2. **Firebase** (on peut réutiliser le projet d'Ostel) :
   - copier la config de l'appli web dans `js/firebase-config.js` ;
   - *Authentication* : fournisseur Google activé, et `<ton-pseudo>.github.io` dans les domaines autorisés (déjà fait si c'est le projet d'Ostel) ;
   - *Firestore → Règles* : **ajouter** les blocs Reflex de `firestore.rules` (`reflex_users`, `reflex_foyers`, `reflex`) aux règles existantes, sans écraser celles d'Ostel.
3. Sur chaque téléphone : ouvrir l'URL, « Ajouter à l'écran d'accueil », se connecter avec son compte Google.
4. **Foyer partagé** : à la première connexion, chaque compte reçoit un foyer (code `XXXXX-XXXXX`). Le premier membre partage son code (Réglages → Foyer → Partager le code), l'autre le saisit dans « Rejoindre un foyer », en choisissant d'y ajouter ou non son stock actuel (les denrées de même nom sont regroupées).

Tant que `firebaseConfig` vaut `null`, l'appli fonctionne en mode local (données sur le téléphone uniquement), pratique pour tester.

## Structure

```
index.html            coquille de l'appli
css/app.css           styles (bleu nuit #14204a)
js/app.js             écrans et interactions
js/store.js           données : modèle de stock, lots, entrées, Firebase / local
js/foyer.js           foyer partagé : création, code, adhésion, fusion des stocks
js/notifs.js          abonnement aux notifications et envoi via le relais
js/categories.js      arbre des catégories (v8), lieux, émojis, poids moyens par unité
js/migration.js       table de correspondance des catégories v6 → v8
js/off.js             identification EAN via Open Food Facts
js/referentiel.js     recherche dans le référentiel de denrées
js/ticket.js          lecture (OCR) et interprétation des tickets de caisse
js/marques.js         base commune de marques et détection dans les libellés
js/conservation.js    durées de conservation et dates automatiques (DLC, DDM, DCR)
js/scanner.js         caméra : BarcodeDetector natif, sinon ZXing
js/vendor/zxing.min.js  lecteur de codes-barres (Apache 2.0)
data/referentiel.json 1 780 denrées (Ciqual 2025 simplifiée + courantes + non alimentaire)
js/vendor/tesseract/  lecteur de tickets hors ligne et données françaises (Apache 2.0)
sw.js                 cache hors ligne
boite-a-idees/        idées et lots à venir
serveur/              relais de notifications (Cloudflare Worker) et sa mise en place
icones/               banque de pictogrammes (index.json + WebP) et sa licence
js/icones.js          association automatique denrée → icône, recherche d'icônes
```

## Modèle de données (Firestore : `reflex_foyers/{code}/…`)

`reflex_users/{uid}` indique le foyer de chaque compte ; `reflex_foyers/{code}` porte la liste des membres. Seuls les membres lisent et écrivent le stock du foyer.


| Collection | Contenu |
|---|---|
| `denrees` | nom, `cat2`, `mode` (`poids` = au contenant, `unite`), `unite` (g/ml), `poidsUnitaire`, `lieu` par défaut, `seuil`, `ciqual`, `alias` (autres écritures vues sur les tickets) |
| `lots` | un lot par ligne d'entrée : `denreeId`, `lieu`, `contenance`, `qteInit`, `qte` restante, `dlc` (saisie), `prix`, `entreeId`, `ouvertLe`, `lieuDepuis`, `decongele` (suivi pour les dates automatiques) |
| `entrees` | date, lignes (copie figée), total, magasin |
| `eans` | code EAN → `denreeId`, contenance ou nombre d'unités, nom du produit |
| `mouvements` | journal : entrée, sortie, correction, perte avec motif (pour les stats) |
| `courses` | manquants cochés : `denreeId`, `coche`, date (retirés à l'entrée de stock) |
| `marques` | marque apprise → `denrees` { id : nombre d'achats } |
| `demandes` | repas envoyés par Macroc, à valider en sorties de stock |
| `libelles` | libellé de ticket exact → denrée, appris au fil des tickets |
| `abreviations` | abréviation apprise → mot complet (ex. `chcl` → chocolat) |
| `abonnements` | téléphones abonnés aux notifications (adresse Web Push, membre, appareil) |

Le code Ciqual stocké sur chaque denrée servira de pivot pour le lien avec Marendon (lot 3).

## Sources

- Open Food Facts, Open Beauty Facts, Open Products Facts, bases sous licence ODbL.
- Tesseract.js (Apache 2.0) pour la lecture des tickets.
- Table de composition nutritionnelle Ciqual 2025, Anses.
