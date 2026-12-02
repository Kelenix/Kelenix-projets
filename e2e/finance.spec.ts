import { readFile } from "node:fs/promises"
import { expect, test, type Page } from "@playwright/test"
import { COLLABORATOR, goTo, login, logout, OWNER } from "./helpers"

const euros = (text: string) => new RegExp(text.replace(/ /g, "\\s?").replace(/,/g, ",") + "\\s€")

/** Saisit une répartition pour le seul mois affiché (n'affecte aucun autre mois, donc aucune autre exécution). */
async function setMonthRule(page: Page, rule: [number, number, number, number]) {
  await page.getByRole("tab", { name: "Répartition" }).click()
  for (const [i, label] of ["Croissance", "Stabilité", "Essentiels", "Récompense"].entries())
    await page.getByLabel(`Pourcentage ${label}`).fill(String(rule[i]))
  await page.getByLabel("S'applique à").selectOption("only")
  await page.getByRole("button", { name: "Enregistrer la répartition" }).click()
  await expect(page.getByText("utilise une répartition qui lui est propre")).toBeVisible()
}

test("finances : répartition, revenu, dépense typée, mise à jour partout, épargne, historique, export, accès réservé", async ({ page }) => {
  test.setTimeout(150_000)
  // Mois passé tiré au hasard : les opérations de ce test n'interfèrent avec aucune autre exécution.
  const year = 1990 + Math.floor(Math.random() * 30)
  const month = `${year}-${String(1 + Math.floor(Math.random() * 12)).padStart(2, "0")}`
  const id = Date.now().toString(36)

  await login(page, OWNER)
  await goTo(page, "Finances")
  await page.getByLabel("Choisir le mois").fill(month)
  await expect(page.getByText(/Aucune opération en/)).toBeVisible()

  // 1. Répartition du mois : total contrôlé à 100 %.
  await page.getByRole("tab", { name: "Répartition" }).click()
  await page.getByLabel("Pourcentage Croissance").fill("31")
  await expect(page.getByText("la somme doit être égale à 100 %")).toBeVisible()
  await expect(page.getByRole("button", { name: "Enregistrer la répartition" })).toBeDisabled()
  await setMonthRule(page, [30, 10, 50, 10])

  // 2. Revenu, ajouté depuis le bouton unique en haut de page : réparti automatiquement.
  await page.getByRole("button", { name: "Ajouter un revenu" }).click()
  const income = page.getByRole("dialog", { name: "Ajouter un revenu" })
  await income.getByLabel("Montant (€)").fill("1 400")
  await income.getByLabel("Source").fill(`Salaire ${id}`)
  await income.getByRole("button", { name: "Enregistrer" }).click()
  await expect(income).toBeHidden()
  await page.getByRole("tab", { name: "Revenus" }).click()
  await expect(page.getByRole("list", { name: "Revenus du mois" })).toContainText(`Salaire ${id}`)
  await expect(page.getByText(/Croissance \(30 %\)/).locator("..")).toContainText(euros("420,00"))

  // 3. Dépense : le type se choisit parmi les 4 enveloppes décrites ; la légende est sur l'onglet Dépenses.
  await page.getByRole("button", { name: "Ajouter une dépense" }).click()
  const expense = page.getByRole("dialog", { name: "Ajouter une dépense" })
  await expense.getByLabel("Montant (€)").fill("200")
  await expense.getByLabel("Date").fill(`${month}-10`)
  await expense.getByLabel("Description").fill(`Courses ${id}`)
  await expense.getByRole("radio", { name: /Essentiels/ }).check()
  await expense.getByRole("button", { name: "Enregistrer" }).click()
  await expect(expense).toBeHidden()
  await page.getByRole("tab", { name: "Dépenses" }).click()
  await expect(page.getByRole("list", { name: "Liste des dépenses" })).toContainText(`Courses ${id}`)
  await expect(page.getByText("Payer l'indispensable du quotidien.")).toBeVisible()
  await expect(page.getByText(/200,00\s€ \/ 700,00\s€/)).toBeVisible()

  // 4. Nouvelle répartition : les budgets se recalculent dans tous les onglets.
  await setMonthRule(page, [25, 15, 40, 20])
  await page.getByRole("tab", { name: "Dépenses" }).click()
  await expect(page.getByText(/200,00\s€ \/ 560,00\s€/)).toBeVisible()
  await page.getByRole("tab", { name: "Vue d'ensemble" }).click()
  await expect(page.getByRole("region", { name: /Vos enveloppes/ })).toContainText(/200,00\s€ \/ 560,00\s€/)

  // 5. Fonds d'urgence : versement daté du mois.
  await page.getByRole("tab", { name: "Épargne et investissements" }).click()
  await page.getByRole("button", { name: "Versement", exact: true }).click()
  const deposit = page.getByRole("dialog", { name: "Versement sur le fonds d'urgence" })
  await deposit.getByLabel("Montant (€)").fill("150")
  await deposit.getByLabel("Date").fill(`${month}-12`)
  await deposit.getByLabel("Note (facultatif)").fill(`Réserve ${id}`)
  await deposit.getByRole("button", { name: "Enregistrer" }).click()
  await expect(page.getByRole("list", { name: "Mouvements du fonds d'urgence" })).toContainText(`Réserve ${id}`)

  // 6. Vue d'ensemble cohérente avec les opérations.
  await page.getByRole("tab", { name: "Vue d'ensemble" }).click()
  const overview = page.getByRole("tabpanel")
  await expect(overview.getByText("Revenus reçus", { exact: true }).locator("..")).toContainText(euros("1 400,00"))
  await expect(overview.getByText("Dépenses", { exact: true }).first().locator("..")).toContainText(euros("200,00"))

  // 7. Historique : le mois est renseigné ; export CSV.
  await page.getByRole("tab", { name: "Historique" }).click()
  await page.getByRole("tabpanel").getByLabel("Année").selectOption(String(year))
  const history = page.getByRole("table", { name: `Historique financier ${year}` })
  await expect(history).toContainText(euros("1 400,00"))
  const [csv] = await Promise.all([page.waitForEvent("download"), page.getByRole("group", { name: "Exporter l'historique" }).getByRole("button", { name: "CSV" }).click()])
  const content = await readFile((await csv.path())!, "utf8")
  expect(content).toContain("Revenu (€)")
  expect(content).toContain("1400")
  await logout(page)

  // Espace réservé aux administrateurs.
  await login(page, COLLABORATOR)
  await expect(page.getByRole("navigation", { name: "Navigation principale" }).first().getByRole("button", { name: "Finances" })).toHaveCount(0)
})
