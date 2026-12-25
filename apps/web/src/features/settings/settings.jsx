"use client"

import { PageHeading } from "../../components/page-heading.jsx"
import { useWorkspace } from "../workspace/workspace-provider.jsx"
import { Install } from "./install.jsx"
import React, { useState } from "react"
import { useRecordForm, Actions } from "../../components/ui.jsx"
export function Settings({ app }) {
  const [enabled, enable] = useState(app.data.remindersEnabled !== false)
  const [v, f] = useRecordForm({ ...app.ai, name: app.name })
  return (
    <div className="max-w-2xl rounded-2xl border bg-canvas p-5 shadow-xs sm:p-7">
      <section className="mb-4 flex flex-wrap items-center justify-between gap-3 break-all">
        <strong>{app.user?.email}</strong>
        <div className="row flex-wrap">
          <button type="button" className="secondary-button" onClick={app.signOut}>
            Sign out
          </button>
        </div>
      </section>
      <div className="install">
        <Install />
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          const { name, ...ai } = v

          app.setAI(ai)
          app.change({ ...app.data, name, remindersEnabled: enabled })
          app.notify("Settings updated")
        }}
      >
        {f("name", "Display name")}
        <button type="button" className="secondary-button" onClick={app.darkToggle}>
          {app.dark ? "Light" : "Dark"} mode
        </button>
        <h3>Calendar reminders</h3>
        <label className="flex cursor-pointer items-center gap-2">
          <input
            type="checkbox"
            className="size-4"
            checked={enabled}
            onChange={(e) => enable(e.target.checked)}
          />
          Email me before upcoming events
        </label>
        <small>
          Reminders go to {app.user?.email}. Choose how early to send them when editing each event.
        </small>
        <h3>Mail writing</h3>
        <small>
          Only Generate sends text to your provider. This includes the selected job, document text and
          any recruiter message you paste. Keys stay in memory for this session.
        </small>
        {f("provider", "Provider", { options: ["Manual prompts", "Gemini", "OpenAI-compatible"] })}
        {v.provider !== "Manual prompts" && (
          <>
            {v.provider !== "Gemini" &&
              f("url", "Chat completions endpoint", {
                type: "url",
                required: true,
                placeholder: "http://localhost:11434/v1/chat/completions",
              })}
            {f("model", "Model ID", { required: true })}
            {f("key", "API key", {
              type: "password",
              autoComplete: "off",
              required: v.provider === "Gemini",
            })}
          </>
        )}
        <h3>Workspace data</h3>
        <strong role="status">{app.status}</strong>
        {app.status === "Conflict" ? (
          <button
            type="button"
            className="danger"
            onClick={() => {
              if (confirm("Discard unsynced changes and load the server version?")) app.sync.discard()
            }}
          >
            Discard changes and reload
          </button>
        ) : (
          app.sync.pending() && (
            <button type="button" className="secondary-button" onClick={app.sync.flush}>
              Retry save
            </button>
          )
        )}
        {app.hasExamples && (
          <button type="button" className="danger" onClick={app.startFresh}>
            Remove sample data
          </button>
        )}
        <Actions save="Save settings" />
      </form>
    </div>
  )
}

export function SettingsPage() {
  const app = useWorkspace()
  return (
    <>
      <PageHeading title="Settings" />
      <Settings app={app} />
    </>
  )
}
