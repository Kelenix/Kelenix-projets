# État du projet — PROJECT_STATE

> Mis à jour par Claude à la fin de chaque phase / incrément. Toujours lire ce fichier avant d'agir.

## Snapshot

- **Phase courante** : 6, en production (kelenix.tech, déploiement automatique à chaque fusion dans main)
- **Dernière mise à jour** : 2027-01-01
- **Santé** : 🟢 OK, en ligne, tous les tests verts
- **Prochaine action** : fusionner la PR « checklist des tâches importées » (ADR-032), puis réimporter un cahier pour vérifier en ligne.

## Avancement par phase

| Phase | État | Notes |
|-------|------|-------|
| 0 — Cadrage & intake        | ✅ fait | `docs/PLAN.md`, lancement AUTONOME |
| 1 — Définition produit      | ✅ fait | Hypothèses H1–H11 du plan |
| 2 — Planification           | ✅ fait | Incréments Inc-0 à Inc-8 |
| 3 — Architecture & design   | ✅ fait | `docs/architecture.md`, ADR-001 à 008 |
| 4 — Implémentation          | ✅ fait | Toutes les exigences de l'INTAKE |
| 5 — Qualité                 | ✅ fait | Lint, types, 25 tests unitaires, 22 tests RLS, 8 tests e2e, build prod |
| 6 — Mise en production      | 🔄 en cours | Pipeline 8 étapes prêt (préprod + prod testées en local) ; attend clé SSH dans hPanel et DNS A `@` → 69.62.116.243 |
| 7 — Documentation           | ✅ fait | README, architecture, déploiement, tâches manuelles |
| 8 — Maintenance             | ⬜ à faire | |

## Backlog incréments

