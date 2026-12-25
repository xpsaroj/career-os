"use client"

import Link from "next/link"
import { PageHeading } from "../../components/page-heading.jsx"
import { useWorkspace } from "../workspace/workspace-provider.jsx"
import { storeFile, readFile } from "../../lib/files.js"
import { fileLimit, formats } from "../../lib/file-types.js"
import { samples } from "./samples.js"
import React, { useState, useEffect } from "react"
import { FileText, Download, Mail, Plus } from "lucide-react"
import { Actions, Modal, JobSelect, useRecordForm } from "../../components/ui.jsx"
import { templates, templateName, parse } from "./documents.js"
import { offset } from "../../lib/data.js"
import { Paper, exportDocument, exportPdf } from "./document-tools.jsx"
import { editorHref } from "./editor-route.js"

export function Upload({ app, item }) {
  const [v, f, set] = useRecordForm({ kind: "Resume", name: "", ...item })
  const [file, select] = useState(null),
    [error, fail] = useState(""),
    [busy, wait] = useState(false),
    [url, preview] = useState("")
  useEffect(() => {
    if (!["PDF", "PNG", "JPG"].includes(item.format)) return
    let link,
      active = true
    readFile(item)
      .then((bytes) => {
        if (!active) return
        link = URL.createObjectURL(new Blob([bytes], { type: formats[item.format] }))
        preview(link)
      })
      .catch((e) => fail(e.message))
    return () => {
      active = false
      if (link) URL.revokeObjectURL(link)
    }
  }, [])
  async function submit(e) {
    e.preventDefault()
    wait(true)
    try {
      if (!file) return app.save("docs", v)
      if (file.size > fileLimit) throw Error("Choose a file up to 5 MB.")
      const format = file.name
        .split(".")
        .pop()
        .toUpperCase()
        .replace(/^JPEG$/, "JPG")
      if (format === "JSON") {
        const source = await file.text()
        parse(source)
        return app.doc({ ...v, template: "Campus", source })
      }
      const key = await storeFile(new Uint8Array(await file.arrayBuffer()), format)
      app.save("docs", { ...v, file: key, format, date: offset() })
    } catch (e) {
      fail(e.message)
      wait(false)
    }
  }
  return (
    <Modal
      title={item.id ? "Document details" : "Upload resume or CV"}
      close={() => {
        if (!busy) app.close()
      }}
    >
      <form onSubmit={submit}>
        {f("kind", "Document type", { options: ["Resume", "CV"] })}
        {!item.id && (
          <>
            <label>
              Choose a file
              <input
                required
                type="file"
                accept=".pdf,.docx,.doc,.png,.jpg,.jpeg,.json"
                onChange={(e) => {
                  const picked = e.target.files[0]
                  fail("")
                  select(picked)
                  if (picked) set({ ...v, name: picked.name.replace(/\.[^.]+$/, "") })
                }}
              />
            </label>
            <small>
              PDF, Word, PNG and JPEG files keep their original formatting. CareerOS JSON opens in the
              editor. Maximum 5 MB per file.
            </small>
          </>
        )}
        {f("name", "Document name", { required: true })}
        <JobSelect jobs={app.jobs} value={v.job} change={(job) => set({ ...v, job })} />
        {file?.name.toLowerCase().endsWith(".json")
          ? null
          : f("source", "Text for tailoring and email prompts (optional)", {
              area: true,
              rows: 4,
              placeholder:
                "Paste relevant content from the document. File contents are not sent to a model.",
            })}
        {url &&
          (item.format === "PDF" ? (
            <iframe title="Uploaded PDF" className="uploaded-preview" src={url} />
          ) : (
            <img className="uploaded-preview" alt={item.name} src={url} />
          ))}
        {item.id && (
          <div className="row flex-wrap">
            <button type="button" className="secondary-button" onClick={() => exportDocument(item, app)}>
              <Download />
              Download {item.format}
            </button>
            <button
              type="button"
              onClick={() => app.save("docs", v, (d) => app.compose(app.job(d.job), d))}
            >
              <Mail />
              Save & write mail
            </button>
          </div>
        )}
        {error && <p role="alert">{error}</p>}
        {busy ? (
          <p>Saving…</p>
        ) : (
          <Actions
            remove={item.id && (() => app.remove("docs", item))}
            save={
              item.id
                ? "Save changes"
                : file?.name.toLowerCase().endsWith(".json")
                  ? "Open editor"
                  : "Upload document"
            }
          />
        )}
      </form>
    </Modal>
  )
}

export function Library({ app }) {
  return (
    <div className="list">
      <div className="row flex-wrap document-actions">
        <Link className="document-link secondary-button" href={editorHref({ kind: "CV" })}>
          <Plus />
          New CV
        </Link>
        <Link className="document-link secondary-button" href={editorHref()}>
          <Plus />
          New resume
        </Link>
      </div>
      {app.docs.map((d) => (
        <div className="listrow" key={d.id}>
          {d.file ? (
            <button onClick={() => app.doc(d)}>
              <FileText />
              {d.name}
            </button>
          ) : (
            <Link href={editorHref(d)} className="document-link wrap-anywhere max-md:w-full max-md:justify-start">
              <FileText />
              {d.name}
            </Link>
          )}
          <small>
            {[d.kind || "Resume", app.job(d.job)?.company, d.format || templateName(d.template)]
              .filter(Boolean)
              .join(" · ")}
          </small>
          <span className="flex-1" />
          {!d.file && (
            <Link className="document-link" href={editorHref({ copy: d.id })}>
              Duplicate
            </Link>
          )}
          <button onClick={() => app.compose(app.job(d.job), d)}>
            <Mail />
            Write mail
          </button>
          <button onClick={() => exportDocument(d, app)}>
            <Download />
            {d.format || "PDF"}
          </button>
        </div>
      ))}
      <h2>Resume and CV templates</h2>
      <p>Each layout works for resumes and multi-page CVs. Examples use fictional details.</p>
      <div className="templates my-5 grid grid-cols-[repeat(auto-fit,minmax(min(245px,100%),1fr))] gap-5">
        {templates.map((t) => {
          const sample = {
            template: t,
            name: t + " example",
            source: JSON.stringify(samples[t], null, 2),
            sample: true,
          }
          return (
            <article key={t}>
              <Link
                className="sheet-button block"
                aria-label={"Preview " + t}
                href={editorHref({ template: t, example: true })}
              >
                <Paper first doc={sample} />
              </Link>
              <div className="row">
                <h3>{t}</h3>
                <span className="flex-1" />
                <button
                  title="Download example PDF"
                  aria-label={"Download " + t + " example PDF"}
                  onClick={() => exportPdf(sample)}
                >
                  <Download />
                </button>
              </div>
              <small>
                {
                  {
                    Campus: "Students and recent graduates",
                    Backend: "Software engineering and infrastructure",
                    Systems: "Networking and security",
                  }[t]
                }
              </small>
              <div className="row flex-wrap">
                <Link className="document-link secondary-button" href={editorHref({ template: t })}>
                  Start blank
                </Link>
                <Link className="document-link" href={editorHref({ template: t, example: true })}>
                  Edit example
                </Link>
              </div>
            </article>
          )
        })}
      </div>
    </div>
  )
}

export function ResumesPage() {
  const app = useWorkspace()
  return (
    <>
      <PageHeading title="Resumes & CVs" action="Upload" onCreate={() => app.open("upload")} />
      <Library app={app} />
    </>
  )
}
