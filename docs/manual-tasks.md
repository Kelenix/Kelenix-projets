# Tâches manuelles

> Actions que seul le propriétaire du projet peut réaliser. Tout le reste est automatique
> (voir [deployment.md](deployment.md)).

## Développement local

- [x] Docker et Supabase CLI installés. Garder Docker Desktop démarré avant `pnpm db:start`.

## Mise en ligne (une seule fois)

- [x] Dépôt GitHub créé et code poussé ; secrets et variables enregistrés (`DOMAIN=kelenix.tech`, `VPS_HOST=69.62.116.243`).
- [ ] **Clé SSH de déploiement** : hPanel → VPS → *Impostazioni / Paramètres* → *Chiavi SSH / Clés SSH* → ajouter :

  ```
  ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIBnX6JFj00uGbGXHtikWEFnexICcVgIFvSjvfbeTLQmp github-actions@kelenix-projets
  ```

- [ ] **DNS de kelenix.tech** : hPanel → Domaines → kelenix.tech → DNS, modifier l'enregistrement
  **A `@`** : contenu `69.62.116.243` (au lieu de `2.57.91.91`). Le `CNAME www` existant suit
  automatiquement. Le site actuellement servi sur kelenix.tech ne sera plus accessible.
- [ ] Relancer le pipeline (*Actions → CI / CD → Run workflow*) ou pousser un commit.
- [ ] Première connexion avec le compte propriétaire, puis changement du mot de passe dans « Mon profil ».

## Projets clients : import par l'IA et studio de contenus (facultatif)

Sans ces réglages, tout fonctionne sauf l'import de cahier des charges et le redécoupage par l'IA
(message « pas encore configuré »), et le lien vers le studio reste masqué.

- [ ] **Compte Anthropic** : créer un compte sur console.anthropic.com, ajouter un moyen de paiement
  (quelques centimes par document analysé), puis *API Keys → Create Key*. Conseillé : une limite de
  dépense mensuelle (*Limits*).
- [ ] **Clé en local** : ajouter `ANTHROPIC_API_KEY=…` dans `.env.local` (jamais dans le code ni dans Git).
- [ ] **Clé en production** : GitHub → *Settings → Secrets and variables → Actions* → secret
  `ANTHROPIC_API_KEY`.
- [ ] **Studio de contenus** : même écran, onglet *Variables* → variable `STUDIO_URL` (adresse complète,
  `https://…`) ; en local, `STUDIO_URL=…` dans `.env.local`.
- [ ] Relancer le pipeline pour que la production prenne ces réglages.

## Espace personnel (Life Planner)

- [ ] **Créer le compte** : connecté en administrateur, *Équipe et paramètres → Ajouter un membre* :
  nom complet (le prénom sert de titre à l'agenda), e-mail, mot de passe provisoire, rôle
  **Espace personnel**. Ce type de compte ne se change plus ensuite : en cas d'erreur, retirer le compte
  et le recréer.
- [ ] **Transmettre** l'e-mail et le mot de passe provisoire à la personne ; elle le change dans
  *Réglages → Mon compte* à sa première connexion.
