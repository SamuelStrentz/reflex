# Relais de notifications Reflex (Cloudflare Workers, gratuit)

Quand un membre du foyer valide une entrée de stock, Reflex demande à ce petit relais d'envoyer une notification aux autres téléphones du foyer. Le relais est nécessaire parce que l'envoi d'une notification demande une clé secrète qui ne peut pas être stockée dans l'appli.

- **Coût : 0 €.** L'offre gratuite de Cloudflare Workers autorise 100 000 requêtes par jour, sans carte bancaire.
- **Sécurité** : le relais n'accepte que les demandes venant de ton site GitHub Pages, accompagnées du jeton de connexion Google d'un utilisateur de ton projet Firebase.

## Mise en place (une seule fois, environ 10 minutes)

1. **Créer le compte** sur <https://dash.cloudflare.com/sign-up> (gratuit).
2. **Créer le relais** : *Workers & Pages* → *Create* → *Create Worker*. Nomme-le `reflex-notifs`, puis clique sur *Deploy*.
3. **Coller le code** : *Edit code*, remplace tout le contenu par celui de `reflex-notifs.js`, puis *Deploy*.
4. **Générer les clés** : ouvre `https://reflex-notifs.<ton-compte>.workers.dev/cles` dans le navigateur. Note `VAPID_PUBLIC` et `VAPID_PRIVATE`.
5. **Renseigner les variables** : *Settings* → *Variables and Secrets* → *Add* :

   | Nom | Type | Valeur |
   |---|---|---|
   | `FIREBASE_PROJECT_ID` | Text | l'identifiant du projet Firebase (ex. `ostel-4172c`) |
   | `ALLOWED_ORIGIN` | Text | l'adresse de ton site, sans `/` final (ex. `https://mon-pseudo.github.io`) |
   | `CONTACT` | Text | `mailto:` suivi de ton adresse |
   | `VAPID_PUBLIC` | Text | la clé publique de l'étape 4 |
   | `VAPID_PRIVATE` | **Secret** | la clé privée de l'étape 4 |

   Puis *Deploy*.
6. **Vérifier** : `https://reflex-notifs.<ton-compte>.workers.dev/` doit afficher `"configure": true`.
7. **Dans Reflex** (un seul téléphone suffit, le réglage est partagé par le foyer) : *Réglages → Notifications → Configurer les notifications*, colle l'adresse du relais et la clé publique, puis *Tester et enregistrer*.
8. **Sur chaque téléphone** : *Réglages → Notifications → Entrées de stock sur ce téléphone*, et accepte l'autorisation. Le bouton *M'envoyer une notification de test* permet de vérifier.

## Bon à savoir

- **iPhone** : les notifications web ne fonctionnent que si Reflex est installée sur l'écran d'accueil (Safari → Partager → *Sur l'écran d'accueil*), avec iOS 16.4 ou plus récent.
- **Android** : fonctionne directement dans Chrome, que l'appli soit installée ou non.
- La personne qui valide l'entrée ne reçoit pas sa propre notification. Ses autres appareils abonnés, si elle en a, la reçoivent.
- Les abonnements des téléphones désinstallés sont supprimés automatiquement au premier envoi qui échoue.
