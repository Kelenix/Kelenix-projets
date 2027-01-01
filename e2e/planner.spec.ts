import { expect, test, type Page } from "@playwright/test"
import { login, OWNER } from "./helpers"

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
  await expect(page.getByText("Finances")).toHaveCount(0)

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

test("équipe : l'administrateur voit le compte personnel, sans pouvoir en changer le type", async ({ page }) => {
  await login(page, OWNER)
  await page.getByRole("button", { name: "Équipe et paramètres" }).first().click()
  const member = page.getByRole("dialog").getByRole("listitem").filter({ hasText: PERSONAL.email })
  await expect(member).toContainText("Espace personnel")
  await expect(member.getByRole("combobox")).toHaveCount(0)
})
