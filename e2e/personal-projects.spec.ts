import { expect, test } from "@playwright/test"
import { COLLABORATOR, goTo, login, logout, OWNER } from "./helpers"

test("projets 2027 : ajouter un projet avec son temps prévu, le cocher réalisé, le modifier, le supprimer, accès réservé", async ({ page }) => {
  const title = `Boutique en ligne ${Date.now().toString(36)}`

  await login(page, OWNER)
  await goTo(page, "Projets 2027")

  // 1. Ajout : nom obligatoire, temps prévu avec son unité.
  await page.getByRole("button", { name: "Ajouter un projet" }).first().click()
  const dialog = page.getByRole("dialog", { name: "Ajouter un projet" })
  await dialog.getByRole("button", { name: "Enregistrer" }).click()
  await expect(dialog.getByText("Le nom du projet est obligatoire.")).toBeVisible()
  await dialog.getByLabel("Nom du projet").fill(title)
  await dialog.getByLabel("Temps prévu (facultatif)").fill("3")
  await dialog.getByLabel("Unité").selectOption("months")
  await dialog.getByRole("button", { name: "Enregistrer" }).click()
  await expect(dialog).toBeHidden()

  const item = page.getByRole("list", { name: "Projets 2027" }).getByRole("listitem").filter({ hasText: title })
  await expect(item).toContainText("Temps prévu : 3 mois")

  // 2. Réalisé : la case se coche, la date s'affiche, et l'état survit au rechargement.
  await item.getByRole("checkbox", { name: `« ${title} » réalisé` }).click()
  await expect(item).toContainText("Réalisé le")
  await page.reload()
  await expect(item.getByRole("checkbox")).toBeChecked()

  // 3. Modification du temps prévu.
  await item.getByRole("button", { name: `Modifier « ${title} »` }).click()
  const edit = page.getByRole("dialog", { name: "Modifier le projet" })
  await edit.getByLabel("Temps prévu (facultatif)").fill("1")
  await edit.getByLabel("Unité").selectOption("weeks")
  await edit.getByRole("button", { name: "Enregistrer" }).click()
  await expect(item).toContainText("Temps prévu : 1 semaine")

  // 4. Suppression, après confirmation.
  await item.getByRole("button", { name: `Supprimer « ${title} »` }).click()
  await page.getByRole("alertdialog").getByRole("button", { name: "Supprimer" }).click()
  await expect(item).toHaveCount(0)
  await logout(page)

  // Espace réservé aux administrateurs.
  await login(page, COLLABORATOR)
  await expect(page.getByRole("navigation", { name: "Navigation principale" }).first().getByRole("button", { name: "Projets 2027" })).toHaveCount(0)
})
