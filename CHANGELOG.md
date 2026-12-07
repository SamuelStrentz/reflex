# Reflex

## À venir

### 0.13

- Version PC grand écran : tableaux, filtres, modification en masse du catalogue
- Statistiques : fréquence de consommation par denrée, durée de vie moyenne d'un contenant, évolution du stock
- Statistiques : dépenses par catégorie, par mois et par magasin, taux de perte
- Piste : comparaison des prix entre le village et la grande surface, à partir des magasins enregistrés
- Piste : liste de courses intelligente, générée selon les seuils et le rythme de consommation, triée par rayon
- Piste : lecture de ticket améliorée (redressement de la photo, recadrage, tickets longs en plusieurs photos)
- Piste : photo du produit dans le catalogue (fournie par Open Food Facts)
- Piste : nom et logo définitifs de l'appli

## 0.12 — 2026-12-03 — Lot 12

### Nouveautés

- Priorité aux denrées existantes : un produit plus précis (« Beurre AOP doux ») va dans la denrée du catalogue (« Beurre ») et son libellé devient un alias
- Au scan, lien pour créer quand même la denrée précise
- Bouton « Fusionner avec… » dans la fiche d'une denrée : lots, codes-barres, alias, marques et historique réunis dans la denrée choisie
- Relecture d'un ticket : chaque ligne peut être comptée à l'unité, au poids ou au volume, avec la contenance
- Changement du mode d'une denrée possible même avec du stock, les lots sont convertis
- Partage d'une photo de ticket vers Reflex depuis la galerie Android : l'appli s'ouvre et lance la lecture

### Correctifs

- Un produit plus précis que la denrée existante créait un doublon, et le seuil de la denrée d'origine n'était plus respecté
- Un article lu à l'unité sur un ticket ne pouvait pas être passé au poids avant l'import

## 0.11 — 2026-12-02 — Lot 11

### Nouveautés

- Réception des repas envoyés par Macroc, avec un bandeau et une notification
- Écran de relecture : denrée proposée par code Ciqual, code-barres puis nom, quantité modifiable, ligne décochable
- Conversion des quantités : grammes en unités selon le poids unitaire, aliments pesés cuits convertis en poids sec
- Un aliment relié à la main est retenu comme alias pour la fois suivante
- Envois traités effacés au bout de 30 jours

## 0.10 — 2026-12-02 — Lot 10

### Nouveautés

- Dates DLC, DDM ou DCR calculées automatiquement selon la denrée, le lieu (frigo, congélateur, placard) et l'état (fermé, ouvert, décongelé)
- État Fermé ou Ouvert réglable dans la fiche d'un lot
- Date prévue affichée avant de valider une entrée
- Une date saisie à la main prévaut toujours sur la date automatique
- Interrupteur « Dates automatiques » dans les réglages

## 0.9 — 2026-12-02 — Lot 9

### Nouveautés

- Base commune de 384 marques courantes, reliées à un produit type (Badoit vers eau gazeuse, Barilla vers pâtes)
- Marques apprises à chaque ticket validé et à chaque scan, modifiables dans la fiche d'une denrée
- Écran Courses réduit aux manquants, à cocher en magasin ; les articles cochés ne comptent plus dans la pastille
- L'entrée de stock retire la coche des denrées rentrées

### Correctifs

- Un libellé de ticket qui ne contenait que la marque (« BADOIT 1L ») n'était pas reconnu

## 0.8 — 2026-12-01 — Lot 8

### Nouveautés

- Alias appris à chaque ticket validé (PDT vers pomme de terre)
- Abréviations partagées par le foyer (initiales, consonnes)

### Correctifs

- L'éditeur de ligne de ticket perdait le curseur pendant la saisie du nom
- Les lignes de quantité « 2 x 1,25 » étaient mal rattachées à leur article

## 0.7 — 2026-12-01 — Lot 7

### Nouveautés

- Refonte des catégories : 3 groupes, 16 familles, 99 sous-catégories
- Migration automatique des denrées existantes vers les nouvelles catégories
- Famille « Ross (animaux) »

## 0.6 — 2026-12-01 — Lot 6

### Nouveautés

- Vue Frigo par défaut
- Notifications d'entrée de stock entre membres du foyer, via un relais Cloudflare gratuit
- Icône « ? » quand le choix automatique d'icône est douteux, modifiable depuis le catalogue d'icônes

### Correctifs

- La configuration du relais refusait une clé de notification tronquée sans explication

## 0.5 — 2026-11-30 — Lot 5

### Nouveautés

- Déplacement du stock d'un lieu à un autre
- Source des entrées (ticket ou manuelle) affichée dans l'historique, avec un filtre
- Suppression groupée dans l'historique par appui long, avec « Tout sélectionner »
- Lecture des tickets par ressemblance des lettres

### Correctifs

- Un changement de lieu ne s'affichait pas dans le stock
- Le bouton retour refermait la confirmation qui venait de s'ouvrir
- « TAB CHOC LAIT NOIS » était reconnu comme du lait

## 0.4 — 2026-11-30 — Lot 4

### Nouveautés

- Banque de 8 139 icônes associées automatiquement aux denrées
- Choix manuel de l'icône d'une denrée

### Correctifs

- Mauvaise icône choisie quand deux icônes étaient à égalité (Emmental râpé)

## 0.3.1 — 2026-11-29 — Lot 3.1

### Nouveautés

- Case « Déjà entamé » à l'entrée de stock
- Fiche article créée pour un code-barres inconnu

### Correctifs

- Les champs se rechargeaient pendant la saisie
- Le bouton retour d'Android fermait l'appli

## 0.3 — 2026-11-29 — Lot 3

### Nouveautés

- Foyer partagé entre deux comptes Google, avec un code à saisir
- Retour à l'écran de base après un ajout
- Lignes de ticket modifiables avant l'import
- Le retour remonte d'un niveau dans les catégories
- Bœuf et Veau, Poulet et Autres volailles séparés

### Correctifs

- Les données étaient séparées par compte Google au lieu d'être partagées
- Les feuilles rétractables ne se fermaient pas complètement
- Une erreur de syntaxe bloquait l'écran Courses
- Suppression du brouillon d'entrée, source de confusion

## 0.2 — 2026-11-28 — Lot 2

### Nouveautés

- Seuils minimum et liste des manquants
- Alertes de dates de consommation
- Pertes avec motif
- Lecture des tickets de caisse : enseigne, ville, date, articles et prix
- Produits non alimentaires
- Noms de denrées simplifiés
- Feuilles rétractables

## 0.1 — 2026-11-27 — Lot 1

### Nouveautés

- Stock affiché en icônes à jauge de remplissage, avec la quantité restante
- Entrée de stock par scan du code-barres (Open Food Facts) ou par catégories
- Base Ciqual intégrée
- Lieux de stockage : frigo, congélateur, épicerie, réserve
- Historique des entrées
- Liste de courses libre
- Fonctionnement hors ligne
- Synchronisation Firebase
