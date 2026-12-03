import { strFromU8, unzipSync } from "fflate"

/**
 * Texte d'un document Word (.docx), avec les mises en forme qui portent le code couleur du client
 * notées entre crochets : « [surligné green]Maquettes[/] », « [barré]…[/] », « [cellule #00B050]…[/] ».
 */
export function docxToText(bytes: Uint8Array) {
  let xml: Uint8Array | undefined
  try {
    xml = unzipSync(bytes, { filter: (f) => f.name === "word/document.xml" })["word/document.xml"]
  } catch {}
  if (!xml) throw new Error("Document Word illisible (seul le format .docx est pris en charge).")
  return documentXmlToText(strFromU8(xml))
}

const TOKEN = /<w:tc>|<w:tcPr>[\s\S]*?<\/w:tcPr>|<\/w:tc>|<\/w:tr>|<\/w:p>|<w:r(?: [^>]*)?>[\s\S]*?<\/w:r>/g
const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" }

export function documentXmlToText(xml: string) {
  let out = ""
  let open = "" // mises en forme du passage en cours
  let inCell = false
  let cell = "" // couleur de fond de la cellule de tableau en cours
  const close = () => {
    if (open) out += "[/]"
    open = ""
  }

  for (const [token] of xml.matchAll(TOKEN)) {
    if (token === "<w:tc>") inCell = true
    else if (token.startsWith("<w:tcPr>")) cell = fill(token) ? `cellule #${fill(token)}` : ""
    else if (token === "</w:tc>") {
      close()
      out = `${out.trimEnd()} | `
      inCell = false
      cell = ""
    } else if (token === "</w:tr>" || token === "</w:p>") {
      close()
      out += token === "</w:p>" && inCell ? " " : "\n"
    } else {
      const text = runText(token)
      if (!text) continue
      const marks = [...runMarks(token), cell].filter(Boolean).join(", ")
      if (marks !== open) {
        close()
        if (marks) out += `[${marks}]`
        open = marks
      }
      out += text
    }
  }
  close()
  return out
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
}

/** Couleur de fond (hors blanc et automatique). */
function fill(xml: string) {
  const value = xml.match(/<w:shd [^>]*w:fill="([0-9A-Fa-f]{6})"/)?.[1]
  return value && !/^f{6}$/i.test(value) ? value.toUpperCase() : ""
}

function runMarks(run: string) {
  const props = run.match(/<w:rPr>([\s\S]*?)<\/w:rPr>/)?.[1] ?? ""
  const highlight = props.match(/<w:highlight w:val="(\w+)"/)?.[1]
  const color = props.match(/<w:color w:val="([0-9A-Fa-f]{6})"/)?.[1]
  return [
    highlight && highlight !== "none" && `surligné ${highlight}`,
    fill(props) && `surligné #${fill(props)}`,
    /<w:d?strike(?: w:val="(?:true|1|on)")?\s*\/>/.test(props) && "barré",
    color && color !== "000000" && `texte #${color.toUpperCase()}`,
  ].filter(Boolean) as string[]
}

function runText(run: string) {
  let text = ""
  for (const [token, value] of run.matchAll(/<w:t(?: [^>]*)?>([^<]*)<\/w:t>|<w:tab\/>|<w:br\b[^>]*\/>/g)) {
    text += value !== undefined ? decode(value) : token.startsWith("<w:tab") ? "\t" : "\n"
  }
  return text
}

function decode(text: string) {
  return text.replace(/&(amp|lt|gt|quot|apos|#\d+|#x[0-9a-fA-F]+);/g, (_, entity: string) =>
    entity[0] === "#"
      ? String.fromCodePoint(entity[1] === "x" ? parseInt(entity.slice(2), 16) : Number(entity.slice(1)))
      : ENTITIES[entity]
  )
}
