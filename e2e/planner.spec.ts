import { expect, test, type Page } from "@playwright/test"
import { COLLABORATOR, goTo, login, OWNER } from "./helpers"

// Compte « Espace personnel » de démonstration (supabase/seed.sql).
const PERSONAL = { email: "demo.perso@kelenix.test", password: "KelenixDemo2026!" }

async function loginPersonal(page: Page) {
  await page.goto("/login")
  await page.getByLabel("E-mail").fill(PERSONAL.email)
  await page.getByLabel("Mot de passe", { exact: true }).fill(PERSONAL.password)
  await page.getByRole("button", { name: "Se connecter" }).click()
  await expect(page.getByRole("heading", { level: 1, name: "Bonjour Paola" })).toBeVisible()
  await page.waitForLoadState("networkidle")
}

const menu = (page: Page) => page.getByRole("navigation", { name: "Rubriques" })

test("compte personnel : arrive sur son agenda et ne voit rien de Kelenix", async ({ page }) => {
  await loginPersonal(page)
  await expect(page).toHaveTitle("Life Planner")
  await expect(page.getByText("Paola's Life Planner 2027").first()).toBeVisible()
  await expect(page.getByRole("navigation", { name: "Navigation principale" })).toHaveCount(0)
  // Libellé exact de la rubrique Kelenix : l'agenda a son propre groupe « Mes finances ».
  await expect(page.getByText("Finances", { exact: true })).toHaveCount(0)

  // Une adresse de l'espace Kelenix ramène toujours à l'agenda.
  await page.goto("/?s=finances")
  await expect(page.getByRole("heading", { level: 1, name: "Bonjour Paola" })).toBeVisible()
  await expect(page.getByText("Projets clients")).toHaveCount(0)
})

test("agenda : priorité, tâche terminée puis annulée, report et habitude enregistrés", async ({ page }) => {
  const stamp = Date.now()
  const priority = `Priorité e2e ${stamp}`
  const habit = `Habitude e2e ${stamp}`
  await loginPersonal(page)

  // Priorité du jour, ajoutée puis terminée, puis annulée.
  await page.getByLabel("Ajouter une priorité").fill(priority)
  await page.getByLabel("Ajouter une priorité").press("Enter")
  const priorities = page.getByRole("region", { name: "Mes trois priorités" })
  await expect(priorities.getByText(priority)).toBeVisible()
  await page.getByRole("checkbox", { name: `Terminer « ${priority} »` }).click()
  await expect(page.getByText("Tâche terminée. Bravo !")).toBeVisible()
  await page.getByRole("button", { name: "Annuler" }).click()
  await expect(priorities.getByText(priority)).toBeVisible()

  // Report à demain depuis la liste des tâches : la tâche quitte « Aujourd'hui ».
  await menu(page).getByRole("button", { name: "Tâches", exact: true }).click()
  await expect(page.getByRole("heading", { level: 1, name: "Tâches" })).toBeVisible()
  await page.getByRole("button", { name: `Actions pour « ${priority} »` }).click()
  await page.getByRole("menuitem", { name: "Reporter à demain" }).click()
  await expect(page.getByText(/Tâche reportée au \d{2}\/\d{2}\/\d{4}\./)).toBeVisible()
  await expect(page.getByRole("button", { name: `Actions pour « ${priority} »` })).toHaveCount(0)
  await page.getByRole("tab", { name: /À venir/ }).click()
  await expect(page.getByText(priority)).toBeVisible()

  // Habitude : un jour coché sur quatre visés.
  await menu(page).getByRole("button", { name: "Habitudes", exact: true }).click()
  await page.getByRole("button", { name: "Nouvelle habitude" }).click()
  await page.getByLabel("Habitude", { exact: true }).fill(habit)
  await page.getByRole("button", { name: "Enregistrer" }).click()
  await page.getByRole("checkbox", { name: new RegExp(`^${habit}, `) }).first().click()
  const row = page.getByRole("listitem").filter({ hasText: habit })
  await expect(row.getByText("1/4 · 25 %")).toBeVisible()
  await expect(page.getByRole("status").filter({ hasText: "Enregistré" }).first()).toBeVisible()

  // Tout est conservé en ligne : après rechargement, l'habitude et la tâche sont là.
  await page.reload()
  await expect(page.getByRole("listitem").filter({ hasText: habit }).getByText("1/4 · 25 %")).toBeVisible()

  // Nettoyage : l'habitude puis la tâche sont supprimées, avec confirmation.
  await page.getByRole("button", { name: `Actions pour « ${habit} »` }).click()
  await page.getByRole("menuitem", { name: "Supprimer" }).click()
  await page.getByRole("button", { name: "Supprimer", exact: true }).click()
  await expect(page.getByText(habit)).toHaveCount(0)
  await menu(page).getByRole("button", { name: "Tâches", exact: true }).click()
  await page.getByRole("tab", { name: /Toutes/ }).click()
  await page.getByRole("button", { name: `Actions pour « ${priority} »` }).click()
  await page.getByRole("menuitem", { name: "Supprimer" }).click()
  await page.getByRole("button", { name: "Supprimer", exact: true }).click()
  await expect(page.getByText(priority)).toHaveCount(0)
})

