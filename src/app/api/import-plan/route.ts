import Anthropic from "@anthropic-ai/sdk"
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod"
import { docxToText } from "@/lib/docx"
import { type Plan, planSchema } from "@/lib/schemas"
import { getViewer } from "@/lib/supabase/server"

// Découpage d'un projet par l'IA (Claude) : cahier des charges importé ou description à redécouper.
// La clé d'API reste sur le serveur ; seul un administrateur peut lancer l'analyse.

// Un long cahier des charges peut demander plusieurs minutes d'analyse.
export const maxDuration = 300

const MAX_BYTES = 20 * 1024 * 1024 // la requête vers l'API reste sous 32 Mo une fois le PDF encodé
const MAX_IMAGE_BYTES = 5 * 1024 * 1024 // limite de l'API par image (les photos sont réduites dans le navigateur)
const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"] as const
const DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"

// Consigne du cahier des charges du module, complétée par le contexte de l'agence.
const INSTRUCTIONS = `Tu es chef de projet technique. Découpe le projet en 4 à 7 phases, dans l'ordre réel de réalisation : cadrage et validation avec le client, conception (maquettes), développement, tests, sécurité, mise en ligne, formation du client et livraison. Mets 3 à 8 tâches par phase. Chaque tâche a un titre court qui commence par un verbe, un détail d'une phrase, une estimation en heures et une checklist de 2 à 5 étapes concrètes. Ne devine jamais : une tâche ou une étape n'est marquée faite que si le document le dit clairement ; pour une tâche en cours (par exemple « 60 % »), coche les étapes que le document donne comme terminées. Relève aussi ce que le document donne sur le client (raison sociale, e-mail, téléphone), les dates de démarrage et de livraison, la devise, le budget, l'échéancier, les paiements déjà reçus et, en notes, les conditions utiles qui n'ont pas d'autre place ; laisse vide ce qui n'y figure pas. Réponds uniquement en JSON.

Tu travailles pour Kelenix Tech, agence qui réalise des sites web, des applications mobiles, des SaaS, des automatisations IA et des formations. Rédige en français, sans tiret cadratin ni demi-cadratin : sépare avec une virgule, deux-points ou des parenthèses. Type du projet : site (site web), app (application mobile), saas, automation (automatisation IA), training (formation) ou other.`

const fail = (error: string, status = 400) => Response.json({ error }, { status })

/** Filet de sécurité si l'IA écrit quand même un tiret cadratin : « A — B » devient « A, B ». */
const noDash = (text: string) => text.replace(/\s*[—–]\s*/g, ", ")
function withoutDashes(plan: Plan): Plan {
  return {
    ...plan,
    title: noDash(plan.title),
    description: noDash(plan.description),
    notes: noDash(plan.notes),
    installments: plan.installments.map((i) => ({ ...i, label: noDash(i.label) })),
    phases: plan.phases.map((phase) => ({
      name: noDash(phase.name),
      tasks: phase.tasks.map((task) => ({
        ...task,
        title: noDash(task.title),
        detail: noDash(task.detail),
        checklist: task.checklist.map((item) => ({ ...item, label: noDash(item.label) })),
      })),
    })),
  }
}

export async function POST(request: Request) {
  const viewer = await getViewer()
  if (viewer?.role !== "owner") return fail("Réservé aux administrateurs.", 403)
  if (!process.env.ANTHROPIC_API_KEY)
    return fail("L'import par l'IA n'est pas encore configuré (clé ANTHROPIC_API_KEY manquante sur le serveur).", 503)

  const form = await request.formData().catch(() => null)
  if (!form) return fail("Requête invalide.")
  const file = form.get("file")
  const field = (name: string, max: number) => String(form.get(name) ?? "").trim().slice(0, max)
  const client = field("client", 120)
  const colorCode = field("colorCode", 200)
  // Redécoupage : titre et description du projet, sans fichier.
  const description = field("text", 20_000)

  let document: Anthropic.Beta.BetaContentBlockParam
  if (file instanceof File) {
    if (file.size > MAX_BYTES) return fail("Fichier trop lourd (20 Mo maximum).", 413)
    const bytes = new Uint8Array(await file.arrayBuffer())
    const base64 = () => Buffer.from(bytes).toString("base64")
    const name = file.name.toLowerCase()
    const image = IMAGE_TYPES.find((t) => t === file.type)
    if (file.type === "application/pdf" || name.endsWith(".pdf")) {
      document = { type: "document", source: { type: "base64", media_type: "application/pdf", data: base64() } }
    } else if (image) {
      if (file.size > MAX_IMAGE_BYTES) return fail("Photo trop lourde (5 Mo maximum).", 413)
      document = { type: "image", source: { type: "base64", media_type: image, data: base64() } }
    } else if (file.type === DOCX || name.endsWith(".docx")) {
      let text: string
      try {
        text = docxToText(bytes)
      } catch (error) {
        return fail((error as Error).message, 422)
      }
      document = {
        type: "text",
        text: `Cahier des charges (document Word converti en texte ; les mises en forme sont notées entre crochets et « [/] » ferme le passage) :\n\n${text}`,
      }
    } else if (file.type.startsWith("text/") || /\.(txt|md)$/.test(name)) {
      document = { type: "text", text: `Cahier des charges :\n\n${new TextDecoder().decode(bytes)}` }
    } else {
      return fail("Format non pris en charge : PDF, Word (.docx), texte ou photo du document.", 415)
    }
  } else if (description) {
    document = { type: "text", text: `Projet à redécouper, d'après sa description :\n\n${description}` }
  } else {
    return fail("Ajoutez le cahier des charges.")
  }

  const hints = [
    client && `Le client est « ${client} » : reprends ce nom.`,
    colorCode &&
      `Code couleur du document : « ${colorCode} ». Les passages marqués ainsi, ainsi que ceux barrés ou marqués 100 %, correspondent à des tâches déjà faites.`,
    "Découpe ce projet.",
  ].filter((hint): hint is string => !!hint)

  try {
    const message = await new Anthropic().beta.messages
      .stream({
        model: "claude-opus-5-5",
        max_tokens: 32_000,
        // Si le modèle décline la demande, l'API la confie à un autre modèle dans le même appel.
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
        output_config: { effort: "medium", format: betaZodOutputFormat(planSchema) },
        system: INSTRUCTIONS,
        messages: [{ role: "user", content: [document, ...hints.map((text) => ({ type: "text" as const, text }))] }],
      })
      .finalMessage()
    if (message.stop_reason === "refusal") return fail("L'IA a refusé d'analyser ce document.", 422)
    if (!message.parsed_output) return fail("L'IA n'a pas renvoyé de découpage exploitable. Réessayez.", 502)
    return Response.json({ plan: { ...withoutDashes(message.parsed_output), source_file: file instanceof File ? file.name.slice(0, 255) : undefined } })
  } catch (error) {
    if (error instanceof Anthropic.RateLimitError) return fail("Le service d'IA est saturé : réessayez dans une minute.", 429)
    if (error instanceof Anthropic.AuthenticationError) return fail("Clé d'API Anthropic refusée : vérifiez ANTHROPIC_API_KEY.", 502)
    if (error instanceof Anthropic.BadRequestError) return fail("L'IA n'a pas pu lire ce document (trop long ou illisible).", 422)
    console.error("Import du cahier des charges :", error)
    return fail("L'analyse par l'IA a échoué. Réessayez.", 502)
  }
}
