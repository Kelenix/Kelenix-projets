import { expect, test } from "@playwright/test"
import { COLLABORATOR, dragTo, goTo, login, logout, OWNER, searchProject } from "./helpers"

test("accès protégé : sans session, redirection vers la connexion", async ({ page }) => {
  await page.goto("/?s=projects")
  await expect(page).toHaveURL(/\/login$/)
  await expect(page.getByText("Gérez vos projets, simplement.")).toBeVisible()
})

test("connexion : identifiants incorrects et affichage du mot de passe", async ({ page }) => {
  await page.goto("/login")
  await page.getByRole("button", { name: "Se connecter" }).click()
  await expect(page.getByText("Saisissez votre e-mail.")).toBeVisible()

  await page.getByLabel("E-mail").fill(OWNER.email)
  const password = page.getByLabel("Mot de passe", { exact: true })
  await password.fill("mauvais-mot-de-passe")
  await page.getByRole("button", { name: "Afficher le mot de passe" }).click()
  await expect(password).toHaveAttribute("type", "text")
  await page.getByRole("button", { name: "Se connecter" }).click()
  await expect(page.getByRole("alert").filter({ hasText: "incorrect" })).toHaveText("E-mail ou mot de passe incorrect.")
})

test("parcours complet du propriétaire", async ({ page }) => {
  // Parcours long (une vingtaine d'actions) : marge pour les bases chargées de données de volume.
  test.setTimeout(120_000)
  const id = Date.now().toString(36)
  const clientName = `Client E2E ${id}`
  const projectName = `Projet E2E ${id}`

  await login(page, OWNER)

  // Création d'un client
  await goTo(page, "Clients")
  await page.getByRole("button", { name: "Nouveau client" }).click()
  const clientDialog = page.getByRole("dialog")
  await clientDialog.getByRole("button", { name: "Créer le client" }).click()
  await expect(clientDialog.getByText("Le nom est obligatoire.")).toBeVisible()
  await clientDialog.getByLabel("Nom", { exact: true }).fill(clientName)
  await clientDialog.getByLabel("E-mail (facultatif)").fill("contact@exemple.test")
  await clientDialog.getByRole("button", { name: "Créer le client" }).click()
  await expect(page.getByText(clientName)).toBeVisible()

  // « Projet vide » lié au client, en euros, avec le collaborateur comme membre
  await goTo(page, "Projets clients")
  await page.getByRole("button", { name: "Projet vide" }).click()
  const projectDialog = page.getByRole("dialog")
  await projectDialog.getByRole("button", { name: "Créer le projet" }).click()
  await expect(projectDialog.getByText("Le titre est obligatoire.")).toBeVisible()
  await projectDialog.getByLabel("Client (facultatif)").fill(clientName)
  await projectDialog.getByLabel("Titre du projet").fill(projectName)
  await projectDialog.getByLabel("Statut").selectOption("in_progress")
  await projectDialog.getByLabel("Devise").selectOption("EUR")
  await projectDialog.getByLabel("Budget (facultatif)").fill("1600")
  // Livraison dépassée d'un an : le projet figure en tête de la vue d'ensemble (triée par échéance).
  await projectDialog.getByLabel("Livraison (facultatif)").fill(new Date(Date.now() - 365 * 86_400_000).toISOString().slice(0, 10))
  await projectDialog.getByLabel("Accès de Sam Leroy (démo)").selectOption("member")
  await projectDialog.getByRole("button", { name: "Créer le projet" }).click()

  // La fiche s'ouvre : client, budget et reste à payer, aucune tâche
  const project = page.getByRole("region", { name: `Fiche du projet ${projectName}` })
  await expect(project.getByRole("heading", { level: 2, name: projectName })).toBeVisible()
  await expect(project).toContainText(clientName)
  await expect(project.getByRole("definition").nth(2)).toHaveText("1 600,00 €")
  await expect(project.getByText("Aucune tâche pour l'instant.")).toBeVisible()

  // Deux tâches ajoutées directement dans la fiche, avec leurs heures estimées
  const noPhase = project.getByRole("region", { name: "Phase Sans phase" })
  await noPhase.getByRole("button", { name: "Ajouter une tâche" }).click()
  for (const [title, hours] of [
    ["Rédiger le cahier de recette", "3"],
    ["Préparer la mise en ligne", "1,5"],
  ] as const) {
    await noPhase.getByLabel("Nouvelle tâche dans « Sans phase »").fill(title)
    await noPhase.getByLabel("Heures estimées").fill(hours)
    await noPhase.getByRole("button", { name: "Ajouter", exact: true }).click()
    await expect(noPhase.getByText(title, { exact: true })).toBeVisible()
  }
  await expect(project).toContainText("0/2 tâches faites · 0 % · 4,5 h estimées · reste 4,5 h")

  // Onglet « Suivi » : Kanban, changement de statut par glisser-déposer
  await project.getByRole("tab", { name: "Suivi", exact: true }).click()
  await expect(page.getByText("0 tâche terminée sur 2")).toBeVisible()
  const card = page.locator('[aria-roledescription="tâche déplaçable"]', { hasText: "Préparer la mise en ligne" })
  const doneColumn = page.getByRole("region", { name: /^Terminé/ })
  await dragTo(page, card, doneColumn)
  await expect(doneColumn.getByText("Préparer la mise en ligne")).toBeVisible()
  await expect(page.getByText("1 tâche terminée sur 2")).toBeVisible()

  // Changement de statut depuis le panneau de détail + checklist + blocage
  await page.getByRole("button", { name: "Rédiger le cahier de recette", exact: true }).click()
  const sheet = page.getByRole("dialog")
  await sheet.getByLabel("Statut").selectOption("in_progress")
  await sheet.getByLabel("Responsable").selectOption({ label: "Sam Leroy (démo)" })
  await sheet.getByLabel("Nouvel élément de checklist").fill("Lister les cas de test")
  await sheet.getByRole("button", { name: "Ajouter", exact: true }).first().click()
  await expect(sheet.getByText("Lister les cas de test")).toBeVisible()
  await sheet.getByRole("button", { name: "Marquer comme bloquée" }).click()
  await sheet.getByLabel("Qu'est-ce qui bloque ?").fill("En attente des retours client")
  await sheet.getByRole("button", { name: "Marquer bloquée" }).click()
  await expect(sheet.getByText("Tâche bloquée")).toBeVisible()
  await sheet.getByLabel("Nouveau commentaire").fill("Relance envoyée.")
  await sheet.getByRole("button", { name: "Commenter" }).click()
  await expect(sheet.getByText("Relance envoyée.")).toBeVisible()
  await page.keyboard.press("Escape")
  await expect(page.getByRole("region", { name: /^En cours/ }).getByText("Rédiger le cahier de recette")).toBeVisible()
  // Checklist cochée directement depuis la carte, sans ouvrir la tâche
  const recipeCard = page.locator('[aria-roledescription="tâche déplaçable"]', { hasText: "Rédiger le cahier de recette" })
  await expect(recipeCard).toContainText("Checklist :0/1")
  await recipeCard.getByRole("button", { name: /^Checklist 0 sur 1/ }).click()
  await recipeCard.getByRole("checkbox", { name: "Lister les cas de test" }).click()
  await expect(recipeCard).toContainText("Checklist :1/1")
  await expect(page.getByRole("dialog")).toHaveCount(0)

  // Chronomètre démarré puis mis en pause depuis la carte : l'intervenant et son temps restent affichés
  await recipeCard.getByRole("button", { name: "Démarrer le chrono sur « Rédiger le cahier de recette »" }).click()
  const people = recipeCard.getByRole("list", { name: "Temps passé par intervenant" })
  await expect(people.getByRole("listitem")).toHaveCount(1)
  await expect(people).toContainText("AM")
  await recipeCard.getByRole("button", { name: "Mettre en pause « Rédiger le cahier de recette »" }).click()
  await page.getByRole("menuitem", { name: /^Réunion/ }).click()
  await expect(people).toContainText("en pause :")
  await recipeCard.getByRole("button", { name: "Reprendre « Rédiger le cahier de recette »" }).click()
  await recipeCard.getByRole("button", { name: "Terminer la session sur « Rédiger le cahier de recette »" }).click()
  await expect(recipeCard.getByRole("button", { name: /^Démarrer le chrono/ })).toBeVisible()
  await expect(people.getByRole("listitem")).toHaveCount(1)

  // Persistance après actualisation (la fiche reste ouverte, onglet « Tâches »)
  await page.reload()
  await expect(project).toContainText("1/2 tâches faites · 50 %")

  // Vue d'ensemble : le projet actif et sa progression
  await goTo(page, "Vue d'ensemble")
  await expect(page.getByRole("button", { name: new RegExp(`${projectName}.*1 tâche terminée sur 2`) })).toBeVisible()

  // Passage au statut « Livré » avec alerte sur les tâches ouvertes
  await page.getByRole("button", { name: new RegExp(projectName) }).first().click()
  await project.getByLabel("Statut du projet").selectOption("done")
  await expect(page.getByRole("alertdialog")).toContainText("1 tâche est encore ouverte")
  await page.getByRole("alertdialog").getByRole("button", { name: "Marquer livré" }).click()
  await expect(project.getByLabel("Statut du projet")).toHaveValue("done")
  // Retour à la liste : le projet livré quitte les « Actifs » et rejoint les « Livrés ».
  await project.getByRole("button", { name: "Tous les projets" }).click()
  const list = page.getByRole("region", { name: "Liste des projets" })
  await expect(list.getByRole("button", { name: "Actifs", exact: true })).toBeVisible()
  await expect(list.getByRole("button", { name: new RegExp(projectName) })).toHaveCount(0)
  await list.getByRole("button", { name: "Livrés", exact: true }).click()
  await list.getByRole("button", { name: new RegExp(projectName) }).click()

  // Suppression d'une tâche, puis du projet, avec confirmation
  await project.getByRole("button", { name: "Supprimer « Préparer la mise en ligne »" }).click()
  await page.getByRole("alertdialog").getByRole("button", { name: "Supprimer" }).click()
  await expect(project).toContainText("0/1 tâches faites")
  await project.getByRole("button", { name: "Supprimer", exact: true }).click()
  await page.getByRole("alertdialog").getByRole("button", { name: "Supprimer définitivement" }).click()
  await expect(project).toHaveCount(0)
  await expect(list.getByRole("button", { name: new RegExp(projectName) })).toHaveCount(0)

  await logout(page)
  await page.goto("/")
  await expect(page).toHaveURL(/\/login$/)
})

