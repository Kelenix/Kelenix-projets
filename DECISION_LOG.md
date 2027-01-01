# Journal de décisions (DECISION_LOG)

> ADR léger. Chaque décision structurante prise en autonomie : contexte → décision →
> alternatives écartées → conséquences. Le plus récent en haut.

---

## ADR-038 : « Aujourd'hui » et « Calendrier » dans l'espace Kelenix

- **Date** : 2027-01-01
- **Statut** : Accepté
- **Décideur** : l'utilisateur (« dans ma sidebar personnelle, tu ajoutes un bouton aujourd'hui, comme dans celui de Paola, et un bouton calendrier, avec les mêmes informations, sur le thème Kelenix »), mis en œuvre par Claude
- **Contexte** : L'administrateur veut, dans son propre espace, l'accueil du jour et le calendrier de l'agenda personnel.
- **Décision** :
  - **Mêmes écrans, pas de copie** : les rubriques réutilisent `TodayPage` et `CalendarPage` de l'agenda (`dashboard/my-planner.tsx`). L'accueil reçoit la liste des rubriques disponibles et n'affiche pas ce qui renvoie aux autres (habitudes, relances, budget, journal).
  - **Données** : même table `planner_items`, ouverte aux administrateurs en plus des comptes personnels, toujours limitée aux lignes de la personne connectée (`20270103100000_planner_owner.sql`). Un administrateur ne lit pas l'agenda d'un compte personnel, ni l'inverse ; les collaborateurs n'ont pas d'agenda.
  - **Accès** : rubriques réservées aux administrateurs, comme « Finances » et « Projets 2027 ».
  - **Thème** : `:root:has(.kelenix-planner)` redéfinit les repères de couleur de l'agenda à partir du thème Kelenix (clair et sombre) et remet la police de Kelenix.
- **Alternatives écartées** : recopier les écrans (deux versions à maintenir) ; une table séparée (mêmes données, mêmes règles) ; ouvrir l'agenda à tous les collaborateurs (non demandé).
- **Conséquences** : l'agenda de l'administrateur et celui d'un compte personnel partagent le code ; une évolution de l'accueil ou du calendrier vaut pour les deux.
- **Impact** : fonctionnel, sécurité

---

## ADR-037 : Comptes « Espace personnel » et agenda personnel (Life Planner)

- **Date** : 2027-01-01
- **Statut** : Accepté
- **Décideur** : l'utilisateur (« créer un autre utilisateur, avec son e-mail et son mot de passe, qui arrive sur sa propre interface et n'a pas le droit de voir la mienne » ; cahier des charges « Paola's Life Planner 2027 »), mis en œuvre par Claude
- **Contexte** : Une seconde personne doit utiliser le même site pour son agenda personnel (tâches, habitudes, études, budget, journal…), sans rien voir de Kelenix, et sans que l'équipe voie ses données.
- **Décision** :
  - **Type de compte** : troisième valeur `personal` de `app_role` (« Espace personnel »), créée par l'administrateur depuis « Équipe et paramètres ». Même page de connexion ; `page.tsx` sert l'agenda (`<Planner>`) à ce type de compte et le tableau de bord aux autres.
  - **Cloisonnement dans la base** : politique RLS *restrictive* `<table>_not_personal` sur toutes les tables de Kelenix (un compte personnel n'y lit et n'y écrit rien) ; sur `profiles`, un compte personnel ne voit que le sien, et seuls les administrateurs voient les comptes personnels. Un compte personnel ne peut pas être rattaché à un projet (trigger) et ne change jamais de type (trigger) : les fonctions `security definer` de Kelenix, protégées par l'appartenance à un projet ou le rôle administrateur, lui restent donc fermées.
  - **Données de l'agenda** : une seule table `planner_items (id, user_id, kind, data jsonb)`, privée à sa propriétaire (RLS `user_id = auth.uid()` et compte personnel) ; personne d'autre n'y accède dans l'application, administrateur compris. Chaque rubrique est un `kind` ; les champs sont validés par l'application. L'agenda est chargé une fois, affiché aussitôt modifié, enregistré après chaque modification (état « Enregistré » visible).
  - **Interface** : thème propre (fond ivoire, titres prune, rose poudré, vert sauge, lilas, jaune doux), toujours clair, activé par `:root:has(.planner)` ; pages en pleine largeur ; menu fixe à gauche sur ordinateur, repliable sur téléphone. Dates en jj/mm/aaaa, semaine du lundi au dimanche, jour courant calculé pour Europe/Rome.
- **Alternatives écartées** : une seconde application (« pas besoin d'une autre application », double déploiement) ; une table par rubrique (une quarantaine de tables et de politiques pour un seul compte, migration à chaque évolution du cahier des charges, export et restauration complets plus lourds) ; filtrer l'accès seulement dans l'interface (la base resterait lisible par l'API) ; enregistrer dans le navigateur (perdu d'un appareil à l'autre).
- **Conséquences** : toute nouvelle table de Kelenix doit recevoir la politique `…_not_personal`. Les calculs de l'agenda se font côté navigateur sur des données que la base ne contrôle pas champ par champ (taille et type d'élément seulement). « Privé » vaut dans l'application : la personne qui administre le serveur garde un accès technique à la base. Rappels visibles dans l'application seulement (pas de notifications). Livraison en cinq lots ; migrations `20270102100000_role_personal.sql` (valeur d'énumération, seule dans sa transaction) et `20270102100100_planner.sql`.
- **Impact** : fonctionnel, sécurité

---

## ADR-036 : Espace « Projets 2027 » (projets personnels de l'année)

- **Date** : 2027-01-01
- **Statut** : Accepté
- **Décideur** : l'utilisateur (« un espace appelé projet 2027 dans la sidebar, avec la liste des projets que je compte réaliser, de quoi les cocher une fois réalisés, et le temps à mettre pour chacun »), mis en œuvre par Claude
- **Contexte** : Les « Projets clients » suivent le travail facturé. Rien ne permettait de noter ses propres projets de l'année et de voir lesquels sont réalisés.
- **Décision** : nouvelle entrée « Projets 2027 » dans la barre latérale, sous Finances. Table `personal_projects` (année, nom, temps prévu = nombre + unité heures / jours / semaines / mois, note, `done_at`). Chaque projet a une case « réalisé » (réponse immédiate, date de réalisation affichée), un compteur « x / y réalisés » avec barre d'avancement ; les projets réalisés passent en fin de liste. Même règle d'accès que les Finances (`is_finance_user`) : réservé aux administrateurs, chaque ligne n'est visible que de son propriétaire.
- **Alternatives écartées** : réutiliser les projets clients avec un client fictif (mélange le personnel et le facturé, visible de l'équipe) ; temps prévu en texte libre (illisible, non contrôlable) ; espace ouvert aux collaborateurs (demandé « dans la partie réservée », comme les Finances).
- **Conséquences** : l'année est une colonne ; l'espace affiche 2027 (`PROJECTS_YEAR`). Passer à une autre année ne demandera pas de migration. Migration `20270101100000_personal_projects.sql`.
- **Impact** : fonctionnel

---

## ADR-035 : Dépense marquée « payée »

- **Date** : 2026-12-10
- **Statut** : Accepté
- **Décideur** : l'utilisateur (« pouvoir barrer ce qui est déjà payé, ou changer la couleur de toute la ligne »), mis en œuvre par Claude
- **Contexte** : Les dépenses du mois sont souvent saisies d'avance (loyer, factures) ; rien ne distinguait celles déjà réglées.
- **Décision** : colonne `fin_expenses.paid` (booléen, faux par défaut, couverte par la RLS existante de la table). Case à cocher en tête de chaque ligne ; une dépense payée a sa ligne teintée en vert, description et montant barrés ; le nombre de dépenses payées s'ajoute au résumé de la liste. La case répond aussitôt (mise à jour optimiste, rétablie si l'enregistrement échoue), sans message. Une dépense récurrente confirmée est enregistrée payée, puisqu'on la confirme quand elle est débitée. Simple repère visuel : aucun calcul (budgets, économisé, fonds d'urgence) n'en dépend.
- **Alternatives écartées** : date de paiement (plus de saisie pour un simple repère) ; marquer d'office payées les dépenses passées (toutes seraient barrées, la liste perdrait son intérêt) ; mémoriser l'état dans le navigateur seulement (perdu d'un appareil à l'autre).
- **Conséquences** : les dépenses existantes apparaissent non payées jusqu'à ce qu'on les coche. Migration `20261210100000_expense_paid.sql`.
- **Impact** : fonctionnel

