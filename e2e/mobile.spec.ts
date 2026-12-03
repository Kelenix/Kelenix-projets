import { expect, test, type Page } from "@playwright/test"
import { login, OWNER, searchProject } from "./helpers"

/**
 * Rien ne doit dépasser la largeur de l'écran. On compare à la largeur émulée : sur mobile, une page
 * trop large fait dézoomer le navigateur et `innerWidth` grandit avec elle.
 */
async function expectNoOverflow(page: Page) {
  const width = page.viewportSize()!.width
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
}

test("mobile : navigation compacte, fiche projet empilée et statut modifiable depuis le détail", async ({ page }) => {
  await login(page, OWNER)
  const nav = page.getByRole("navigation", { name: "Navigation principale" }).last()
  await expect(nav).toBeVisible()
  await page.screenshot({ path: "test-results/screens/mobile-overview.png", fullPage: true })

  await nav.getByRole("button", { name: "Projets clients" }).click()
  await expect(page.getByRole("heading", { level: 1, name: "Projets clients", exact: true })).toBeVisible()
  await expectNoOverflow(page)
  await searchProject(page, "Site e-commerce (démo)")
  await page.getByRole("region", { name: "Liste des projets" }).getByRole("button", { name: /Site e-commerce \(démo\)/ }).click()
  const sheet = page.getByRole("region", { name: "Fiche du projet Site e-commerce (démo)" })
  await expect(sheet.getByRole("heading", { level: 2 })).toBeInViewport()
  await expectNoOverflow(page)
  await sheet.getByRole("tab", { name: "Paiements", exact: true }).click()
  await expectNoOverflow(page)
  await sheet.getByRole("tab", { name: "Suivi", exact: true }).click()
  await expect(sheet.getByRole("tablist", { name: "Vue du temps passé" })).toBeVisible()
  await expectNoOverflow(page)
  await sheet.getByRole("tab", { name: "Liste" }).click()
  await expectNoOverflow(page)
  await page.screenshot({ path: "test-results/screens/mobile-project.png", fullPage: true })

  await page
    .getByRole("button", { name: "Atelier de cadrage" })
    .or(page.getByRole("button", { name: "Rédiger les mentions légales" }))
    .filter({ visible: true })
    .first()
    .click()
  const detail = page.getByRole("dialog")
  const status = detail.getByLabel("Statut")
  const original = await status.inputValue()
  const next = original === "in_progress" ? "todo" : "in_progress"
  await status.selectOption(next)
  await expect(status).toHaveValue(next)
  await page.screenshot({ path: "test-results/screens/mobile-task.png" })
  await status.selectOption(original)
  await expect(status).toHaveValue(original)
})
