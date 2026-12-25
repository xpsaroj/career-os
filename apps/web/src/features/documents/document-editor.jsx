"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { ArrowLeft, Download, FileJson, Mail, Minus, Plus, Trash2 } from "lucide-react"
import { Field, Icon, JobSelect, useRecordForm } from "../../components/ui.jsx"
import { cvExample, example, offset } from "../../lib/data.js"
import { useWorkspace } from "../workspace/workspace-provider.jsx"
import { download, parse, promptFor, templateName, templates } from "./documents.js"
import { CopyPrompt, exportPdf, Paper } from "./document-tools.jsx"
import { samples } from "./samples.js"
import { SectionFields } from "./section-fields.jsx"

function starter(kind) {
  return JSON.stringify(kind === "CV" ? cvExample : example, null, 2)
}

function resolveDocument(app, id, options) {
  if (id || options.copy) {
    const doc = app.docs.find((d) => d.id === (id || options.copy) && !d.file)
    if (!doc || id) return doc
    return { ...doc, id: undefined, name: doc.name + " copy" }
  }
  if (options.upload) return app.imported?.upload === options.upload ? app.imported.item : null
  const template = templates.includes(options.template) ? options.template : templates[0]
  if (options.example === "1") {
    return {
      template,
      name: template + " example",
      source: JSON.stringify(samples[template], null, 2),
      sample: true,
    }
  }
  return {
    template,
    kind: options.kind === "CV" ? "CV" : "Resume",
    job: app.job(options.job)?.id || "",
  }
}

export function DocumentEditor({ id, options = {} }) {
  const app = useWorkspace()
  const item = resolveDocument(app, id, options)
  if (!item) {
    return (
      <main className="grid min-h-dvh place-content-center justify-items-center gap-4 p-6 text-center">
        <h1>Document unavailable</h1>
        <p>{options.upload ? "Select the JSON file again to continue importing." : "This document is no longer in your library."}</p>
        <Link href="/resumes">Back to Resumes &amp; CVs</Link>
      </main>
    )
  }

  return <Editor key={id || JSON.stringify(options)} app={app} item={item} imported={!!options.upload} />
}

