import { strToU8, zipSync } from "fflate"
import { describe, expect, it } from "vitest"
import { documentXmlToText, docxToText } from "./docx"

const run = (text: string, props = "") => `<w:r>${props && `<w:rPr>${props}</w:rPr>`}<w:t xml:space="preserve">${text}</w:t></w:r>`
const paragraph = (...runs: string[]) => `<w:p><w:pPr><w:tabs><w:tab w:val="left"/></w:tabs></w:pPr>${runs.join("")}</w:p>`
const cell = (text: string, shading = "") =>
  `<w:tc><w:tcPr>${shading && `<w:shd w:val="clear" w:color="auto" w:fill="${shading}"/>`}</w:tcPr>${paragraph(run(text))}</w:tc>`
const document = (body: string) => `<?xml version="1.0"?><w:document><w:body>${body}</w:body></w:document>`

describe("lecture d'un .docx", () => {
  it("garde le texte, les paragraphes et les entités", () => {
    const xml = document(paragraph(run("Site &amp; boutique"), run(" — d&#233;but")) + paragraph(run("Maquettes")))
    expect(documentXmlToText(xml)).toBe("Site & boutique — début\nMaquettes")
  })

  it("note le surlignage, le fond, le barré et la couleur, en regroupant les passages identiques", () => {
    const xml = document(
      paragraph(
        run("Cadrage ", '<w:highlight w:val="green"/>'),
        run("validé", '<w:b/><w:highlight w:val="green"/>'),
        run(" puis "),
        run("Logo", '<w:strike/>'),
        run(" et "),
        run("SEO", '<w:shd w:val="clear" w:color="auto" w:fill="00ff00"/><w:color w:val="FF0000"/>'),
        run("normal", '<w:strike w:val="false"/><w:color w:val="000000"/>')
      )
    )
    expect(documentXmlToText(xml)).toBe(
      "[surligné green]Cadrage validé[/] puis [barré]Logo[/] et [surligné #00FF00, texte #FF0000]SEO[/]normal"
    )
  })

  it("rend les tableaux ligne par ligne, avec la couleur de fond des cellules", () => {
    const xml = document(`<w:tbl><w:tr>${cell("Maquettes")}${cell("100 %", "00B050")}</w:tr><w:tr>${cell("SEO")}${cell("0 %", "FFFFFF")}</w:tr></w:tbl>`)
    expect(documentXmlToText(xml)).toBe("Maquettes | [cellule #00B050]100 %[/] |\nSEO | 0 % |")
  })

  it("ouvre l'archive Word et refuse un fichier qui n'en est pas une", () => {
    const bytes = zipSync({ "word/document.xml": strToU8(document(paragraph(run("Bonjour")))) })
    expect(docxToText(bytes)).toBe("Bonjour")
    expect(() => docxToText(strToU8("pas un zip"))).toThrow("Document Word illisible")
  })
})