test("agenda : rendez-vous en série, occurrence retirée, objectif atteint et écart du bilan", async ({ page }) => {
  const stamp = Date.now()
  const title = `Cours e2e ${stamp}`
  const goal = `Objectif e2e ${stamp}`
  const eventMenu = page.getByRole("button", { name: `Actions pour « ${title} »` })
  await loginPersonal(page)

  // Série hebdomadaire créée depuis le calendrier : elle revient la semaine suivante.
  await menu(page).getByRole("button", { name: "Calendrier", exact: true }).click()
  await page.getByRole("button", { name: "Nouveau rendez-vous" }).click()
  const dialog = page.getByRole("dialog", { name: "Nouveau rendez-vous" })
  await dialog.getByLabel("Rendez-vous", { exact: true }).fill(title)
  await dialog.getByLabel("Début").fill("09:00")
  await dialog.getByLabel("Répétition").selectOption("weekly")
  await dialog.getByRole("button", { name: "Enregistrer" }).click()
  await expect(eventMenu).toBeVisible()
  await page.getByRole("tab", { name: "Semaine", exact: true }).click()
  await page.getByRole("button", { name: "Semaine suivante" }).click()
  await expect(eventMenu).toBeVisible()

  // Une occurrence retirée ne touche pas au reste de la série.
  await eventMenu.click()
  await page.getByRole("menuitem", { name: "Supprimer cette occurrence" }).click()
  await expect(eventMenu).toHaveCount(0)
  await page.getByRole("button", { name: "Semaine précédente" }).click()
  await expect(eventMenu).toBeVisible()

  // Le rendez-vous du jour est rappelé sur l'accueil ; la série est ensuite supprimée.
  await menu(page).getByRole("button", { name: "Aujourd'hui", exact: true }).click()
  const appointments = page.getByRole("region", { name: "Mes rendez-vous" })
  await expect(appointments.getByText(title)).toBeVisible()
  await appointments.getByRole("button", { name: `Actions pour « ${title} »` }).click()
  await page.getByRole("menuitem", { name: "Supprimer toute la série" }).click()
  await page.getByRole("button", { name: "Supprimer", exact: true }).click()
  await expect(appointments.getByText(title)).toHaveCount(0)

  // Objectif de l'année, coché atteint puis supprimé.
  await menu(page).getByRole("button", { name: "Objectifs", exact: true }).click()
  await page.getByRole("button", { name: "Nouvel objectif" }).click()
  await page.getByRole("dialog").getByLabel("Résultat souhaité").fill(goal)
  await page.getByRole("dialog").getByRole("button", { name: "Enregistrer" }).click()
  await page.getByRole("checkbox", { name: `« ${goal} » fait` }).click()
  await expect(page.getByText(/1 objectif atteint sur \d+/)).toBeVisible()
  await page.getByRole("button", { name: `Actions pour « ${goal} »` }).click()
  await page.getByRole("menuitem", { name: "Supprimer" }).click()
  await page.getByRole("button", { name: "Supprimer", exact: true }).click()
  await expect(page.getByText(goal)).toHaveCount(0)

  // Bilan de la semaine : l'écart se calcule entre le prévu et le réalisé.
  await menu(page).getByRole("button", { name: "Bilan de la semaine", exact: true }).click()
  const planned = page.getByLabel("Heures de révision, prévu")
  const actual = page.getByLabel("Heures de révision, réalisé")
  await planned.fill("10")
  await actual.fill("7,5")
  await actual.blur()
  await expect(page.getByLabel("Heures de révision, écart")).toContainText("2,5")
  await planned.fill("")
  await actual.fill("")
  await actual.blur()
  await expect(page.getByLabel("Heures de révision, écart")).toHaveText("—")
})

