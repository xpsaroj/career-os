import { marked } from "marked"
import { parseFragment } from "parse5"
import { encode } from "../../lib/file-types.js"

const escape = (text) =>
  text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;")
const allowed = new Set(
  "p strong b i em u s del ol ul li blockquote code pre h1 h2 h3 h4 h5 h6 a span br hr".split(" "),
)
export function emailContent(source) {
  const root = parseFragment(marked.parse(source, { breaks: true }))
  function render(node, depth = 0) {
    if (node.nodeName === "#text") return [escape(node.value), node.value]
    const tag = node.tagName
    if (depth > 80 || ["script", "style", "iframe", "svg", "math", "object", "template"].includes(tag))
      return ["", ""]
    let index = 0
    const children = (node.childNodes || []).map((child) => {
      const part = render(child, depth + 1)
      if (child.tagName === "li") part[1] = (tag === "ol" ? ++index + ". " : "• ") + part[1]
      return part
    })
    const html = children.map((c) => c[0]).join("")
    let plain = children.map((c) => c[1]).join("")
    if (!allowed.has(tag)) return [html, plain]
    if (tag === "br" || tag === "hr") return ["<" + tag + ">", "\n"]
    const attr = (name) => node.attrs.find((a) => a.name === name)?.value || ""
    let attributes = ""
    if (tag === "a") {
      const url = attr("href")
      if (!/^(https?:\/\/|mailto:)[^\s]+$/i.test(url)) return [html, plain]
      attributes = ' href="' + escape(url) + '" rel="noopener noreferrer" target="_blank"'
      if (plain !== url && "mailto:" + plain !== url) plain += " (" + url + ")"
    }
    if (tag === "span" && /^(color:#[a-f0-9]{6}|font-size:(12|16|20)px)$/i.test(attr("style")))
      attributes = ' style="' + attr("style") + '"'
    if (tag === "p") plain += "\n"
    return ["<" + tag + attributes + ">" + html + "</" + tag + ">", plain]
  }
  const [html, text] = render(root)
  return { html, text: text.trim() }
}

export function emailFile(draft, content, files) {
  const clean = (s) => String(s || "").replace(/[\x00-\x1f\x7f]/g, " ")
  const b64 = (bytes) =>
    encode(bytes)
      .match(/.{1,76}/g)
      ?.join("\r\n") || ""
  const bytes = (s) => new TextEncoder().encode(s)
  const subject = Array.from(clean(draft.subject))
    .reduce((a, c, i) => {
      if (i % 11 === 0) a.push("")
      a[a.length - 1] += c
      return a
    }, [])
    .map((s) => "=?UTF-8?B?" + encode(bytes(s)) + "?=")
    .join("\r\n ")
  const mix = "mixed-" + crypto.randomUUID(),
    alt = "body-" + crypto.randomUUID()
  const lines = [
    "X-Unsent: 1",
    ...["To", "Cc", "Bcc"]
      .filter((h) => draft[h.toLowerCase()])
      .map((h) => h + ": " + clean(draft[h.toLowerCase()])),
    "Subject: " + subject,
    "MIME-Version: 1.0",
    'Content-Type: multipart/mixed; boundary="' + mix + '"',
    "",
    "--" + mix,
    'Content-Type: multipart/alternative; boundary="' + alt + '"',
    "",
  ]
  for (const [type, body] of [
    ["plain", content.text],
    ["html", content.html],
  ])
    lines.push(
      "--" + alt,
      "Content-Type: text/" + type + "; charset=UTF-8",
      "Content-Transfer-Encoding: base64",
      "",
      b64(bytes(body)),
    )
  lines.push("--" + alt + "--")
  for (const file of files) {
    const name = clean(file.name).replace(/["\\/]/g, "_")
    const mime = /^[\w.+-]+\/[\w.+-]+$/.test(file.type) ? file.type : "application/octet-stream"
    lines.push(
      "--" + mix,
      "Content-Type: " + mime,
      "Content-Transfer-Encoding: base64",
      'Content-Disposition: attachment; filename="' + name.replace(/[^ -~]/g, "_") + '";',
      " filename*=UTF-8''" + encodeURIComponent(name).replaceAll("'", "%27"),
      "",
      b64(file.bytes),
    )
  }
  lines.push("--" + mix + "--", "")
  return new Blob([lines.join("\r\n")], { type: "message/rfc822" })
}
