import { useEffect, useState } from "react"
import { Copy } from "lucide-react"
import { readFile } from "../../lib/files.js"
import { formats } from "../../lib/file-types.js"
import { download, layout, pdf } from "./documents.js"

export function CopyPrompt({ text }) {
  const [message, set] = useState("")
  return (
    <details>
      <summary>Prompt for your AI model</summary>
      <textarea aria-label="Tailoring prompt" readOnly value={text} onClick={(e) => e.target.select()} />
      <button
        type="button"
        className="secondary-button"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(text)
            set("Copied")
          } catch {
            set("Select the prompt and copy manually")
          }
        }}
      >
        <Copy />
        {message || "Copy prompt"}
      </button>
    </details>
  )
}
export async function exportPdf(doc) {
  try {
    download(new Blob([await pdf(doc)], { type: "application/pdf" }), (doc.name || "Resume") + ".pdf")
  } catch (e) {
    alert(e.message)
  }
}
export async function exportDocument(doc, app) {
  if (!doc.file) return exportPdf(doc)
  try {
    const bytes = await readFile(doc)
    download(new Blob([bytes], { type: formats[doc.format] }), doc.name + "." + doc.format.toLowerCase())
  } catch (e) {
    alert(e.message)
  }
}

export function Paper({ doc, first = false }) {
  const [pages, show] = useState([]),
    [error, fail] = useState("")
  useEffect(() => {
    let active = true
    const t = setTimeout(
      async () => {
        try {
          const result = await layout(doc)
          if (active) {
            show(result.pages)
            fail("")
          }
        } catch (e) {
          if (active) fail(e.message)
        }
      },
      first ? 0 : 160,
    )
    return () => {
      active = false
      clearTimeout(t)
    }
  }, [doc.source, doc.template, first])
  if (error) return <p role="alert">{error}</p>
  if (!pages.length) return <div className="paper" />
  return (first ? pages.slice(0, 1) : pages).map((ops, i) => (
    <svg
      key={i}
      className="paper"
      viewBox="0 0 595 842"
      role="img"
      aria-label={doc.template + " preview, page " + (i + 1)}
    >
      {ops.map((op, k) =>
        op.w ? (
          <rect key={k} x={op.x} y={op.y} width={op.w} height={op.h} fill={op.fill} />
        ) : (
          <text
            key={k}
            x={op.x}
            y={op.y}
            fill={op.fill}
            fontFamily={
              op.font.name.startsWith("Times") ? "'Times New Roman',serif" : "Arial,sans-serif"
            }
            fontWeight={op.font.name.includes("Bold") ? 700 : 400}
            fontSize={op.size}
            textLength={op.width}
            lengthAdjust="spacingAndGlyphs"
          >
            {op.value}
          </text>
        ),
      )}
    </svg>
  ))
}
