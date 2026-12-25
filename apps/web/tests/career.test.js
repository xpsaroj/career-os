import test from "node:test"
import assert from "node:assert/strict"
import { build } from "esbuild"
import { PDFDocument } from "pdf-lib"
import { pdf, templates, parse, promptFor } from "../src/features/documents/documents.js"
import { seed, example, offset } from "../src/lib/data.js"
import { suggestion, analysisPrompt } from "../src/features/mail/ai.js"
import { createRequire } from "node:module"
const doc = { source: JSON.stringify(example) }
test("PDF templates generate valid one-page documents", async () => {
  for (const template of templates) {
    const bytes = await pdf({ ...doc, template })
    assert.equal(Buffer.from(bytes.slice(0, 5)).toString(), "%PDF-")
    assert.equal((await PDFDocument.load(bytes)).getPageCount(), 1)
  }
  assert.throws(() => parse("{}"))
})
test("Compose links safely prefill Gmail without sending", async () => {
  const { composeURL, conversationURL, mailPrompt } = await import("../src/features/mail/mail-tools.js")
  const draft = {
    to: "jobs+remote@example.org",
    subject: "Re: Design & ops",
    body: "Résumé? #1\nHello & thanks!",
    received: "Pick a time",
    reply: true,
  }
  const url = new URL(composeURL(draft))
  assert.equal(url.origin, "https://mail.google.com")
  for (const [k, v] of Object.entries({ to: draft.to, su: draft.subject, body: draft.body }))
    assert.equal(url.searchParams.get(k), v)
  assert.match(conversationURL(draft), /#search\/jobs%2Bremote/)
  assert.match(mailPrompt(null, null, draft), /Pick a time/)
})
test("Uploads validate file headers and size", async () => {
  const { checkFile } = await import("../src/lib/file-types.js")
  const bytes = await pdf(doc)
  checkFile(bytes, "PDF")
  assert.throws(() => checkFile(bytes, "DOCX"))
  assert.throws(() => checkFile(new Uint8Array(5242881), "PDF"))
})
test("CV tailoring preserves research sections and generates a PDF", async () => {
  const { cvExample } = await import("../src/lib/data.js")
  const cv = { kind: "CV", source: JSON.stringify(cvExample) }
  assert.match(promptFor(null, cv), /Preserve publications/)
  const document = await PDFDocument.load(await pdf(cv))
  assert.match(document.getTitle(), /CV$/)
})
test("Prompts and suggestion validation", () => {
  const job = { company: "TestCo", role: "Engineer", description: "Build APIs" }
  assert.match(promptFor(job, doc, true), /Build APIs/)
  assert.match(analysisPrompt(job, { subject: "Interview", body: "Hello", date: Date.now() }), /Hello/)
  assert.equal(suggestion('{"summary":"ok","status":"unknown"}').status, "")
  assert.throws(() => suggestion("{}"))
  assert.equal(offset(1, new Date(2026, 11, 31)), "2027-01-01")
})
test("React renders all main screens and dialogs", async () => {
  const code = `import React from 'react'
 import { WorkspaceProvider, useWorkspace } from './src/features/workspace/workspace-provider.jsx'
 import {DocumentEditor} from './src/features/documents/document-editor.jsx'
 import WorkspaceDialog from './src/features/workspace/workspace-dialog.jsx'
 import Applications from './src/app/(workspace)/applications/page.jsx'
 import Suggestions from './src/app/(workspace)/suggestions/page.jsx'
 import Calendar from './src/app/(workspace)/calendar/page.jsx'
 import Mail from './src/app/(workspace)/mail/page.jsx'
 import Resumes from './src/app/(workspace)/resumes/page.jsx'
 import Settings from './src/app/(workspace)/settings/page.jsx'
 import {seed} from './src/lib/data.js'
 import {renderToString} from 'react-dom/server'
 const pages = {Applications, Suggestions, Calendar, Mail, "Resumes & CVs": Resumes, Settings}
 function Screen({page,modal}) {
   const app = useWorkspace()
   if (page === "editor") return <DocumentEditor options={modal} />
   const Page = pages[page]
   return modal ? <WorkspaceDialog app={app} modal={modal} /> : <Page />
 }
 module.exports=(page,modal)=>renderToString(
   <WorkspaceProvider connection={{user:{id:"test",email:"me@example.org"},snapshot:{data:seed(),revision:1}}}>
     <Screen page={page} modal={modal}/>
   </WorkspaceProvider>
 )`
  const out = await build({
    stdin: { contents: code, loader: "jsx", resolveDir: process.cwd() },
    tsconfig: "jsconfig.json",
    jsx: "automatic",
    write: false,
    platform: "node",
    bundle: true,
    format: "cjs",
    packages: "external",
    loader: { ".svg": "dataurl", ".css": "empty" },
  })
  const module = {}
  new Function("module", "require", out.outputFiles[0].text)(module, createRequire(import.meta.url))
  for (const p of ["Suggestions", "Calendar", "Mail", "Resumes & CVs", "Applications", "Settings"]) {
    const html = module.exports(p)
    assert.ok(html.includes("<h1>" + p.replace("&", "&amp;") + "</h1>"))
    if (p === "Settings") {
      assert.match(html, /Install CareerOS/)
      assert.doesNotMatch(html, /backup/i)
    }
    if (p === "Applications") {
      assert.match(html, /GitHub/)
      assert.match(html, /Clear examples/)
    }
  }
  for (const options of [{}, { kind: "CV" }, { template: "Systems", example: "1" }]) {
    const html = module.exports("editor", options)
    assert.doesNotMatch(html, /<dialog/)
    assert.match(html, /Live preview/)
    assert.match(html, options.kind === "CV" ? /New CV/ : /New resume/)
    if (options.example) assert.match(html, /Systems example/)
  }
  for (const type of [
    "day",
    "search",
    "custom",
    "event",
    "company",
    "job",
    "compose",
    "block",
    "upload",
  ]) {
    const modal = {
      type,
      item: {
        date: offset(),
        messages: [{ id: "1", from: "A", date: Date.now(), subject: "test", body: "test" }],
      },
    }
    const rendered = module.exports("Applications", modal)
    assert.match(rendered, /<dialog/)
    if (type === "compose") {
      assert.match(rendered, /Attach files/)
      assert.match(rendered, /Markdown/)
      assert.match(rendered, /Copy formatted/)
      assert.match(rendered, /Open in Gmail/)
      assert.match(rendered, /aria-label="Full screen"/)
    }
    if (type === "upload") assert.match(rendered, /Upload resume or CV/)
    if (type === "search") assert.match(rendered, /class="results".*class="logo github"/s)
  }
})
test("Sample resumes fill one page, long text wraps, previous layouts still open", async () => {
  const { samples } = await import("../src/features/documents/samples.js")
  const { layout, templateName } = await import("../src/features/documents/documents.js")
  for (const template of templates) {
    const source = JSON.stringify(samples[template])
    const { pages } = await layout({ template, source })
    assert.equal(pages.length, 1)
    assert.ok(pages[0].at(-1).y > 650)
    for (const op of pages[0]) assert.ok(op.x + (op.width || op.w) < 560 && op.y < 810)
  }
  assert.deepEqual(["Classic", "Engineering", "Graduate"].map(templateName), templates)
  const { pages } = await layout({
    source: JSON.stringify({
      ...example,
      sections: [{ title: "Experience", lines: Array(80).fill("- " + "W".repeat(100)) }],
    }),
  })
  assert.ok(pages.length > 1)
  for (const op of pages.flat()) assert.ok(op.y < 810 && op.x + (op.width || op.w) < 560)
})
test("Mail preview permits styling and filters unsafe markup", async () => {
  const { emailContent } = await import("../src/features/mail/email-format.js")
  const result = emailContent("Hi **team**\n\n[Work](https://example.org) <u>today</u>\n\n1. A\n2. B")
  assert.match(result.html, /<strong>team<\/strong>/)
  assert.match(result.text, /Work \(https:\/\/example.org\) today/)
  assert.match(result.text, /1. A\n2. B/)
  const attack = emailContent(
    '<img src="https://tracker"><script>alert(1)</script><a href="javascript:foo">ok</a><span style="color:red;background:url(bad)" onclick="evil()">text</span>',
  )
  assert.doesNotMatch(attack.html, /script|tracker|img|href|style|onclick/)
  assert.match(attack.text, /oktext/)
})
test("EML draft contains rich and plain alternatives and original attachment bytes", async () => {
  const { emailContent, emailFile } = await import("../src/features/mail/email-format.js")
  const { composeURL } = await import("../src/features/mail/mail-tools.js")
  const draft = {
    to: "person@example.org",
    cc: "one@example.org",
    bcc: "two@example.org",
    subject: "Résumé\r\nInjected: yes",
  }
  const content = emailContent("**Hi**")
  const file = emailFile(draft, content, [
    { name: "doc.pdf\r\nInjected: yes", type: "application/pdf", bytes: new Uint8Array([0, 1, 2, 255]) },
  ])
  const message = await file.text()
  assert.match(message, /X-Unsent: 1/)
  assert.match(message, /Content-Type: text\/html/)
  assert.match(message, /Content-Type: text\/plain/)
  assert.match(message, /AAEC\/w==/)
  assert.doesNotMatch(message, /\nInjected:/)
  const params = new URL(composeURL({ ...draft, body: content.text })).searchParams
  assert.equal(params.get("cc"), draft.cc)
  assert.equal(params.get("bcc"), draft.bcc)
  assert.equal(params.get("body"), "Hi")
})
