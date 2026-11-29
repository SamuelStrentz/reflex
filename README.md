# Reflex

Gestion du stock de nourriture de la maison. PWA mobile, synchronisée entre nos deux téléphones via Firebase.

## Lot 1 : ce qui est en place

- **Stock** : une vignette par denrée, avec une jauge de remplissage (contenant entamé), le nombre de contenants et la quantité restante. Filtres Frigo / Congélateur / Épicerie et recherche.
- **Fiche denrée** (appui sur une vignette) : sorties rapides (−50 g, −½ paquet, −1 carotte…), « Tout est fini », annulation de la dernière sortie, correction du stock, détail des lots (lieu, DLC, prix) modifiables.
- **Entrée de stock** (bouton ＋) :
  - **Scan EAN** : le produit est identifié par Open Food Facts puis rattaché à une denrée sans marque (« Spaghetti », pas « Barilla n°5 »). Le code est mémorisé : au scan suivant, la fiche est pré-remplie. Rescanner un produit déjà dans le panier ajoute un contenant.
  - **Sans code-barres** : navigation catégorie → sous-catégorie → denrée, ou recherche. Les denrées brutes viennent de la table Ciqual 2025 (Anses), déjà rangée dans nos catégories.
  - Au contenant (le paquet de 500 g) pour le sec, à l'unité (6 carottes, 2 steaks) pour le frais, avec le poids réel en option (sinon estimé).
  - Lieu de stockage, DLC (affichée d'office pour la viande, les laitiers et les pâtes fraîches, optionnelle ailleurs) et prix optionnels.
  - Panier conservé en brouillon si l'appli est fermée en cours de saisie.
- **Historique** : chaque entrée avec ses lignes, quantités, prix et total mensuel. Une entrée peut être annulée.
- **Courses** : liste partagée libre.
- **Réglages** : catalogue des denrées (modifier, retirer un code-barres, supprimer), scan en rafale, ajout express, export et import JSON.
- **Hors ligne** : l'appli s'ouvre sans réseau (service worker) et Firestore met les modifications en file d'attente jusqu'au retour du réseau.
- Chaque mouvement de stock (entrée, sortie, correction) est journalisé dans la collection `mouvements` pour les statistiques du lot 4.

## Mise en route

1. Créer le dépôt GitHub `reflex` et y pousser ces fichiers. Dans *Settings → Pages*, choisir la source **GitHub Actions** : le workflow `.github/workflows/deploy.yml` publie à chaque push sur `main`.
2. **Firebase** (on peut réutiliser le projet d'Ostel) :
   - copier la config de l'appli web dans `js/firebase-config.js` ;
   - *Authentication* : fournisseur Google activé, et `<ton-pseudo>.github.io` dans les domaines autorisés (déjà fait si c'est le projet d'Ostel) ;
   - *Firestore → Règles* : **ajouter** le bloc `match /reflex/...` de `firestore.rules` aux règles existantes (ne pas écraser celles d'Ostel).
3. Sur chaque téléphone : ouvrir l'URL, « Ajouter à l'écran d'accueil », se connecter avec l'adresse commune.

Tant que `firebaseConfig` vaut `null`, l'appli fonctionne en mode local (données sur le téléphone uniquement), pratique pour tester.

## Structure

```
index.html            coquille de l'appli
css/app.css           styles (bleu nuit #14204a)
js/app.js             écrans et interactions
js/store.js           données : modèle de stock, lots, entrées, Firebase / local
js/categories.js      arbre des catégories, lieux, émojis, poids moyens par unité
js/off.js             identification EAN via Open Food Facts
js/ciqual.js          recherche dans la table Ciqual
js/scanner.js         caméra : BarcodeDetector natif, sinon ZXing
js/vendor/zxing.min.js  lecteur de codes-barres (Apache 2.0)
data/ciqual.json      2 485 denrées Ciqual 2025 classées dans nos catégories
sw.js                 cache hors ligne
boite-a-idees/        idées et lots à venir
```

## Modèle de données (Firestore : `reflex/{uid}/…`)

| Collection | Contenu |
|---|---|
| `denrees` | nom, `cat2`, `mode` (`poids` = au contenant, `unite`), `unite` (g/ml), `poidsUnitaire`, `lieu` par défaut, `ciqual` |
| `lots` | un lot par ligne d'entrée : `denreeId`, `lieu`, `contenance`, `qteInit`, `qte` restante, `dlc`, `prix`, `entreeId` |
| `entrees` | date, lignes (copie figée), total |
| `eans` | code EAN → `denreeId`, contenance ou nombre d'unités, nom du produit |
| `mouvements` | journal : entrée, sortie, correction (pour les stats) |
| `courses` | liste de courses libre |

Le code Ciqual stocké sur chaque denrée servira de pivot pour le lien avec Marendon (lot 3).

## Sources

- Open Food Facts, base sous licence ODbL.
- Table de composition nutritionnelle Ciqual 2025, Anses.