/** Supprime un élément d'une liste, avec confirmation. */
async function removeItem(page: Page, name: string) {
  await page.getByRole("button", { name: `Actions pour « ${name} »` }).click()
  await page.getByRole("menuitem", { name: "Supprimer" }).click()
  await page.getByRole("button", { name: "Supprimer", exact: true }).click()
  await expect(page.getByText(name)).toHaveCount(0)
}

test("budget : 1 000 € reçus, 650 € dépensés, 100 € épargnés, il reste 250 € ; une bourse attendue n'y change rien", async ({ page }) => {
  const stamp = Date.now()
  const operations = [
    { label: `Mission e2e ${stamp}`, amount: "1000", category: "Salaire et missions", status: "Réalisé" },
    { label: `Loyer e2e ${stamp}`, amount: "650", category: "Logement et charges", status: "Réalisé" },
    { label: `Épargne e2e ${stamp}`, amount: "100", category: "Versement vers l'épargne", status: "Réalisé" },
  ]
  const grant = { label: `Bourse e2e ${stamp}`, amount: "800", category: "Bourse ERDIS", status: "Prévu" }
  const add = async (operation: (typeof operations)[number]) => {
    await page.getByRole("button", { name: "Nouvelle opération" }).click()
    const dialog = page.getByRole("dialog", { name: "Nouvelle opération" })
    await dialog.getByLabel("Libellé").fill(operation.label)
    await dialog.getByLabel("Montant (€)").fill(operation.amount)
    await dialog.getByLabel("Catégorie").selectOption(operation.category)
    await dialog.getByLabel("Statut").selectOption(operation.status)
    await dialog.getByRole("button", { name: "Enregistrer" }).click()
    await expect(page.getByRole("listitem").filter({ hasText: operation.label })).toBeVisible()
  }
  await loginPersonal(page)

  // Un mois lointain, vide, pour vérifier les totaux sans dépendre des autres parcours.
  await menu(page).getByRole("button", { name: "Budget et épargne", exact: true }).click()
  for (let i = 0; i < 9; i++) await page.getByRole("button", { name: "Mois suivant" }).click()
  for (const operation of operations) await add(operation)
  const available = page.getByText(/^250,00\s€$/).first()
  await expect(available).toBeVisible()
  await add(grant)
  await expect(available).toBeVisible()
  await expect(page.getByRole("listitem").filter({ hasText: grant.label }).getByText("Prévu", { exact: true })).toBeVisible()

  for (const operation of [...operations, grant]) await removeItem(page, operation.label)
})

