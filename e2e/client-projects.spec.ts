import { expect, test } from "@playwright/test"
import { goTo, login, openProject, OWNER } from "./helpers"

const SHOP = "Site e-commerce (démo)"

test("projets clients : indicateurs, filtre « reste à payer », paiement d'une échéance", async ({ page }) => {
  await login(page, OWNER)
  await goTo(page, "Projets clients")
  for (const label of ["Projets actifs", "Encaissé", "Reste à encaisser", "À surveiller"]) await expect(page.getByText(label, { exact: true })).toBeVisible()

  const list = page.getByRole("region", { name: "Liste des projets" })
  await list.getByRole("button", { name: "Avec un reste à payer", exact: true }).click()
  await expect(list.getByRole("button", { name: /Site e-commerce \(démo\)/ })).toBeVisible()
  await expect(list.getByRole("button", { name: /Boutique en ligne \(démo\)/ })).toHaveCount(0)

  // Budget 4 800 €, acompte de 1 440 € déjà réglé : l'étape intermédiaire (1 920 €) est marquée payée.
  const sheet = await openProject(page, SHOP, "Paiements")
  const step = sheet.getByRole("listitem").filter({ has: page.getByRole("button", { name: "Supprimer l'échéance « Étape intermédiaire (40 %) »" }) })
  await step.getByRole("button", { name: "Marquer payé" }).click()
  const dialog = page.getByRole("dialog")
  await expect(dialog.getByLabel("Montant (EUR)")).toHaveValue("1920,00")
  await dialog.getByRole("button", { name: "Enregistrer le paiement" }).click()
  await expect(page.getByText("Payé · reste 1 440,00 €")).toBeVisible()
  await expect(step).toContainText("Réglé")
  await expect(sheet.getByRole("definition").nth(2)).toHaveText("1 440,00 €")

  // Retour à l'état initial : suppression du paiement enregistré.
  const payment = sheet.getByRole("listitem").filter({ hasText: "Étape intermédiaire (40 %)" }).filter({ has: page.getByRole("button", { name: /^Supprimer le paiement/ }) })
  await payment.getByRole("button", { name: /^Supprimer le paiement/ }).click()
  await page.getByRole("alertdialog").getByRole("button", { name: "Supprimer" }).click()
  await expect(step.getByRole("button", { name: "Marquer payé" })).toBeVisible()
  await expect(sheet.getByRole("definition").nth(2)).toHaveText("3 360,00 €")
})

test("projets clients : notes enregistrées automatiquement, récapitulatif copié pour le client", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"])
  await login(page, OWNER)

  const sheet = await openProject(page, SHOP, "Notes")
  const notes = sheet.getByLabel("Notes internes")
  const original = await notes.inputValue()
  const edited = `${original}\nCode du portail : voir le coffre-fort.`
  const saved = page.waitForResponse((r) => r.url().includes("/project_billing") && r.request().method() === "PATCH")
  await notes.fill(edited)
  expect((await saved).ok()).toBe(true)
  await expect(page.getByRole("status").filter({ hasText: "Synchronisé" })).toBeAttached()
  await page.reload()
  await sheet.getByRole("tab", { name: "Notes", exact: true }).click()
  await expect(notes).toHaveValue(edited)
  const restored = page.waitForResponse((r) => r.url().includes("/project_billing") && r.request().method() === "PATCH")
  await notes.fill(original)
  await notes.blur()
  expect((await restored).ok()).toBe(true)

  await sheet.getByRole("button", { name: "Copier le récapitulatif pour le client" }).click()
  await expect(page.getByText("Récapitulatif copié")).toBeVisible()
  // Espaces fines, insécables et fins de ligne (\r\n sous Windows) ramenés à un espace.
  const recap = (await page.evaluate(() => navigator.clipboard.readText())).replace(/\s+/g, " ")
  expect(recap).toContain(`Voici le point sur votre projet « ${SHOP} »`)
  expect(recap).toContain("• Budget : 4 800,00 €")
  expect(recap).toContain("• Reste à régler : 3 360,00 €")
  expect(recap).toContain("Acompte au démarrage (30 %) : 1 440,00 €")
  expect(recap).toMatch(/Merci pour votre confiance, Alex — Kelenix Tech$/)
})

test("projets clients : import d'un cahier des charges (IA simulée)", async ({ page }) => {
  const title = `Import E2E ${Date.now().toString(36)}`
  await login(page, OWNER)
  // L'appel à l'IA est simulé : le test vérifie l'envoi du fichier et la création du projet.
  let sent = ""
  await page.route("**/api/import-plan", async (route) => {
    sent = route.request().postDataBuffer()?.toString("utf8") ?? ""
    await route.fulfill({
      json: {
        plan: {
          client: "",
          title,
          kind: "site",
          description: "Site vitrine de l'hôtel avec réservation.",
          source_file: "cahier.docx",
          phases: [
            { name: "Cadrage", tasks: [{ title: "Atelier de lancement", detail: "", hours: 2, done: true }] },
            { name: "Réalisation", tasks: [{ title: "Pages et réservation", detail: "Accueil, chambres, contact.", hours: 6.5, done: false }] },
          ],
        },
      },
    })
  })

  await goTo(page, "Projets clients")
  await page.getByRole("button", { name: "Importer un cahier des charges" }).click()
  const dialog = page.getByRole("dialog")
  await dialog.locator('input[type="file"]').setInputFiles({
    name: "cahier.docx",
    mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    buffer: Buffer.from("cahier des charges"),
  })
  await expect(dialog.getByText("cahier.docx")).toBeVisible()
  await dialog.getByLabel("Nom du client (facultatif)").fill("Hôtel Akwa")
  await expect(dialog.getByLabel("Code couleur")).toHaveValue("vert = déjà réalisé")
  await dialog.getByRole("button", { name: "Analyser le document" }).click()

  await expect(page.getByText(`Projet créé : ${title} (2 tâches en 2 phases).`)).toBeVisible()
  expect(sent).toContain('filename="cahier.docx"')
  expect(sent).toContain("Hôtel Akwa")
  expect(sent).toContain("vert = déjà réalisé")
  const sheet = page.getByRole("region", { name: `Fiche du projet ${title}` })
  await expect(sheet).toContainText("1/2 tâches faites · 50 % · 8,5 h estimées · reste 6,5 h")
  await expect(sheet.getByText("Source : cahier.docx")).toBeVisible()
  await expect(sheet.getByRole("region", { name: "Phase Cadrage" })).toContainText("Atelier de lancement")
  await expect(sheet.getByRole("region", { name: "Phase Réalisation" })).toContainText("Pages et réservation")

  await sheet.getByRole("button", { name: "Supprimer", exact: true }).click()
  await page.getByRole("alertdialog").getByRole("button", { name: "Supprimer définitivement" }).click()
  await expect(sheet).toHaveCount(0)
})