function Editor({ app, item, imported }) {
  const [initial] = useState(() => ({
    kind: "Resume",
    source: starter(item.kind),
    name: "",
    ...item,
    template: templateName(item.template),
  }))
  const [v, field, set] = useRecordForm(initial)
  const [base, select] = useState("")
  const [error, fail] = useState("")
  const [mode, setMode] = useState("Edit")
  const [preview, showPreview] = useState(false)
  const original = app.docs.find((d) => d.id === base)
  const dirty = imported || Object.keys(v).some((key) => v[key] !== initial[key])
  const title = (item.id ? "Edit " : "New ") + (v.kind === "CV" ? "CV" : "resume")

  useEffect(() => {
    if (!dirty) return
    const warn = (event) => {
      event.preventDefault()
      event.returnValue = ""
    }
    window.addEventListener("beforeunload", warn)
    return () => window.removeEventListener("beforeunload", warn)
  }, [dirty])

  function change(source) {
    fail("")
    set({ ...v, source })
  }

  function save(e) {
    e.preventDefault()
    const form = e.currentTarget
    if (!form.checkValidity()) {
      showPreview(false)
      requestAnimationFrame(() => form.reportValidity())
      return
    }
    try {
      parse(v.source)
    } catch (error) {
      fail(error.message)
      showPreview(false)
      setMode("JSON")
      return
    }
    if (v.sample && !confirm(
      "This resume started with fictional experience. Have you replaced all example content with your own details?",
    )) return
    const writeMail = e.nativeEvent.submitter?.value === "mail"
    app.save("docs", { ...v, sample: false, date: offset() }, (saved) => {
      app.leaveEditor()
      if (writeMail) app.compose(app.job(saved.job), saved)
    })
  }

  return (
    <main className="h-dvh">
      <form className="resume-editor h-full grid-rows-[auto_minmax(0,1fr)] gap-0" noValidate onSubmit={save}>
        <header className="flex flex-wrap items-center gap-2 border-b bg-canvas px-3 py-2.5 md:gap-3 md:px-6 md:py-3.5">
          <Icon
            label="Back to Resumes & CVs"
            icon={ArrowLeft}
            onClick={() => {
              if (!dirty || confirm("Discard unsaved changes and return to your library?")) app.leaveEditor()
            }}
          />
          <h1 className="text-lg md:text-xl">{title}</h1>
          {dirty && <small className="hidden lg:block">Unsaved changes</small>}
          <span className="flex-1" />
          <button
            type="button"
            className="secondary-button md:hidden"
            onClick={() => showPreview(!preview)}
          >
            {preview ? "Edit" : "Preview"}
          </button>
          <button type="submit" value="save" className="primary gap-0 md:order-last">
            <span className="sm:hidden">Save</span>
            <span className="hidden sm:inline">{v.kind === "CV" ? "Save CV" : "Save resume"}</span>
          </button>
          <div className="order-last flex w-full flex-wrap items-center gap-1 border-t pt-2 md:order-none md:w-auto md:border-0 md:pt-0">
            {item.id && (
              <Icon
                label="Delete document"
                className="danger"
                icon={Trash2}
                onClick={() => {
                  if (app.remove("docs", item)) app.leaveEditor()
                }}
              />
            )}
            <button
              type="button"
              aria-label="Download JSON"
              onClick={() => download(new Blob([v.source], { type: "application/json" }), (v.name || v.kind) + ".json")}
            >
              <FileJson />
              JSON
            </button>
            <button type="button" aria-label="Download PDF" onClick={() => exportPdf(v)}>
              <Download />
              PDF
            </button>
            <button type="submit" value="mail" className="secondary-button ml-auto md:ml-2">
              <Mail />
              Save &amp; write mail
            </button>
          </div>
        </header>

        <div className="grid min-h-0 grid-cols-1 md:grid-cols-[minmax(360px,44%)_minmax(0,1fr)]">
          <section
            aria-label="Document details"
            className={"overflow-y-auto overscroll-contain md:border-r " + (preview ? "max-md:hidden" : "")}
          >
            <div className="mx-auto grid max-w-3xl grid-cols-1 gap-5 p-4 md:p-6 xl:p-8">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-[minmax(0,1fr)_8rem]">
                {field("name", v.kind + " name", { placeholder: "Backend engineering", required: true })}
                {field("kind", "Document type", {
                  options: ["Resume", "CV"],
                  onChange: (e) => {
                    const kind = e.target.value
                    const fresh = !item.id && v.source === starter(v.kind)
                    set({ ...v, kind, source: fresh ? starter(kind) : v.source })
                  },
                })}
                <JobSelect jobs={app.jobs} value={v.job} change={(job) => set({ ...v, job })} />
                {field("template", "PDF layout", { options: templates })}
              </div>
              {app.docs.length > 0 && (
                <Field
                  label="Source for tailoring prompt"
                  options={[
                    { label: "Current JSON", value: "" },
                    ...app.docs.map((d) => ({ label: d.name, value: d.id })),
                  ]}
                  value={base}
                  onChange={(e) => select(e.target.value)}
                />
              )}
              <CopyPrompt text={promptFor(app.job(v.job), { ...(original || v), kind: v.kind })} />
              {v.sample && (
                <small>Fictional example. Replace every example detail before using this resume.</small>
              )}
              <div className="modes grid grid-cols-2 gap-1 rounded-lg bg-rail p-1">
                {["Edit", "JSON"].map((m) => (
                  <button type="button" key={m} aria-pressed={mode === m} onClick={() => setMode(m)}>
                    {m}
                  </button>
                ))}
              </div>
              {error && <p role="alert">{error}</p>}
              {mode === "JSON" ? (
                <>
                  <Field
                    area
                    value={v.source}
                    label={v.kind + " JSON"}
                    className="code min-h-[50dvh] resize-y font-mono md:text-xs"
                    spellCheck={false}
                    onChange={(e) => change(e.target.value)}
                  />
                  <label>
                    Import JSON
                    <input
                      type="file"
                      accept=".json,application/json"
                      onChange={async (e) => {
                        const file = e.target.files[0]
                        if (file) change(await file.text())
                      }}
                    />
                  </label>
                </>
              ) : (
                <SectionFields source={v.source} change={change} />
              )}
            </div>
          </section>
          <DocumentPreview doc={v} visible={preview} />
        </div>
      </form>
    </main>
  )
}

function DocumentPreview({ doc, visible }) {
  const [zoom, setZoom] = useState(100)
  return (
    <section
      aria-label="Live preview"
      className={"grid min-h-0 grid-rows-[auto_minmax(0,1fr)] bg-rail " + (visible ? "" : "max-md:hidden")}
    >
      <div className="flex items-center gap-1 border-b px-4 py-2 md:px-6">
        <h2 className="flex-1 text-sm">Live preview</h2>
        <Icon icon={Minus} label="Zoom out" disabled={zoom <= 50} onClick={() => setZoom(zoom - 10)} />
        <button type="button" aria-label="Reset zoom" className="w-14 tabular-nums" onClick={() => setZoom(100)}>
          {zoom}%
        </button>
        <Icon icon={Plus} label="Zoom in" disabled={zoom >= 180} onClick={() => setZoom(zoom + 10)} />
      </div>
      <div className="overflow-auto overscroll-contain p-3 md:p-6">
        <div className="mx-auto grid grid-cols-1 gap-5" style={{ width: zoom + "%" }}>
          <Paper doc={doc} />
        </div>
      </div>
    </section>
  )
}