---

## ADR-034 : « Économisé » = tout ce qui n'a pas été dépensé

- **Date** : 2026-12-09
- **Statut** : Accepté (remplace le calcul de l'économisé d'ADR-028)
- **Décideur** : l'utilisateur (« ce qui est dépensé en croissance est une dépense, même si c'est un investissement ; le montant économisé est tout ce que je n'ai pas touché »), mis en œuvre par Claude
- **Contexte** : En décembre 2026, l'écran affichait 483 € économisés pour 1 264 € de revenus et 921 € de dépenses. ADR-028 comptait les budgets Stabilité et Croissance en entier, donc les 140 € dépensés en Croissance étaient comptés comme épargne. L'utilisateur attendait 343 €.
- **Décision** : `monthSavings` = pour chaque enveloppe, budget moins dépenses saisies, Croissance et Stabilité comprises. Total = budgets du mois − toutes les dépenses (revenus − dépenses sans report). Les versements sur le fonds d'urgence et les achats d'investissements (onglet Épargne et investissements) ne sont pas des dépenses : ils restent comptés comme économisés. Nouveau champ `spent` (dépenses seules, par enveloppe) dans `MonthSummary` ; `consumed` est inchangé. La note « dont X € à investir » ne s'affiche que s'il y a eu un investissement réel ce mois-ci.
- **Alternatives écartées** : garder ADR-028 en expliquant l'écart à l'écran (refusé par l'utilisateur) ; déduire aussi versements et investissements (de l'argent mis de côté n'est pas dépensé).
- **Conséquences** : effet rétroactif sur l'économisé des mois passés (cartes, graphique 12 mois, historique, export). Fonds d'urgence, sommes investies et « à investir » sont inchangés : une dépense Stabilité ou Croissance y compte toujours (ADR-025). Aucune migration.
- **Impact** : fonctionnel + financier (décision de l'utilisateur)

---

## ADR-033 : Avis de sécurité sur DOMPurify, tiré par jsPDF

- **Date** : 2026-12-09
- **Statut** : Accepté
- **Décideur** : Claude (correctif de sécurité sans impact fonctionnel)
- **Contexte** : `pnpm audit --prod` (étape bloquante de la CI) signale deux nouveaux avis sur `dompurify` 3.4.17, tiré par `jspdf` 4.2.1 (exports PDF) : GHSA-hrxw-jjj6-2g2j (élevé) et GHSA-qm7q-q8h9-jg8q (moyen), contournements de `SAFE_FOR_TEMPLATES`. La CI du commit 03ac899 a échoué sur cette étape, ce qui a bloqué le déploiement.
- **Décision** : `dompurify` 3.4.17 → 3.5.1, version comprise dans la plage déclarée par jsPDF (`^3.3.1`). `package.json` inchangé, lockfile limité à ce paquet, aucun override.
- **Alternatives écartées** : `pnpm update dompurify` (montait aussi `rolldown` et ajoutait une version bêta de `@emnapi`, hors sujet) ; override permanent ; ignorer les avis (un correctif existe).
- **Conséquences** : aucun changement fonctionnel attendu (même version majeure).
- **Impact** : sécurité

---

## ADR-032 : Checklist de chaque tâche importée

- **Date** : 2026-12-03
- **Statut** : Accepté (complète ADR-031)
- **Décideur** : l'utilisateur (« pourquoi il n'y a pas de checklist ? »), mis en œuvre par Claude
- **Contexte** : L'import créait des tâches sans checklist. Une tâche donnée « en cours (60 %) » par le document n'avait donc aucun moyen de montrer ce qui reste à faire.
- **Décision** : l'IA propose pour chaque tâche une checklist de 2 à 5 étapes concrètes, cochées seulement si le document les dit faites. `apply_project_plan` (nouvelle migration, l'ancienne étant déjà en production) les enregistre dans `task_checklist_items` (20 au plus, étapes vides ignorées), espacées d'une milliseconde pour garder l'ordre du document, la liste étant triée par date de création. L'onglet Tâches d'un projet affiche « Checklist : 1/3 » sous chaque tâche qui en a une.
- **Alternatives écartées** : colonne `position` sur la checklist (migration de la table et de toutes ses lectures, pour un tri déjà assuré par la date) ; déduire l'état de la tâche de sa checklist (le document fait foi).
- **Conséquences** : les projets déjà importés n'ont pas de checklist (document non conservé) ; réimporter pour en profiter.
- **Impact** : fonctionnel

---

## ADR-031 : Import complet du cahier des charges, tâches affectées, sans tiret cadratin

- **Date** : 2026-12-03
- **Statut** : Accepté (complète ADR-029)
- **Décideur** : l'utilisateur (« Oui, affecte-les-moi », retours sur l'import du cahier « Jardin du Wouri »), mis en œuvre par Claude
- **Contexte** : Après un import, les tâches n'avaient personne : elles n'apparaissaient pas dans « Mes tâches » et l'onglet Tâches n'offrait pas de bouton pour les affecter. Le client, ses coordonnées, les dates, le budget, l'échéancier, le paiement déjà reçu et les conditions (moyens de paiement acceptés) figuraient dans le document mais n'étaient pas repris. L'IA écrivait des tirets cadratins, que l'utilisateur refuse partout.
- **Décision** :
  - Les tâches importées, redécoupées ou ajoutées dans une phase sont affectées à leur auteur s'il est membre du projet. Une tâche sans personne affiche un bouton « Affecter ». Rattrapage des tâches créées depuis le 3 décembre 2026.
  - La sortie structurée de l'IA comprend le client (raison sociale de préférence), son e-mail et son téléphone, les dates, la devise, le budget, l'échéancier, les paiements reçus et des notes internes. `apply_project_plan` les enregistre sans jamais écraser ce qui est déjà saisi ; les valeurs illisibles (date impossible, e-mail invalide) sont ignorées au lieu de faire échouer l'import. L'argent et les notes ne sont écrits que pour un administrateur, comme le veut la RLS.
  - Pas de tiret cadratin ni demi-cadratin : consigne à l'IA, filet côté serveur (« A, B »), textes de l'interface revus, nettoyage des projets déjà importés.