test("études et carrière : examen validé reporté au calendrier, candidature à relancer", async ({ page }) => {
  const stamp = Date.now()
  const subject = `Matière e2e ${stamp}`
  const role = `Poste e2e ${stamp}`
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Rome" }).format(new Date())
  const remove = (name: string) => removeItem(page, name)
  await loginPersonal(page)

  // Examen validé avec mention : la note « 30L » est conservée et l'épreuve rejoint le calendrier.
  await menu(page).getByRole("button", { name: "Université et examens", exact: true }).click()
  await page.getByRole("button", { name: "Nouvelle matière" }).click()
  const exam = page.getByRole("dialog", { name: "Nouvelle matière" })
  await exam.getByLabel("Matière", { exact: true }).fill(subject)
  await exam.getByLabel("Statut").selectOption("Validé")
  await exam.getByLabel("CFU").fill("9")
  await exam.getByLabel("Note /30").fill("30L")
  await exam.getByLabel("Date de l'examen").fill(today)
  await exam.getByRole("button", { name: "Enregistrer" }).click()
  const row = page.getByRole("listitem").filter({ hasText: subject })
  await expect(row.getByText("30L", { exact: true })).toBeVisible()
  await expect(page.getByText("Aucun examen validé et noté")).toHaveCount(0)

  await menu(page).getByRole("button", { name: "Aujourd'hui", exact: true }).click()
  const appointments = page.getByRole("region", { name: "Mes rendez-vous" })
  await expect(appointments.getByText(`Examen : ${subject}`)).toBeVisible()
  await expect(appointments.getByText("Depuis mes examens")).toBeVisible()

  await menu(page).getByRole("button", { name: "Université et examens", exact: true }).click()
  await remove(subject)

  // Candidature envoyée dont la relance tombe aujourd'hui.
  await menu(page).getByRole("button", { name: "Carrière et candidatures", exact: true }).click()
  await page.getByRole("button", { name: "Nouvelle candidature" }).click()
  const application = page.getByRole("dialog", { name: "Nouvelle candidature" })
  await application.getByLabel("Entreprise et poste").fill(role)
  await application.getByLabel("Statut").selectOption("Envoyée")
  await application.getByLabel("Relance le").fill(today)
  await application.getByRole("button", { name: "Enregistrer" }).click()
  await expect(page.getByRole("listitem").filter({ hasText: role }).getByText("À relancer")).toBeVisible()
  await expect(page.getByText(/candidatures? à relancer aujourd'hui/)).toBeVisible()
  await remove(role)
})

test("journal, rubriques et sauvegarde : page retrouvée, rubrique masquée, fichier invalide refusé, restauration fidèle", async ({ page }) => {
  const moment = `Moment e2e ${Date.now()}`
  const settings = () => menu(page).getByRole("button", { name: "Réglages", exact: true }).click()
  const fileInput = page.getByLabel("Fichier de sauvegarde à restaurer")
  await loginPersonal(page)

  // Une rubrique masquée disparaît du menu, puis revient.
  await settings()
  const shown = page.getByRole("checkbox", { name: "Afficher « Habitudes » dans le menu" })
  await shown.click()
  await expect(menu(page).getByRole("button", { name: "Habitudes", exact: true })).toHaveCount(0)
  await shown.click()
  await expect(menu(page).getByRole("button", { name: "Habitudes", exact: true })).toBeVisible()
  await page.waitForLoadState("networkidle")

  // Sauvegarde de l'agenda tel qu'il est maintenant.
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Télécharger ma sauvegarde (JSON)" }).click()])
  const backup = await download.path()

  // Un fichier invalide est refusé sans rien modifier.
  await fileInput.setInputFiles({ name: "invalide.json", mimeType: "application/json", buffer: Buffer.from("ceci n'est pas une sauvegarde") })
  await expect(page.getByRole("alert").filter({ hasText: "L'agenda n'a pas été modifié." })).toBeVisible()

  // Une page de journal écrite après la sauvegarde se retrouve par mot-clé.
  await menu(page).getByRole("button", { name: "Mon journal", exact: true }).click()
  const field = page.getByRole("textbox", { name: "Le moment que je veux garder" })
  await field.fill(moment)
  await field.blur()
  await page.waitForLoadState("networkidle")
  await page.getByLabel("Rechercher dans mon journal").fill(moment)
  await expect(page.getByRole("button").filter({ hasText: moment })).toBeVisible()

  // La restauration remet l'agenda dans l'état de la sauvegarde : la page écrite depuis n'y est plus.
  await settings()
  await fileInput.setInputFiles(backup)
  await expect(page.getByText(/^Aperçu de la sauvegarde/)).toBeVisible()
  await page.getByRole("button", { name: "Remplacer mon agenda par cette sauvegarde" }).click()
  await page.getByRole("button", { name: "Remplacer", exact: true }).click()
  await expect(page.getByText("Agenda restauré.")).toBeVisible()
  await menu(page).getByRole("button", { name: "Mon journal", exact: true }).click()
  await expect(page.getByRole("textbox", { name: "Le moment que je veux garder" })).toHaveValue("")
  await page.reload()
  await expect(page.getByRole("textbox", { name: "Le moment que je veux garder" })).toHaveValue("")
})

test("agenda : le menu se réduit aux icônes, reste utilisable, et la déconnexion est en haut de page", async ({ page }) => {
  await loginPersonal(page)
  await page.getByRole("button", { name: "Réduire le menu latéral" }).click()
  await expect(menu(page).getByText("Au quotidien")).toHaveCount(0)
  await menu(page).getByRole("button", { name: "Tâches", exact: true }).click()
  await expect(page.getByRole("heading", { level: 1 })).toContainText("tâches", { ignoreCase: true })
  await page.reload()
  await page.getByRole("button", { name: "Ouvrir le menu latéral" }).click()
  await expect(menu(page).getByText("Au quotidien")).toBeVisible()

  await page.getByRole("banner").getByRole("button", { name: "Se déconnecter" }).click()
  await expect(page).toHaveURL(/\/login$/)
})

test("Kelenix : l'administrateur a « Aujourd'hui », « Calendrier » et « Mes révisions » dans son menu, pas les collaborateurs", async ({ page }) => {
  await login(page, OWNER)
  await goTo(page, "Aujourd'hui")
  await expect(page.getByRole("heading", { level: 2, name: "Bonjour Alex" })).toBeVisible()
  // L'accueil renvoie au calendrier ; les rubriques absentes de Kelenix n'y figurent pas.
  await expect(page.getByText("Habitudes du jour")).toHaveCount(0)
  await page.getByRole("button", { name: "Calendrier", exact: true }).last().click()
  await expect(page.getByRole("button", { name: "Nouveau rendez-vous" })).toBeVisible()
  await goTo(page, "Calendrier")
  await goTo(page, "Mes révisions")
  await expect(page.getByRole("button", { name: "Nouvelle séance" })).toBeVisible()

  await page.context().clearCookies()
  await login(page, COLLABORATOR)
  const nav = page.getByRole("navigation", { name: "Navigation principale" }).first()
  await expect(nav.getByRole("button", { name: "Calendrier", exact: true })).toHaveCount(0)
  await expect(nav.getByRole("button", { name: "Aujourd'hui", exact: true })).toHaveCount(0)
  await expect(nav.getByRole("button", { name: "Mes révisions", exact: true })).toHaveCount(0)
})

test("équipe : l'administrateur voit le compte personnel, sans pouvoir en changer le type", async ({ page }) => {
  await login(page, OWNER)
  await page.getByRole("button", { name: "Équipe et paramètres" }).first().click()
  const member = page.getByRole("dialog").getByRole("listitem").filter({ hasText: PERSONAL.email })
  await expect(member).toContainText("Espace personnel")
  await expect(member.getByRole("combobox")).toHaveCount(0)
})