| ID | Incrément | Exigence liée | Priorité | État |
|----|-----------|---------------|----------|------|
| Inc-0 | Socle Next.js + Supabase local + RLS + CI | §8 | P0 | ✅ |
| Inc-1 | Connexion / déconnexion + shell dashboard | §1, §2, §3 | P0 | ✅ |
| Inc-2 | Clients | §6 | P0 | ✅ |
| Inc-3 | Projets | §4 | P0 | ✅ |
| Inc-4 | Tâches (Kanban, liste, détail) | §5 | P0 | ✅ |
| Inc-5 | Vue d'ensemble, Mes tâches, recherche, création contextuelle | §3, §5 | P0 | ✅ |
| Inc-6 | Équipe & paramètres, rôles, profil | §6 | P0 | ✅ |
| Inc-7 | Qualité : e2e parcours complet, a11y, revue | §7, §8 | P0 | ✅ |
| Inc-8 | Livraison : README, env, docs, déploiement | §8 | P1 | ✅ (déploiement réel : tâche manuelle) |
| Inc-9 | Projets clients : argent du client, phases, import et redécoupage par l'IA | ADR-029 | P0 | ✅ (clé API : tâche manuelle) |
| Inc-10 | Projets 2027 : projets personnels de l'année, temps prévu, case « réalisé » | ADR-036 | P1 | ✅ |
| Inc-11 | Espace personnel (Life Planner), lot 1 : type de compte, cloisonnement, thème, Aujourd'hui, tâches, rituel de 15 min, habitudes, réglages | ADR-037 | P0 | ✅ code ; tests RLS et e2e vérifiés par la CI (Docker absent du poste) |
| Inc-12 | Espace personnel, lot 2 : calendrier (jour, semaine, mois, année, séries, conflits), ma semaine, objectifs et étapes par trimestre, tableau de bord, bilan de la semaine | ADR-037 | P0 | ✅ code ; e2e vérifié par la CI |
| Inc-13 | Espace personnel, lot 3 : université et examens (moyenne pondérée, mention 30L, échéances reportées au calendrier), révisions (minuteur, entraînement question par question, carnet d'erreurs), data science et portfolio, carrière et candidatures | ADR-037 | P0 | ✅ code ; e2e vérifié par la CI |
| Inc-14 | Espace personnel, lot 4 : budget mensuel et épargne (prévu / réalisé, plafonds, charges récurrentes), clients, commandes et encaissements (report unique vers le budget), contenu et partenariats, messages et relances | ADR-037 | P0 | ✅ code ; e2e vérifié par la CI |
| Inc-15 | Espace personnel, lot 5 : repas et liste de courses (regroupée, stock déduit, report unique vers le budget), vie spirituelle, vie personnelle, journal avec recherche, sauvegarde JSON et restauration (aperçu, confirmation, copie de secours), rubriques masquables et réordonnables, textes privés masqués sur l'accueil | ADR-037 | P0 | ✅ code ; e2e vérifié par la CI |
| Inc-16 | Menus : déconnexion en haut à droite, menu de l'agenda repliable ; « Aujourd'hui », « Calendrier » et « Mes révisions » dans l'espace Kelenix (administrateurs, thème Kelenix) | ADR-038 | P1 | ✅ code ; base et e2e vérifiés par la CI |

## Limites connues (V1)

- Synchronisation entre utilisateurs en 4 s au plus (pas de temps réel instantané, ADR-022).
- Pas de réinitialisation de mot de passe par e-mail (pas de SMTP) : un propriétaire peut retirer puis recréer un membre.
- Le temps de travail d'un projet est visible de tous ses membres ; seules les pauses et les rapports d'équipe sont restreints (ADR-018).
- Pas de réordonnancement des tâches à l'intérieur d'une colonne (tri par échéance puis priorité).
- Import par l'IA : nécessite `ANTHROPIC_API_KEY` (tâche manuelle) ; le temps d'analyse dépend de l'API (une à deux minutes en général).

## Décisions ouvertes / questions à l'utilisateur

- (aucune — H1 et H2 appliquées)

## Blocages

- (aucun)

## Tâches manuelles utilisateur en attente

- voir `docs/manual-tasks.md`

## Journal de session

- 2026-12-10 : Dépenses, case « payée » sur chaque ligne (ADR-035) : ligne teintée en vert, description et montant barrés, nombre de dépenses payées dans le résumé ; les récurrentes confirmées sont payées d'office. Repère visuel seul, aucun calcul modifié.
- 2026-12-09 : « Économisé » = tout ce qui n'a pas été dépensé, Croissance et Stabilité comprises (ADR-034) ; versements d'épargne et investissements restent économisés. Total des dépenses du mois en bandeau bleu.
- 2026-12-09 : DOMPurify 3.4.17 → 3.5.1, tiré par jsPDF (2 avis de sécurité corrigés, ADR-033) ; `pnpm audit --prod` sans vulnérabilité hors exception ADR-030. Types et 101 tests verts.
- 2026-12-09 : Finances, ligne « Total des dépenses » en bas de la liste du mois, qui suit le filtre par type (« Total Essentiels »…). Lint, types et tests verts, rendu vérifié sur base locale.
- 2026-12-03 : Checklist des tâches importées (ADR-032). L'IA propose 2 à 5 étapes par tâche, cochées si le document les dit faites ; elles s'affichent sur les cartes et en « Checklist : 1/3 » dans l'onglet Tâches. Lint, types, 101 tests unitaires, 107 tests RLS et 21 tests Playwright (ordinateur et mobile) verts.
- 2026-12-03 : Import complet du cahier des charges (ADR-031). Les tâches importées ou ajoutées reviennent à leur auteur (« Mes tâches »), bouton « Affecter » sur chaque tâche sans personne ; l'IA reprend le client (raison sociale, e-mail, téléphone), les dates, la devise, le budget, l'échéancier, les paiements reçus et les conditions en notes internes ; plus aucun tiret cadratin dans l'interface ni dans les textes de l'IA. Lint, types, 101 tests unitaires, 106 tests RLS et 21 tests Playwright (ordinateur et mobile) verts sur base locale réinitialisée.
- 2026-12-03 — « Projets clients » (ADR-029) : budget et devise, échéancier et paiements, notes enregistrées automatiquement, phases et tâches estimées, indicateurs (actifs, encaissé, reste à encaisser, à surveiller), récapitulatif pour le client, import d'un cahier des charges et redécoupage par l'IA (Claude Opus 5.5, route serveur). Liste ou fiche en pleine largeur, sans espace vide ; titre de l'en-tête qui ne disparaît plus. Lint, types, 101 tests unitaires, 99 tests RLS, build et 21 tests Playwright (desktop + mobile) verts sur base locale réinitialisée. En attente : clé `ANTHROPIC_API_KEY` (tâche manuelle) et mise en ligne.
- 2026-12-02 — Épargne visible (ADR-028, option 1 choisie par l'utilisateur) : « Économisé » par enveloppe et par mois, total et taux, graphique sur 12 mois, colonne dans l'historique ; le budget Stabilité compte dans le fonds d'urgence dès réception du revenu (sans double comptage), le budget Croissance non investi est « à investir ». Lint, types, tests, build et e2e finances verts.
- 2026-12-02 — Outillage de développement : cross-spawn 7.1.2, typescript-eslint 8.73.0, shadcn 4.23.1 (ADR-027) ; `pnpm audit` sans vulnérabilité.
- 2026-12-02 — Next.js et eslint-config-next 16.4.4 → 16.4.5 (7 avis de sécurité corrigés, ADR-026) ; lint, types, tests et build verts.
- 2026-12-02 — Finances simplifiées (ADR-025) : répartition enregistrée en un clic pour tous les mois / à partir d'un mois / un seul mois, toujours appliquée au mois affiché ; 6 onglets dans l'ordre d'usage ; ajout de revenu et de dépense à un seul endroit ; légende des 4 types de dépense ; dépenses Stabilité et Croissance reprises dans l'épargne et les investissements.
- 2026-11-05 — Calendrier des tâches, tags, absences et jours fériés, sessions oubliées, validation et facturation des heures, journal d'audit.
- 2026-11-04 — Pause en cours et son motif visibles de tous les membres du projet (historique des pauses toujours restreint).
- 2026-11-04 — Synchronisation entre navigateurs (4 s, sans actualiser) ; chronomètre des cartes : compteur du jour remis à zéro à minuit.
- 2026-11-04 — Espace financier personnel (administrateurs) : revenus variables, répartition personnalisable et historisée, dépenses ponctuelles et récurrentes, fonds d'urgence, investissements, reports, objectifs, alertes, prévisions, historique 12 mois avec exports, 7 graphiques ; mode sombre pour tout le site.
- 2026-11-04 — Rapports : heures (quotidien / hebdomadaire / mensuel), par projet, tâche, collaborateur, pauses par motif, estimé vs réel ; filtres période / collaborateur / projet / tâche / statut ; exports Excel, CSV et PDF.
- 2026-11-04 — Suivi des projets : budget d'heures avec alerte (80 % / dépassement), compteurs par statut de projet, tâches terminées / en cours / en retard par projet, jalons, charge de travail et tâches en dépassement dans les statistiques.
- 2026-11-03 — Cartes : actions directes sans ouvrir la tâche (statut, priorité, échéance, affectés, checklist, blocage, suppression), aussi en vue liste.
- 2026-11-03 — Collaborateurs : rôles administrateur / chef de projet (par projet) / collaborateur, plusieurs collaborateurs par tâche avec temps estimé, estimé vs réel, équipe en ce moment, accès aux rapports, pauses visibles selon le rôle.
- 2026-11-03 — Pauses : motif, nombre de pauses, pauses par jour, historique filtré, détection des pauses anormalement longues.
- 2026-11-03 — Temps : vues jour/semaine/mois/année, totaux tâche et projet, historique des sessions, heures oubliées, corrections justifiées et tracées, description du travail.
- 2026-11-03 — Feuille de temps quotidienne (projet, tâche, équipe) et pauses mesurées (Pause / Reprendre / Terminer) ; site en ligne sur https://kelenix.tech.
- 2026-11-03 — Pipeline en 8 étapes (préproduction temporaire testée puis production), image unique, publication via le nginx existant du VPS sans toucher aux autres services ; domaine kelenix.tech.
- 2026-11-02 — Audit de sécurité (historique non falsifiable, route admin bloquée, en-têtes, dépendances), pile Docker de production testée en local, CI/CD GitHub Actions vers VPS.
- 2026-11-02 — Jeu de démo complet (`seed-demo.sql`) et données de volume (120 projets, `seed-volume.sql`) ; listes paginées et affichées par paquets ; contenu pleine largeur.
- 2026-11-02 — Statut « Reprogrammé », colonnes colorées, nom « Kelenix Projets », chronomètre par intervenant (temps visible sur les cartes et dans les statistiques), membres affichés sur les cartes projet.
- 2026-11-02 — Évolutions demandées : logo, checklist cochable depuis les cartes, section Statistiques (graphiques dynamiques + stats par membre, migration `completed_at`).
- 2026-11-02 — Implémentation complète V1 ; parcours INTAKE §8 vérifié par Playwright (desktop + mobile) sur base réinitialisée.
- 2026-11-02 — Initialisation : lecture INTAKE, reformulation, plan de réalisation (`docs/PLAN.md`).
