"use client"

import { PageHeading } from "../../components/page-heading.jsx"
import { useWorkspace } from "../workspace/workspace-provider.jsx"
import React, { useState } from "react"
import {
  Copy,
  Mail,
  Reply,
  Download,
  Check,
  ExternalLink,
  PenLine,
  Maximize2,
  Minimize2,
} from "lucide-react"
import { Logo, Modal, Icon, JobSelect, useRecordForm } from "../../components/ui.jsx"
import { CopyPrompt, exportDocument } from "../documents/document-tools.jsx"
import { suggestion, analyze } from "./ai.js"
import { composeURL, conversationURL, mailPrompt } from "./mail-tools.js"
import { MailEditor } from "./mail-editor.jsx"
import { emailContent, emailFile } from "./email-format.js"
import { pdf, download } from "../documents/documents.js"
import { readFile, storeAttachments } from "../../lib/files.js"
import { formats } from "../../lib/file-types.js"
import { offset, uid } from "../../lib/data.js"

export function Compose({ app, item }) {
  const [expanded, expand] = useState(false)
  const [v, f, set] = useRecordForm({ reply: !!item.thread, ...item })
  const [busy, wait] = useState(false),
    [error, fail] = useState(""),
    [review, show] = useState(null)
  const [raw, write] = useState(""),
    [copied, copy] = useState(false)
  const job = app.job(v.job),
    doc = app.docs.find((d) => d.id === v.doc)
  const [files, attach] = useState(item.attachments || []),
    [cc, showCc] = useState(!!(item.cc || item.bcc))
  const content = React.useMemo(() => emailContent(v.body || ""), [v.body])
  const model = app.ai.provider !== "Manual prompts"
  const prompt = (api) => mailPrompt(job, doc, { ...v, name: app.name }, api)
  async function save(next, keepOpen = false) {
    wait(true)
    fail("")
    try {
      const attachments = await storeAttachments(files)
      const draft = { ...v, attachments, date: offset() }
      if (!keepOpen) return app.save("drafts", draft, next)
      draft.id ||= uid()
      app.change({ ...app.data, drafts: [draft, ...app.drafts.filter((d) => d.id !== draft.id)] })
      attach(attachments)
      set(draft)
    } catch (error) {
      fail(error.message)
    } finally {
      wait(false)
    }
  }
  function accept(result) {
    fail("")
    if (v.reply) {
      show(result)
      if (result.reply) set({ ...v, body: result.reply })
    } else set({ ...v, subject: result.subject, body: result.body })
  }
  async function generate() {
    if (!v.reply && !job && !v.context?.trim())
      return fail("Select an application or add instructions first.")
    if (v.reply && !v.received?.trim()) return fail("Paste the recruiter’s message first.")
    if (v.body && !confirm("Replace the current message with a new draft?")) return
    fail("")
    wait(true)
    try {
      accept(await analyze(app.ai, prompt(true), v.reply))
    } catch (e) {
      fail(e.message)
    } finally {
      wait(false)
    }
  }
  function changeMode(reply) {
    if (v.reply === reply) return
    const subject = (v.subject || "").replace(/^Re:\s*/i, "")
    set({ ...v, reply, subject: (reply ? "Re: " : "") + subject })
    show(null)
    fail("")
  }
  function openGmail(e) {
    e.preventDefault()
    if (!content.text) return fail("Write a message before opening Gmail.")
    if (
      (files.length || doc) &&
      !confirm("Gmail opens with plain text only. Attach your files in Gmail before sending. Continue?")
    )
      return
    const url = composeURL({ ...v, body: content.text })
    if (url.length > 8000)
      return fail("This message is long for a Gmail link. Copy it and open Gmail manually.")
    window.open(url, "_blank", "noopener,noreferrer")
    void save(undefined, true)
  }
  async function exportEmail() {
    wait(true)
    fail("")
    try {
      const parts = []
      if (doc) {
        const ext = (doc.format || "PDF").toLowerCase()
        parts.push({
          name: doc.name.toLowerCase().endsWith("." + ext) ? doc.name : doc.name + "." + ext,
          type: formats[doc.format || "PDF"],
          bytes: doc.file ? await readFile(doc) : await pdf(doc),
        })
      }
      for (const file of files)
        parts.push({
          name: file.name,
          type: file.file ? formats[file.format] : file.type,
          bytes: file.file ? await readFile(file) : new Uint8Array(await file.arrayBuffer()),
        })
      download(emailFile(v, content, parts), "CareerOS-draft.eml")
    } catch (e) {
      fail(e.message)
    } finally {
      wait(false)
    }
  }
  async function copyBody() {
    try {
      if (window.ClipboardItem && navigator.clipboard.write) {
        await navigator.clipboard.write([
          new ClipboardItem({
            "text/plain": new Blob([content.text], { type: "text/plain" }),
            "text/html": new Blob([content.html], { type: "text/html" }),
          }),
        ])
      } else await navigator.clipboard.writeText(content.text)
      copy(true)
      setTimeout(() => copy(false), 2300)
    } catch {
      fail("Select the message text and copy it manually.")
    }
  }
  return (
    <Modal
      title={v.reply ? "Write a reply" : "Write mail"}
      close={() => {
        if (!busy) app.close()
      }}
      drawer
      expanded={expanded}
      headerAction={
        <Icon
          className="expand-mail"
          label={expanded ? "Restore side panel" : "Full screen"}
          icon={expanded ? Minimize2 : Maximize2}
          aria-pressed={expanded}
          onClick={(event) => {
            event.currentTarget.closest("dialog").scrollTop = 0
            expand(!expanded)
          }}
        />
      }
    >
      <form onSubmit={openGmail}>
        <fieldset disabled={busy} className="compose-layout grid grid-cols-1 gap-3.5">
          <div className="stack compose-context">
            <div className="modes grid grid-cols-2 gap-1 rounded-lg bg-rail p-1">
              {[false, true].map((r) => (
                <button
                  type="button"
                  key={String(r)}
                  aria-pressed={r === !!v.reply}
                  onClick={() => changeMode(r)}
                >
                  {r ? <Reply /> : <Mail />}
                  {r ? "Reply" : "Application"}
                </button>
              ))}
            </div>
            <JobSelect
              jobs={app.jobs}
              value={v.job}
              change={(id) => {
                const j = app.job(id)
                show(null)
                fail("")
                set({
                  ...v,
                  job: id,
                  to: j?.email || "",
                  subject: j ? (v.reply ? "Re: " : "") + "Application for " + j.role : "",
                  thread: undefined,
                  received: "",
                  doc: (!v.job && v.doc) || app.docs.find((d) => d.job === id)?.id || "",
                })
              }}
            />
            {v.reply && (
              <>
                {f("received", "Message from recruiter", {
                  area: true,
                  rows: 4,
                  placeholder: "Paste the email you received",
                })}
                {f("receivedAt", "Received at (optional)", { type: "datetime-local" })}
              </>
            )}
            {f("doc", "Resume or CV", {
              options: [
                { value: "", label: "No document" },
                ...app.docs.map((d) => ({ value: d.id, label: (d.kind || "Resume") + " · " + d.name })),
              ],
            })}
            {doc && (
              <div className="document-note">
                <button
                  type="button"
                  className="secondary-button"
                  onClick={() => exportDocument(doc, app)}
                >
                  <Download />
                  Download {doc.file ? doc.format : "PDF"}
                </button>
                <small>
                  Attach this file yourself in Gmail.
                  {doc.file && !doc.source ? " Paste relevant experience below for the prompt." : ""}
                </small>
              </div>
            )}
            {f(
              "context",
              v.reply ? "Availability and instructions" : "Relevant experience or instructions",
              {
                area: true,
                rows: 2,
                placeholder: v.reply
                  ? "Which times work for you?"
                  : "Which project should the recruiter notice?",
              },
            )}
            <CopyPrompt text={prompt(false)} />
            {v.reply && (
              <details>
                <summary>Paste a model’s JSON reply</summary>
                <textarea aria-label="Reply JSON" value={raw} onChange={(e) => write(e.target.value)} />
                <button
                  type="button"
                  className="secondary-button"
                  onClick={() => {
                    try {
                      accept(suggestion(raw))
                    } catch (e) {
                      fail(e.message)
                    }
                  }}
                >
                  Review reply
                </button>
              </details>
            )}
            {model && (
              <button type="button" className="secondary-button" onClick={generate}>
                <PenLine />
                {busy ? "Writing…" : v.reply ? "Generate reply" : "Generate email"}
              </button>
            )}
            {review && (
              <div className="review">
                <p>{review.summary}</p>
                {review.date && (
                  <button
                    type="button"
                    className="secondary-button"
                    onClick={() =>
                      save(() =>
                        app.event({
                          job: v.job,
                          date: review.date,
                          time: review.time,
                          type: review.type,
                          location: review.location,
                          notes: review.summary,
                        }),
                      )
                    }
                  >
                    Review event · {review.date} {review.time}
                  </button>
                )}
                {job && review.status && review.status !== job.status && (
                  <button
                    type="button"
                    className="secondary-button"
                    onClick={() => save(() => app.edit({ ...job, status: review.status }))}
                  >
                    Review status · {review.status}
                  </button>
                )}
              </div>
            )}
          </div>
          <div className="stack compose-letter">
            <div className="recipients">
              <div className="row">
                {f("to", "To", { type: "email", placeholder: "Recruiter email", required: true })}
                <button type="button" aria-expanded={cc} onClick={() => showCc(!cc)}>
                  Cc / Bcc
                </button>
              </div>
              {(cc || v.cc || v.bcc) && (
                <div className="row">
                  {f("cc", "Cc", { type: "email", multiple: true })}
                  {f("bcc", "Bcc", { type: "email", multiple: true })}
                </div>
              )}
            </div>
            {f("subject", "Subject", { required: true })}
            <MailEditor
              value={v.body}
              change={(body) => set({ ...v, body })}
              content={content}
              files={files}
              attach={attach}
              doc={doc}
              detach={() => set({ ...v, doc: "" })}
              fail={fail}
            />
            <div className="row flex-wrap">
              <button
                type="button"
                className="secondary-button"
                disabled={!content.text}
                onClick={copyBody}
              >
                <Copy />
                {copied ? "Copied" : "Copy formatted"}
              </button>
              <button type="button" className="secondary-button" onClick={exportEmail}>
                <Download />
                Draft (.eml)
              </button>
              {v.reply && (
                <a href={conversationURL(v)} target="_blank" rel="noreferrer">
                  Find thread in Gmail ↗
                </a>
              )}
            </div>
            <small>
              {v.reply
                ? "For a threaded reply, copy your message and paste it into Reply in Gmail. Open in Gmail starts a new draft. "
                : ""}
              Gmail opens with plain text. Paste the formatted copy and attach files manually. The .eml
              download includes formatting and files.
            </small>
          </div>
        </fieldset>
        {error && <p role="alert">{error}</p>}
        <footer>
          <button type="button" disabled={busy} onClick={() => save()}>
            Save draft
          </button>
          {job && (
            <button
              type="button"
              disabled={busy}
              className="secondary-button"
              onClick={() => {
                if (confirm("Already sent this in Gmail? Mark it as sent and remove the saved draft?"))
                  app.markSent(v)
              }}
            >
              <Check />
              Mark sent
            </button>
          )}
          <button className="primary" disabled={busy}>
            <Logo name="gmail" />
            Open in Gmail
            <ExternalLink />
          </button>
        </footer>
      </form>
    </Modal>
  )
}