test("permissions du collaborateur", async ({ page }) => {
  await login(page, COLLABORATOR)
  await goTo(page, "Projets clients")
  await page.getByRole("region", { name: "Liste des projets" }).getByRole("button", { name: "Tous", exact: true }).click()
  await searchProject(page, "Site e-commerce (démo)")
  await expect(page.getByRole("button", { name: /Site e-commerce \(démo\)/ })).toBeVisible()
  await searchProject(page, "Application mobile (démo)")
  await expect(page.getByRole("button", { name: /Application mobile \(démo\)/ })).toHaveCount(0)
  await expect(page.getByRole("button", { name: "Projet vide" })).toHaveCount(0)
  await expect(page.getByRole("button", { name: "Importer un cahier des charges" })).toHaveCount(0)
  // Ni montants ni filtre « reste à payer » pour un collaborateur.
  await expect(page.getByRole("button", { name: "Avec un reste à payer" })).toHaveCount(0)

  await goTo(page, "Clients")
  await expect(page.getByRole("button", { name: "Nouveau client" })).toHaveCount(0)

  // Mes tâches : uniquement celles qui lui sont attribuées
  await goTo(page, "Mes tâches")
  await expect(page.getByRole("button", { name: "Intégration du paiement", exact: true })).toBeVisible()
  await expect(page.getByRole("button", { name: "Atelier de cadrage", exact: true })).toHaveCount(0)
  await logout(page)
})