- **Alternatives écartées** : demander le client dans le formulaire d'import (l'utilisateur veut que l'IA le trouve) ; ré-extraire l'argent des projets déjà importés (le document n'est pas conservé).
- **Conséquences** : un projet déjà importé garde ses données client et financières telles quelles ; pour en profiter, réimporter le document.
- **Impact** : fonctionnel

---

## ADR-030 — Avis sans correctif dans une dépendance du SDK Anthropic

- **Date** : 2026-12-03
- **Statut** : Accepté (complète ADR-029)
- **Décideur** : l'utilisateur (« Oui, ignore-le »), mis en œuvre par Claude
- **Contexte** : Le SDK `@anthropic-ai/sdk` (ADR-029, déjà en dernière version 1.16.0) dépend de `standardwebhooks`, qui tire `@stablelib/ed25519` 1.0.3. `pnpm audit --prod` (étape bloquante de la CI) y signale GHSA-x3ff-w252-2g7j (moyen : signature Ed25519 malléable). Aucune version corrigée n'existe. Dans le SDK, ce paquet ne sert qu'à vérifier les webhooks entrants (`resources/beta/webhooks`) ; l'application n'utilise aucun webhook.
- **Décision** : ignorer cet avis, et lui seul, dans `pnpm-workspace.yaml` (`auditConfig.ignoreGhsas`). L'audit reste bloquant pour toute autre vulnérabilité.
- **Alternatives écartées** : abaisser le seuil de l'audit (`--audit-level high`, masquerait d'autres avis) ; appeler l'API sans le SDK (plus de code, perte du repli automatique et de la validation des sorties) ; `overrides` vers un paquet inexistant ou modifié.
- **Conséquences** : à réexaminer si l'application reçoit un jour des webhooks d'Anthropic, ou dès qu'une version corrigée paraît (retirer alors l'exception).
- **Impact** : sécurité (décision de l'utilisateur)

---

## ADR-029 — « Projets clients » : un seul module projet, argent du client et import par l'IA

- **Date** : 2026-12-03
- **Statut** : Accepté (remplace ADR-003)
- **Décideur** : l'utilisateur (cahier « Projets clients », fournisseur d'IA : Claude Opus 5.5), mis en œuvre par Claude
- **Contexte** : Le module Projets suivait l'équipe (Kanban, heures, jalons) mais rien de l'argent du client ni du découpage d'un cahier des charges. Le cahier demande un module « Projets clients » : budget et devise, échéancier et paiements, notes, indicateurs, import d'un document par l'IA, redécoupage, récapitulatif pour le client. Contrainte : adapter l'existant, sans doublon, chaque bouton à un seul endroit.
- **Décision** :
  - **Un seul module** : la section « Projets » devient « Projets clients ». Sans projet ouvert, la liste occupe toute la largeur en grille de cartes ; un projet ouvert, sa fiche prend toute la largeur (bouton « Tous les projets » pour revenir, filtre et recherche conservés). Pas d'espace vide, et le Kanban garde la place de ses cinq colonnes (côte à côte, la fiche n'avait que ~590 px à 1280 px). La fiche a quatre onglets : Tâches (par phase, ajout direct), Paiements, Notes, Suivi (Kanban/liste/calendrier, jalons, temps, membres : l'ancien écran projet). `projects.tsx` et `project-workspace.tsx` sont supprimés.
  - **Statut** : l'archivage (`archived_at`) disparaît au profit d'un statut « Clos » (`closed` : livré et soldé). Statuts : Devis envoyé, En cours, En pause, Livré, Clos. La liste filtre Actifs (devis envoyé, en cours, en pause) | Tous | Livrés | Avec un reste à payer (en cours, en pause, livré). Suppression définitive possible (propriétaire, confirmation). Remplace ADR-003.
  - **Argent du client à part** : tables `project_billing` (devise, budget en centimes, notes), `project_installments`, `project_payments`, `project_phases` ; RLS réservée aux administrateurs pour l'argent et les notes, phases visibles des membres du projet. Aucun lien avec les Finances personnelles.
  - **Import par l'IA** : route serveur `POST /api/import-plan` (propriétaire seulement, 20 Mo, PDF/.docx/texte/photo). Claude Opus 5.5 (`claude-opus-5-5`, effort moyen) avec sortie structurée validée par Zod (`planSchema`) et repli automatique côté serveur (`fallbacks: "default"`) en cas d'indisponibilité. Le prompt du cahier est repris mot pour mot. Les .docx sont convertis en texte sur le serveur (`fflate`) en gardant surlignage, trame de cellule, couleur et barré, pour appliquer le « code couleur » mémorisé ; les photos sont réduites à 2000 px dans le navigateur. Le plan est enregistré en une transaction (`apply_project_plan`), confirmation avant de remplacer des tâches existantes.
  - **Configuration lue à l'exécution** : `ANTHROPIC_API_KEY` (serveur uniquement) et `STUDIO_URL` sont lues par le serveur au démarrage du conteneur, pas au build : la même image sert la préproduction et la production. Sans clé, l'import répond « pas encore configuré » ; sans adresse, le lien vers le studio est masqué.
- **Alternatives écartées** : un nouveau module « Clients » à côté de « Projets » (doublon d'écrans et de boutons) ; montants dans la table `projects` (lisibles par les collaborateurs, la RLS est par ligne) ; conversion .docx par une bibliothèque complète type mammoth (perd les couleurs, plus lourde) ; appel de l'API depuis le navigateur (clé exposée) ; `NEXT_PUBLIC_STUDIO_URL` (figée dans l'image au build).
- **Conséquences** : coût d'API par import (quelques centimes par document) ; un projet archivé passe « Clos » à la migration (colonne `archived_at` supprimée). L'ancien filtre « Archivés » et les boutons Clôturer/Archiver disparaissent.
- **Impact** : fonctionnel majeur + coût d'API (décisions de l'utilisateur)

---

## ADR-028 — Le budget non dépensé est de l'épargne, visible chaque mois

- **Date** : 2026-12-02
- **Statut** : Accepté (modifie ADR-021 et ADR-025) ; calcul de l'économisé remplacé par ADR-034
- **Décideur** : l'utilisateur (option 1 sur 3 proposées), mis en œuvre par Claude
- **Contexte** : En décembre 2026, l'enveloppe Stabilité affichait « reste 200,00 € » mais le fonds d'urgence restait à 0 € : il ne comptait que les versements, retraits et dépenses Stabilité, jamais le budget non dépensé. Aucun écran ne montrait ce qui était économisé chaque mois. Demande : « si en un mois je ne dépense pas complètement le budget alloué à une catégorie, je dois pouvoir le voir de façon claire […] pour ajuster mes dépenses ».
- **Décision** :
  - **Économisé du mois** (`monthSavings`) = tout ce qui n'est pas consommé : budgets Stabilité et Croissance en entier, plus le reste des budgets Essentiels et Récompense (négatif en cas de dépassement). Total = budgets du mois − dépenses Essentiels et Récompense ; taux = total / revenus reçus. Le mois en cours est affiché « à date ».
  - **Stabilité** : le budget est compté dans le fonds d'urgence dès réception du revenu (on y puise par un retrait). Les versements et dépenses Stabilité puisent d'abord dans le budget pas encore versé, cumulé de mois en mois (`unspentBudgets`), pour qu'un versement de rattrapage ne compte pas deux fois ; seul l'excédent s'ajoute.
  - **Croissance** : le budget non investi est « à investir » (même cumul), jamais compté dans les sommes investies ni dans le calcul des gains.
  - **Essentiels et Récompense** : le reste est de l'épargne libre ; chaque mois repart sur sa répartition, pas de report automatique. Le report et les transferts manuels (onglet Répartition) restent possibles ; un transfert vers Stabilité rejoint donc le fonds d'urgence.
  - **Affichage** : sur chaque enveloppe (Vue d'ensemble, Dépenses), « Économisé » et sa destination, puis le total et le taux du mois ; carte « Économisé » (remplace « Reste disponible ») et graphique « Économisé sur 12 mois » par enveloppe, dépassements sous zéro ; colonne « Économisé » dans l'historique et l'export (remplace « Mis de côté » et « Solde disponible ») ; ligne « Budget Stabilité pas encore versé » dans les mouvements du fonds d'urgence ; carte « À investir » (Croissance).
- **Alternatives écartées** : tout automatique avec report des restes Essentiels et Récompense sur le mois suivant (budgets qui gonflent, lecture moins nette de l'épargne) ; affichage seul sans alimenter le fonds d'urgence (le fonds restait à 0 € tant qu'aucun versement n'était saisi) ; compter le budget Croissance dans les sommes investies (fausserait les gains) ; additionner chaque mois le reste Stabilité au fonds sans cumul (double comptage d'un versement de rattrapage).
- **Conséquences** : effet rétroactif : le budget Stabilité des mois passés non versé s'ajoute aussitôt au fonds d'urgence (et aux objectifs qui lui sont liés) ; le budget Croissance non investi apparaît « à investir ». Aucune migration : tout est calculé à partir des opérations existantes.
- **Impact** : fonctionnel + financier (décision de l'utilisateur)

---

## ADR-027 — Avis de sécurité de l'outillage de développement

- **Date** : 2026-12-02
- **Statut** : Accepté (complète ADR-026)
- **Décideur** : Claude, à la demande de l'utilisateur (rôle : security-engineer)
- **Contexte** : Après ADR-026, `pnpm audit` signalait encore `cross-spawn` 7.0.6 (critique, GHSA-ghv9-86vm-4v8m, via `eslint` et `execa`) et `minimatch` 10.2.6 (GHSA-g3hv-75wg-m249, GHSA-c859-jr93-m5j4, via typescript-eslint et `shadcn` → `ts-morph`). Uniquement des outils de développement, absents de l'image de production.
- **Décision** : plus petites versions corrigées, toutes dans les plages déjà déclarées : `cross-spawn` 7.1.2 ; typescript-eslint 8.72.1 → **8.73.0** (passe à minimatch 11) ; `shadcn` 4.23.0 → **4.23.1** (`ts-morph` 28, donc `@ts-morph/common` 0.29.1 avec minimatch 11). `package.json` inchangé ; le lockfile ne touche que ces paquets. Méthode : `overrides` temporaires le temps d'un `pnpm install`, puis retirés (aucun override permanent).
- **Alternatives écartées** : `pnpm update <paquet>` (remonte aussi rolldown, postcss…) ; `overrides` permanents dans `pnpm-workspace.yaml` (bloqueraient les futures mises à jour).
- **Conséquences** : `pnpm audit` : aucune vulnérabilité connue. `shadcn/tailwind.css` (importé par `globals.css`) est identique entre 4.23.0 et 4.23.1.
- **Impact** : sécurité (outillage)

---

## ADR-026 — Next.js 16.4.4 → 16.4.5 (correctifs de sécurité)

- **Date** : 2026-12-02
- **Statut** : Accepté
- **Décideur** : Claude (rôles : security-engineer, devops-engineer)
- **Contexte** : `next build` s'arrêtait avec `SecurityFatalError` et le serveur de dev signalait 16.4.4 comme vulnérable. 16.4.4 est concerné par 7 avis « moderate » publiés le 2026-11-03 (GHSA-mfr8-8qww-v76h, -vc7v-qv4w-wrv8, -vvgp-ww4w-46vf, -rhh4-g77r-r9qj, -pc58-hwjq-p385, -7qx7-33qx-rqx2, -f3mh-rxg3-f5g2), tous corrigés en 16.4.5.
- **Décision** : `next` et `eslint-config-next` épinglés en **16.4.5**, la release de sécurité. Lockfile limité aux paquets Next.js (`next`, `eslint-config-next`, `@next/env`, `@next/eslint-plugin-next`, `@next/swc-*`) : les autres dépendances gardent leur version verrouillée.
- **Alternatives écartées** : 16.4.6 (backport sans correctif de sécurité, qui change le comportement : compression automatique des réponses des route handlers) ; `pnpm up` seul (il remontait aussi sharp, typescript-eslint, rolldown, Babel…).
- **Conséquences** : `pnpm audit` ne signale plus rien sur `next`. Restent des avis sur l'outillage de développement (`cross-spawn` via `eslint`, `minimatch` via `eslint-config-next`), absents de l'image de production, traités dans ADR-027.
- **Impact** : sécurité

---

## ADR-025 — Finances simplifiées : une répartition qui s'applique partout, saisie unique, légende des types

- **Date** : 2026-12-02
- **Statut** : Accepté (modifie ADR-021)
- **Décideur** : Claude, à la demande de l'utilisateur (« trop complexe », « quand je modifie les répartitions, rien ne se met à jour »)
- **Contexte** : Trois causes au « rien ne se met à jour » : (1) une répartition « ce mois uniquement » masquait toute règle « à partir de » enregistrée ensuite, y compris « Restaurer la répartition par défaut » ; (2) une règle « à partir de » ne touchait jamais les mois précédents, et une règle plus récente l'emportait sur une plus ancienne ; (3) des pourcentages modifiés puis abandonnés en changeant d'onglet étaient perdus sans avertissement. S'y ajoutaient 9 onglets, des boutons d'ajout en double (en-tête de panneau + état vide) et 4 boutons pour enregistrer une répartition.
- **Décision** :
  - **Répartition** : un seul bouton « Enregistrer la répartition » et un choix « S'applique à » : **Tous les mois** (par défaut), **À partir de ce mois**, **Ce mois uniquement**. Enregistrer supprime les règles remplacées (`replacedRules`, testée) : « tous les mois » remplace toutes les autres (stockée comme règle « à partir de » au mois `1900-01-01`, sans migration) ; « à partir de » remplace les règles suivantes et l'exception du mois. Le mois affiché prend donc toujours la nouvelle répartition. Mention « Modifications non enregistrées » tant que les champs diffèrent de la règle en vigueur.
  - **Navigation** : 6 onglets dans l'ordre d'usage — Vue d'ensemble, Répartition, Revenus, Dépenses, Épargne et investissements (Stabilité + Croissance + Objectifs), Historique ; paramètres dans une fenêtre (icône engrenage).
  - **Saisie unique** : « Ajouter un revenu » et « Ajouter une dépense » une seule fois, en haut de l'espace, sur tous les onglets ; mêmes fenêtres pour la modification. Plus de bouton d'ajout dans les états vides.
  - **Légende** : chaque enveloppe a un rôle et des exemples (`CATEGORY_INFO`), affichés dans l'onglet Dépenses (avec budget, consommé, reste), dans l'éditeur de répartition et dans le choix du type de dépense (cartes au lieu d'une liste).
  - **Cohérence** : une dépense **Stabilité** alimente le fonds d'urgence ; une dépense **Croissance** compte dans les sommes investies (en plus des versements saisis dans Épargne et investissements).
  - **Vue d'ensemble** : le mois affiché uniquement (le sélecteur de période doublait le sélecteur de mois) ; 5 chiffres clés, les 4 enveloppes, 2 graphiques. Les prévisions passent dans l'onglet Revenus ; l'anneau de répartition et les barres budget sont remplacés par les enveloppes.
  - **Dépenses** : filtre par type seulement (montant min/max et dates retirés) ; détails facultatifs (sous-catégorie, moyen de paiement, note) repliés dans la fenêtre.
- **Alternatives écartées** : recalcul systématique de tous les mois sans choix (perd la possibilité d'exceptions et d'historique) ; nouvelle colonne ou migration pour la portée « tous les mois » (inutile, la règle au 1er janvier 1900 couvre tous les mois) ; écriture atomique par fonction SQL (une seule écriture puis une suppression, dans cet ordre : un échec ne laisse jamais le mois sans sa nouvelle règle).
- **Conséquences** : un utilisateur qui avait des dépenses Stabilité ou Croissance voit son fonds d'urgence et ses sommes investies augmenter d'autant. « Tous les mois » réécrit la répartition des mois passés (les opérations elles-mêmes ne changent pas).
- **Impact** : fonctionnel

---

## ADR-024 — Tags, calendrier, absences, validation et facturation des heures, audit, sessions oubliées

- **Date** : 2026-11-05
- **Statut** : Accepté
- **Décideur** : Claude (rôles : solution-architect, security)
- **Contexte** : Demande « Fonctionnalités supplémentaires » (73–85). Déjà présents : Kanban, liste, recherche globale, mode sombre, chrono serveur synchronisé (ADR-022), refus des chevauchements (`check_time_range`).
- **Décision** :
  - **Tags** communs à l'équipe (`tags`, `task_tags`, `project_tags`) : tout membre en crée depuis une tâche ; les tags de projet sont gérés par qui gère le projet ; suppression réservée aux administrateurs. Filtres par tag (tâches, projets).
  - **Calendrier** (onglet des vues de tâches) : échéances, heures travaillées par jour, jours fériés, absences ; grille sur grand écran, liste sur mobile.
  - **Absences** (`absences`, visibles de l'équipe, gérées par leur auteur ou un administrateur) et **jours fériés** (`holidays`, administrateurs ; jours fériés français calculés, Pâques comprise).
  - **Sessions oubliées** : le chrono vit sur le serveur ; ouvert depuis plus de 10 h ou depuis la veille, un bandeau propose de le terminer à l'heure réelle (`stop_timer_at`, jamais dans le futur ni avant le début).
  - **Validation** (`approve_time_entries`) par chef de projet ou administrateur ; une heure validée n'est plus corrigeable ni (dé)facturable par son auteur.
  - **Facturable** : réglage par projet (`billable_default`) appliqué à chaque nouvelle session ; bascule par session.
  - **Audit** (`time_entry_audit`, alimenté par trigger) : ajouts manuels, corrections, arrêts de sessions oubliées, suppressions, validations, facturation ; lecture par l'auteur des heures et les chefs du projet ; rapport « Journal d'audit des heures ».
- **Alternatives écartées** : arrêt automatique des sessions oubliées (risque de fausser les heures sans l'avis de la personne) ; audit applicatif côté client (contournable).
- **Impact** : fonctionnel + sécurité

---

## ADR-023 — Pause en cours visible des membres du projet

- **Date** : 2026-11-04
- **Statut** : Accepté (précise ADR-018)
- **Décideur** : Claude, à la demande de l'utilisateur
- **Contexte** : Les membres d'un projet doivent voir qui est en pause et pour quel motif, dans les deux sens.
- **Décision** : la RLS de `time_entries` laisse voir à tous les membres du projet la **pause en cours** (`ended_at is null`) et son motif ; l'**historique des pauses terminées** reste réservé à son auteur, aux chefs du projet et aux administrateurs. Le motif s'affiche en clair dans la puce du chronomètre.
- **Impact** : fonctionnel + confidentialité (périmètre élargi à la seule pause en cours)

---

## ADR-022 — Synchronisation entre navigateurs par compteur de version

- **Date** : 2026-11-04
- **Statut** : Accepté
- **Décideur** : Claude (rôle : solution-architect)
- **Contexte** : Les changements d'un collaborateur (ex. tâche déplacée) n'apparaissaient chez les autres qu'après actualisation de la page.
- **Décision** : séquence `data_version_seq` avancée par des triggers (niveau instruction) sur toutes les tables partagées ; fonction `data_version()` consultée par chaque navigateur toutes les 4 s (en pause quand l'onglet est caché) ; changement de version → rechargement des données concernées.
- **Alternatives écartées** : service Supabase Realtime (150 à 200 Mo de mémoire en plus sur un serveur déjà saturé) ; rechargement complet à intervalle fixe (transfert de toutes les tâches toutes les quelques secondes).
- **Conséquences** : délai de propagation de 4 s au plus ; coût serveur négligeable (une requête minime par onglet visible) ; la version ne révèle aucune donnée.
- **Impact** : technique

---

## ADR-021 — Espace financier personnel

- **Date** : 2026-11-04
- **Statut** : Accepté
- **Décideur** : Claude (rôles : solution-architect, security, frontend)
- **Contexte** : Espace privé de gestion financière personnelle (revenus variables, répartition 25 / 15 / 50 / 10 personnalisable, dépenses, fonds d'urgence, investissements, reports, objectifs, prévisions, historique 12 mois, graphiques, mode sombre).
- **Décision** :
  - **Accès** : section « Finances » réservée aux **administrateurs** ; chaque ligne appartient à un utilisateur et la RLS (`is_finance_user`) n'en donne l'accès qu'à lui — même un autre administrateur ne voit rien. Les collaborateurs ne voient ni l'entrée de menu ni les données.
  - **Précision** : montants en **centimes entiers** (`bigint`), pourcentages `numeric(5,2)` avec contrainte « somme = 100 » en base ; répartition au centime par la méthode des plus grands restes (somme exacte, calcul entier).
  - **Historique des règles** : `fin_allocation_rules` avec portée `from` (règle par défaut à partir d'un mois, les mois antérieurs gardent l'ancienne) et `only` (règle propre à un mois).
  - **Budget d'un mois** = revenus reçus × règle + reports reçus du mois précédent ± transferts internes ; **consommé** = dépenses, plus versements d'épargne (Stabilité) et investissements avec frais (Croissance). Les transferts (`fin_transfers`) ne sont jamais des revenus : le total des budgets reste égal au total des revenus.
  - **Croissance** : sommes investies (versements − retraits) toujours distinctes de la valeur renseignée ; gain estimé uniquement sur les actifs valorisés.
  - **Récurrences** : modèles (`fin_recurring_expenses`) proposés chaque mois comme dépenses prévues, à confirmer (pas de tâche planifiée côté serveur) ; suspension, arrêt, suppression.
  - **Prévisions** : revenu saisi par mois (`fin_forecasts`), sinon moyenne des 12 derniers mois **signalée comme estimation**.
  - **Interface** : une section avec 9 onglets (pas de nouvelle page) ; graphiques **Recharts 3.10.1** aux couleurs du thème ; **mode sombre** ajouté à tout le site (clair par défaut, choix Clair / Sombre / Système dans le menu du profil) ; statut d'un mois déduit de la date (en cours / clôturé / à venir).
  - Logique financière isolée dans `src/lib/finance.ts` (fonctions pures, testées) ; affichage dans `src/components/dashboard/finance/`.
- **Alternatives écartées** : espace ouvert à tous les comptes (outil d'équipe : un espace personnel pour chaque collaborateur n'était pas demandé) ; montants en `numeric` manipulés en flottant côté client ; génération automatique des dépenses récurrentes par une tâche planifiée (charge sur un serveur déjà saturé, risque de doublons).
- **Conséquences** : aucune donnée fictive en production ; un administrateur rétrogradé collaborateur conserve ses données mais n'y accède plus.
- **Impact** : fonctionnel + sécurité

---

## ADR-020 — Rapports et exports Excel / CSV / PDF côté navigateur

- **Date** : 2026-11-04
- **Statut** : Accepté
- **Décideur** : Claude (rôle : solution-architect)
- **Contexte** : Demande « Rapports et statistiques » (63–72) : rapports d'heures (jour / semaine / mois), par projet, tâche, collaborateur, pauses, estimé vs réel ; exports Excel, CSV et PDF ; filtres période / collaborateur / projet / tâche / statut.
- **Décision** :
  - Section « Rapports » ; calcul des rapports dans `src/lib/reports.ts` (fonctions pures testées), à partir des données déjà chargées et donc déjà filtrées par la RLS.
  - Exports générés dans le navigateur, bibliothèques chargées seulement au clic : `write-excel-file` (Excel), `jspdf` + `jspdf-autotable` (PDF), CSV écrit à la main (séparateur « ; », virgule décimale, UTF-8 avec BOM pour Excel en français). Durées exportées en heures décimales dans Excel / CSV.
  - Mêmes droits que les statistiques : sans accès aux rapports d'équipe (ni chef du projet filtré), uniquement ses propres chiffres ; les pauses des autres restent masquées par la RLS.
- **Alternatives écartées** : génération côté serveur (charge supplémentaire sur un VPS déjà saturé en mémoire) ; SheetJS `xlsx` (version npm non maintenue, vulnérabilités connues).
- **Conséquences** : aucune charge serveur ; le « réel » du rapport estimé / réel est cumulé sur toute la durée de la tâche (indiqué dans le rapport).
- **Impact** : fonctionnel

---

## ADR-019 — Suivi des projets : budget d'heures, alertes, jalons

- **Date** : 2026-11-04
- **Statut** : Accepté
- **Décideur** : Claude (rôle : solution-architect)
- **Contexte** : Demande « Suivi des projets » (45–54) : budget d'heures, alerte de dépassement, jalons, charge de travail, tâches qui dépassent leur estimation.
- **Décision** :
  - `projects.budget_minutes` (facultatif), modifiable par qui peut modifier le projet (administrateur, chef de projet) ; table `project_milestones` (lecture : membres ; écriture : chefs du projet et administrateurs), RLS testée.
  - Alerte **dans l'application** (pas d'e-mail : aucun serveur SMTP) : avertissement dès 80 % du budget, alerte rouge au-delà de 100 %, sur la vue d'ensemble, la carte du projet et sa fiche.
  - Dépassement d'une tâche = travail réel de l'équipe > somme des temps estimés de ses collaborateurs ; charge de travail = tâches ouvertes, retards et reste à faire estimé (estimé − temps déjà passé).
- **Alternatives écartées** : alerte par e-mail (nécessite un service d'envoi et des identifiants à configurer) ; calcul côté base (volumes faibles, calcul déjà disponible côté client avec les sessions chargées).
- **Conséquences** : les indicateurs se mettent à jour en direct avec le chronomètre ; une alerte par e-mail pourra s'ajouter plus tard sans changer le modèle.
- **Impact** : fonctionnel

---

## ADR-018 — Rôles administrateur / chef de projet / collaborateur, affectation multiple, rapports

- **Date** : 2026-11-03
- **Statut** : Accepté
- **Décideur** : Claude (rôle : solution-architect + security)
- **Contexte** : Demande « Gestion des collaborateurs » (21–30) : plusieurs collaborateurs par tâche, estimé vs réel, tâches en cours par personne, trois rôles, autorisations sur les projets et les rapports, pauses visibles selon les permissions.
- **Décision** :
  - « Administrateur » = l'ancien rôle global `owner` (valeur conservée en base, libellé changé) ; « Chef de projet » = rôle **par projet** (`project_members.role = 'manager'`), nommé uniquement par un administrateur. Le chef modifie son projet, ajoute/retire des collaborateurs (pas d'autres chefs), corrige les sessions et voit les pauses de son équipe.
  - Table `task_assignees` (plusieurs collaborateurs par tâche, `estimated_minutes` par personne) ; `tasks.assignee_id` reste le responsable principal, toujours synchronisé dans `task_assignees` par trigger.
  - Pauses : la RLS de `time_entries` ne laisse voir une pause qu'à son auteur, aux chefs du projet et aux administrateurs ; le journal des corrections suit la même visibilité.
  - Rapports : `profiles.can_view_reports` accordé par un administrateur (jamais à soi-même, garanti par trigger). Sans cet accès, la page Statistiques n'agrège que ses propres chiffres, sauf sur un projet dont on est chef.
- **Alternatives écartées** : rôle global « chef de projet » (trop large : donnerait la main sur tous les projets) ; remplacer `assignee_id` par la seule table d'affectations (aurait cassé le Kanban, les filtres et les données existantes).
- **Conséquences** : le temps de **travail** d'un projet reste visible de ses membres (collaboration, chips sur les cartes) ; la restriction des rapports porte sur l'agrégation d'équipe dans Statistiques, la restriction des pauses est garantie en base.
- **Impact** : fonctionnel + sécurité

---

## ADR-017 — Motifs de pause et détection des pauses anormalement longues

- **Date** : 2026-11-03
- **Statut** : Accepté (demande de l'utilisateur)
- **Décideur** : Claude (rôle : product-owner)
- **Décision** : Motif obligatoire à la mise en pause (Repas, Repos, Réunion, Personnel, Autre), corrigeable après coup par l'auteur ou le propriétaire. Seuils de pause anormalement longue par motif : repas 90 min, repos 20 min, réunion 120 min, personnel 30 min, autre 30 min (`PAUSE_REASONS` dans `src/lib/domain.ts`). Signalement en direct sur la carte (pastille rouge), dans l'historique (badge, filtre « Pauses longues ») et dans la feuille de temps (nombre de pauses, dont longues ; bascule Travail / Pauses par jour, semaine ou mois).
- **Alternatives écartées** : Seuil unique pour toutes les pauses — une pause repas de 45 min serait signalée à tort ; seuils réglables par l'utilisateur — non demandé, à ajouter si besoin.
- **Impact** : fonctionnel (pauses existantes classées « Autre »)

## ADR-016 — Gestion complète du temps : périodes, saisie manuelle, corrections tracées

- **Date** : 2026-11-03
- **Statut** : Accepté (demande de l'utilisateur)
- **Décideur** : Claude (rôles : product-owner, database-architect, security-engineer)
- **Décision** : Feuille de temps par jour / semaine / mois (par semaines) / année (par mois) ; totaux par tâche et par projet ; historique des sessions groupé par jour. Heures oubliées via `log_time` (au nom de l'utilisateur, marquées « ajout manuel »). Corrections via `edit_time_entry` : justification obligatoire, ancienne plage conservée dans `time_entry_changes`, réservées à l'auteur de la session ou au propriétaire. Description du travail modifiable sans justification. Contrôles serveur : fin après début, pas de temps futur, 16 h maximum, aucun chevauchement entre sessions d'une même personne.
- **Alternatives écartées** : Écriture directe dans `time_entries` — falsifiable ; suppression de sessions — non demandée, la correction justifiée suffit et garde la traçabilité.
- **Impact** : fonctionnel / données / sécurité

## ADR-015 — Feuille de temps quotidienne et pauses mesurées

- **Date** : 2026-11-03
- **Statut** : Accepté (demande de l'utilisateur)
- **Décideur** : Claude (rôles : product-owner, database-architect)
- **Contexte** : Besoin de voir le temps passé par jour et par personne sur un projet ou une tâche, et de distinguer les pauses du travail.
- **Décision** : `time_entries.kind` (`work` | `pause`). Pause = fin de la session de travail + ouverture d'une session de pause sur la même tâche ; Reprendre = l'inverse ; Terminer = fermeture. Toujours une seule session ouverte par personne, horodatée par le serveur. Feuille de temps hebdomadaire (lundi → dimanche, navigation) dans l'espace projet (filtre par tâche), le détail d'une tâche et les Statistiques ; les sessions à cheval sur minuit sont réparties sur les deux jours. Les pauses ne comptent jamais comme travail.
- **Alternatives écartées** : Déduire les pauses des trous entre sessions — confond pause et fin de journée.
- **Impact** : fonctionnel / données (colonne ajoutée avec valeur par défaut, sans perte)

## ADR-014 — Pipeline en 8 étapes, image unique, cohabitation avec le nginx du VPS

- **Date** : 2026-11-03
- **Statut** : Accepté (remplace la partie « exposition » d'ADR-013)
- **Décideur** : Claude (rôles : devops-engineer, release-manager)
- **Contexte** : L'utilisateur impose un pipeline en 8 étapes (dont préproduction testée avant production) et le domaine `kelenix.tech`. Le VPS héberge déjà nginx (ports 80/443) et d'autres services (3000, 3001, 3002…) à ne pas perturber ; la mémoire est déjà occupée à 64 %.
- **Décision** :
  - Image Docker **unique** sans configuration d'environnement (adresse et clé publique lues au démarrage, cookie de session à nom fixe) : la même image est testée en préproduction puis promue en production.
  - Préproduction **temporaire** sur le VPS (projet Docker `kelenix-preprod`, base vierge, secrets jetables, compte de test), testée dans un navigateur via tunnel SSH, puis supprimée.
  - Exposition par le **nginx existant** : un seul fichier de site, refus si le domaine est déjà déclaré, retour arrière si `nginx -t` échoue ; HTTPS par certbot (webroot). Passerelles Kelenix sur `127.0.0.1:18080/18081` seulement, avec contrôle que le port n'est pas pris. Pare-feu non modifié.
- **Alternatives écartées** : Caddy sur 80/443 (conflit avec nginx) ; préproduction permanente (mémoire, DNS en plus) ; image construite par environnement (ce qui est testé ne serait pas ce qui est déployé).
- **Conséquences** : La préproduction ne teste pas les migrations sur une copie des données de production (base vierge) ; à envisager si le schéma évolue fortement.
- **Impact** : technique / exploitation

## ADR-013 — Hébergement sur VPS : Supabase auto-hébergé, déploiement continu

- **Date** : 2026-11-02
- **Statut** : Accepté (choix de l'utilisateur : tout sur le VPS Hostinger, aucune tâche manuelle après le push)
- **Décideur** : Claude (rôles : devops-engineer, security-engineer)
- **Contexte** : Le skill prévoyait Vercel + Supabase Cloud ; l'utilisateur veut un VPS Hostinger et un déploiement entièrement automatique.
- **Décision** : Docker Compose sur le VPS avec les mêmes versions que la pile locale (Postgres, GoTrue, PostgREST) + application Next.js en image autonome + Caddy (HTTPS automatique, routes `/auth/v1/admin*` bloquées en public, passerelle interne pour le serveur) + sauvegarde quotidienne. GitHub Actions : tests → image sur GHCR → déploiement SSH idempotent (installation de Docker, pare-feu, `.env` depuis les secrets, migrations suivies dans `supabase_migrations.schema_migrations`, compte propriétaire initial). Secrets générés automatiquement et stockés uniquement dans GitHub et sur le serveur (`.env` en 600).
- **Alternatives écartées** : Supabase Cloud (compte et jeton à créer à la main) ; Kong comme passerelle (inutile ici, Caddy suffit).
- **Conséquences** : Restent manuels, une fois : clé SSH dans hPanel, DNS, valeurs `DOMAIN`/`VPS_HOST`. Pile testée de bout en bout en local avant mise en ligne.
- **Impact** : technique / sécurité / financier (aucun coût en plus du VPS)

## ADR-012 — Listes longues : chargement complet paginé, affichage par paquets

- **Date** : 2026-11-02
- **Statut** : Accepté
- **Décideur** : Claude (rôles : performance-engineer, frontend-engineer)
- **Contexte** : Avec 120 projets de test (~800 tâches), l'API limite chaque requête à 1000 lignes (`max_rows`) et les listes rendaient des pages de 6 000 à 18 000 px.
- **Décision** : Projets, tâches et clients sont chargés page par page jusqu'au bout (aucune troncature silencieuse). Affichage par paquets avec « Afficher plus » (24 projets / clients, 50 tâches en liste, 25 cartes par colonne), colonnes Kanban de hauteur bornée à défilement interne, vue d'ensemble limitée aux 6 projets actifs les plus urgents.
- **Alternatives écartées** : Pagination côté serveur — les compteurs, statistiques et la recherche globale s'appuient sur la liste complète en cache ; à reconsidérer au-delà de quelques milliers de tâches.
- **Impact** : performance / UX

## ADR-011 — Temps passé par intervenant (chronomètre)

- **Date** : 2026-11-02
- **Statut** : Accepté (demande de l'utilisateur ; l'INTAKE réservait le suivi du temps à une version future)
- **Décideur** : Claude (rôles : product-owner, database-architect)
- **Contexte** : Plusieurs personnes travaillent sur un même projet ; il faut voir, sans ouvrir la carte, qui intervient sur une tâche et combien de temps chacun y passe, pauses comprises.
- **Décision** : Table `time_entries` (une session = début / fin). Chaque membre du projet démarre ou met en pause son chronomètre depuis la carte ; un seul chronomètre en cours par personne (index unique, `start_timer` met en pause le précédent). La carte affiche chaque intervenant avec son temps cumulé (en direct s'il tourne). Le « responsable » unique de la tâche est conservé ; les intervenants sont ceux qui ont chronométré. RLS : lecture par les membres du projet, écriture uniquement de ses propres sessions.
- **Alternatives écartées** : Plusieurs responsables par tâche — change la règle « responsable unique » de l'INTAKE et toutes les vues ; proposé comme évolution si besoin.
- **Conséquences** : Statistiques « Temps passé » par membre et sur la période.
- **Impact** : fonctionnel / données

## ADR-010 — Statut « Reprogrammé », colonnes colorées, nom « Kelenix Projets »

- **Date** : 2026-11-02
- **Statut** : Accepté (demandes de l'utilisateur)
- **Décideur** : Claude (rôles : product-owner, ui-ux-designer)
- **Décision** : Valeur `rescheduled` ajoutée à `task_status` (4e colonne du Kanban, tâche toujours ouverte, peut être en retard). Chaque colonne porte la couleur de son statut, identique aux statistiques (palette validée à 4 couleurs). Nom affiché centralisé dans `src/lib/brand.ts` (« Kelenix Projets »).
- **Impact** : fonctionnel (faible)

## ADR-009 — Section « Statistiques » et graphiques faits main

- **Date** : 2026-11-02
- **Statut** : Accepté (demande de l'utilisateur : « diagrammes dynamiques » et statistiques par utilisateur)
- **Décideur** : Claude (rôles : product-owner, frontend-engineer)
- **Contexte** : L'INTAKE demandait une vue d'ensemble sans surcharge de statistiques ; l'utilisateur demande ensuite des graphiques et des statistiques par membre.
- **Décision** : Nouvelle section « Statistiques » dans le dashboard (pas de nouvelle page), la vue d'ensemble reste légère. Graphiques en HTML/CSS (histogramme hebdomadaire, barres empilées par statut, tableau par membre) calculés en direct depuis le cache des tâches, filtrables par projet et période. Colonne `tasks.completed_at` posée par trigger pour situer les tâches terminées dans le temps. Palette catégorielle validée (contraste du vert compensé par chiffres et légende).
- **Alternatives écartées** : Bibliothèque de graphiques (Recharts…) — dépendance lourde pour trois graphiques simples.
- **Conséquences** : Les tâches terminées avant cette migration ont pour date de fin leur dernière modification.
- **Impact** : fonctionnel

## ADR-008 — Comptes créés par le propriétaire, sans inscription publique

- **Date** : 2026-11-02
- **Statut** : Accepté (hypothèse H1 validée par le lancement en mode AUTONOME)
- **Décideur** : Claude (rôle : security-engineer)
- **Contexte** : Deux pages seulement, pas de page d'inscription ; besoin d'ajouter des collaborateurs.
- **Décision** : Inscription publique désactivée (`[auth] enable_signup = false`). Premier propriétaire via `pnpm create-owner` ; les suivants via une Server Action (clé service, rôle propriétaire vérifié) avec mot de passe provisoire. Le rôle est porté par `app_metadata`, non modifiable par l'utilisateur.
- **Alternatives écartées** : Invitations par e-mail — nécessitent un SMTP (coût, configuration).
- **Conséquences** : Le propriétaire transmet le mot de passe provisoire ; chacun le change dans « Mon profil ».
- **Impact** : sécurité / fonctionnel

## ADR-007 — Données lues et écrites depuis le client, autorisation en base

- **Date** : 2026-11-02
- **Statut** : Accepté
- **Décideur** : Claude (rôle : solution-architect)
- **Contexte** : Dashboard très interactif sur une seule page (Kanban, panneaux, compteurs à jour).
- **Décision** : Client Supabase + TanStack Query côté navigateur ; autorisation par RLS, validation par contraintes `check` et triggers Postgres (serveur), Zod pour l'UX. Server Actions réservées aux opérations nécessitant la clé service.
- **Alternatives écartées** : Server Actions pour chaque écriture — duplique la RLS, plus de code, moins réactif.
- **Conséquences** : Toute nouvelle table doit avoir RLS + tests pgTAP.
- **Impact** : technique / sécurité

## ADR-006 — `cacheComponents` désactivé

- **Date** : 2026-11-02
- **Statut** : Accepté
- **Décideur** : Claude (rôle : solution-architect)
- **Contexte** : Le gabarit Next.js 16 active `cacheComponents` / `partialPrefetching`. Les deux pages dépendent de la session (cookies) et n'ont aucun contenu statique à mettre en cache.
- **Décision** : Options retirées de `next.config.ts` ; rendu dynamique classique.
- **Alternatives écartées** : Conserver Cache Components — impose Suspense et directives `use cache` sans gain ici.
- **Conséquences** : Configuration plus simple ; réactivable si des contenus partagés apparaissent.
- **Impact** : technique (faible)

## ADR-005 — Navigation interne reflétée dans l'URL

- **Date** : 2026-11-02
- **Statut** : Accepté
- **Décideur** : Claude (rôle : frontend-engineer)
- **Contexte** : Deux pages seulement, mais une actualisation ne doit pas perdre la section ni le projet ouvert.
- **Décision** : Section, projet et tâche ouverts dans les paramètres `?s=&p=&t=` via `history.pushState` (bouton Retour fonctionnel), sans nouvelle route.
- **Alternatives écartées** : Routes `/projects/[id]` — interdites par le cahier des charges.
- **Impact** : fonctionnel (faible)

## ADR-004 — Listes déroulantes natives, ports Supabase 553xx

- **Date** : 2026-11-02
- **Statut** : Accepté
- **Décideur** : Claude (rôles : ui-ux-designer, devops-engineer)
- **Contexte** : Sélecteurs nombreux (statut, priorité, responsable) utilisés sur mobile ; un autre projet Supabase local occupe les ports 543xx sur le poste.
- **Décision** : `<select>` natif stylé (accessible, ergonomique sur mobile) à la place du Select Radix. Ports Supabase locaux décalés en 553xx.
- **Conséquences** : Moins de code ; aucun conflit avec les autres projets locaux.
- **Impact** : technique (faible)

## ADR-003 — Archivage distinct du statut « Terminé »

- **Date** : 2026-11-02
- **Statut** : Remplacé par ADR-029
- **Décideur** : Claude (rôle : product-owner)
- **Contexte** : L'INTAKE demande « archiver » un projet et un statut « Terminé » avec clôture manuelle.
- **Décision** : `status` (Prévu/En cours/En pause/Terminé) et `archived_at` sont indépendants. Archiver masque le projet des listes et compteurs, de façon réversible. Pas de suppression dure de projet en V1.
- **Alternatives écartées** : Archivage = statut Terminé — rejeté, mélange avancement et visibilité.
- **Conséquences** : Un filtre « Archivés » dans la liste des projets.
- **Impact** : métier (faible, réversible)

## ADR-002 — Développement local avec Supabase CLI + Docker

- **Date** : 2026-11-02
- **Statut** : Accepté
- **Décideur** : Claude (rôle : solution-architect)
- **Contexte** : Docker 29 et Supabase CLI 2.121 sont disponibles sur le poste.
- **Décision** : Base locale via `supabase start`, schéma et RLS en migrations versionnées ; le projet cloud n'est nécessaire que pour la mise en ligne.
- **Alternatives écartées** : Projet Supabase cloud dès le départ — demande un compte et des clés avant de pouvoir tester.
- **Conséquences** : Zéro tâche manuelle pour développer ; tests RLS reproductibles.
- **Impact** : technique / financier (nul)

## ADR-001 — Stack par défaut du skill

- **Date** : 2026-11-02
- **Statut** : Accepté
- **Décideur** : Claude (rôle : solution-architect)
- **Contexte** : CLAUDE.md impose Next.js + Supabase + Tailwind/shadcn + TanStack Query + Zod + Vitest/Playwright + GitHub Actions + Vercel.
- **Décision** : Stack conservée telle quelle ; ajouts : `lucide-react` (icônes), `@dnd-kit` (Kanban accessible clavier/tactile), pnpm (gestionnaire de paquets).
- **Alternatives écartées** : HTML5 drag-and-drop natif — non accessible au clavier ni fiable au tactile.
- **Conséquences** : Dépendances limitées et maintenues.
- **Impact** : technique

---

<!-- Gabarit :

## ADR-NNN — <titre court>

- **Date** :
- **Statut** : Proposé / Accepté / Remplacé par ADR-XXX
- **Décideur** : Claude (rôle : <ex. solution-architect>)
- **Contexte** :
- **Décision** :
- **Alternatives écartées** :
- **Conséquences** :
- **Impact** :

-->