export function Mailbox({ app }) {
  const [q, search] = useState("")
  const matches = app.jobs.filter((j) =>
    [j.company, j.role, j.email].join(" ").toLowerCase().includes(q.trim().toLowerCase()),
  )
  return (
    <div className="mailbox">
      {app.drafts.length > 0 && (
        <>
          <h2>Drafts</h2>
          {app.drafts.map((d) => (
            <div className="listrow" key={d.id}>
              <button onClick={() => app.open("compose", d)}>
                <PenLine />
                {d.subject || "Untitled draft"} · {d.to}
              </button>
              <span className="flex-1" />
              <button onClick={() => app.remove("drafts", d)}>Delete</button>
            </div>
          ))}
        </>
      )}
      <div className="row flex-wrap">
        <h2>Application mail</h2>
        <span className="flex-1" />
        <a href="https://mail.google.com/mail/" target="_blank" rel="noreferrer">
          Open Gmail ↗
        </a>
      </div>
      <input
        aria-label="Search application mail"
        placeholder="Search companies, roles or email addresses"
        value={q}
        onChange={(e) => search(e.target.value)}
      />
      {matches.map((j) => (
        <div className="listrow" key={j.id}>
          <button onClick={() => app.edit(j)}>
            <Logo name={j.company} />
            {j.company} · {j.role}
          </button>
          <select
            className="mail-status"
            value={j.mail || ""}
            aria-label={j.company + " email status"}
            onChange={(e) => app.save("jobs", { ...j, mail: e.target.value })}
          >
            <option value="">No mail recorded</option>
            <option>Sent</option>
            <option>Replied</option>
          </select>
          <span className="flex-1" />
          <button onClick={() => app.compose(j)}>
            <Mail />
            Write
          </button>
          <button onClick={() => app.compose(j, undefined, true)}>
            <Reply />
            Reply
          </button>
        </div>
      ))}
      {!matches.length && <p>No matching applications.</p>}
    </div>
  )
}

export function MailPage() {
  const app = useWorkspace()
  return (
    <>
      <PageHeading title="Mail" action="Compose" onCreate={app.compose} />
      <Mailbox app={app} />
    </>
  )
}
