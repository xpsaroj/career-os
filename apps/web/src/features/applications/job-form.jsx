import React from "react"
import { Plus } from "lucide-react"
import { offset, stages } from "../../lib/data.js"
import { Modal, Actions, useRecordForm } from "../../components/ui.jsx"
import { EventLine } from "../calendar/calendar.jsx"

export function JobForm({ app, item }) {
  const [v, f, set] = useRecordForm(item)
  const events = app.events.filter((e) => e.job === item.id)
  const save = (next) => app.save("jobs", v, next)
  return (
    <Modal title={item.id ? "Application details" : "New application"} close={app.close}>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          save()
        }}
      >
        <div className="grid grid-cols-1 gap-3 min-[761px]:grid-cols-2">
          {f("company", "Company", { required: true, pattern: ".*\\S.*" })}
          {f("role", "Position", { required: true, pattern: ".*\\S.*" })}
        </div>
        <div className="grid grid-cols-1 gap-3 min-[761px]:grid-cols-2">
          {f("status", "Status", {
            options: stages,
            onChange: (e) =>
              set({
                ...v,
                status: e.target.value,
                date: v.date || (e.target.value === "Saved" ? "" : offset()),
              }),
          })}
          {f("date", "Date applied", { type: "date" })}
        </div>
        <div className="grid grid-cols-1 gap-3 min-[761px]:grid-cols-2">
          {f("email", "Contact email", { type: "email" })}
          {f("mail", "Email status", { options: [{ value: "", label: "None" }, "Sent", "Replied"] })}
        </div>
        {f("url", "Job link", { type: "url", placeholder: "https://…", pattern: "https?://.+" })}
        {/^https?:\/\//i.test(v.url) && (
          <a target="_blank" rel="noreferrer" href={v.url}>
            Open job listing
          </a>
        )}
        {f("description", "Job description", {
          area: true,
          placeholder: "Paste the posting to use in tailoring prompts",
        })}
        {f("notes", "Notes", { area: true, rows: 2 })}
        {app.columns?.map((c) => f(c.id, c.name))}
        {item.id && (
          <>
            <div className="row flex-wrap">
              <button
                type="button"
                className="secondary-button"
                onClick={() => save((j) => app.event({ job: j.id }))}
              >
                <Plus />
                Event
              </button>
              <button
                type="button"
                className="secondary-button"
                onClick={() => save((j) => app.compose(j))}
              >
                Write email
              </button>
              <button
                type="button"
                className="secondary-button"
                onClick={() => save((j) => app.compose(j, undefined, true))}
              >
                Reply
              </button>
              <button
                type="button"
                className="secondary-button"
                onClick={() => save((j) => app.doc({ job: j.id }))}
              >
                Tailor resume
              </button>
              <button
                type="button"
                className="secondary-button"
                onClick={() => save((j) => app.doc({ job: j.id, kind: "CV" }))}
              >
                Tailor CV
              </button>
              <button
                type="button"
                className="secondary-button"
                onClick={() => save((j) => app.open("upload", { job: j.id }))}
              >
                Upload
              </button>
            </div>
            {events.map((e) => (
              <EventLine key={e.id} app={{ ...app, event: () => save(() => app.event(e)) }} event={e} />
            ))}
            {app.docs
              .filter((d) => d.job === item.id)
              .map((d) => (
                <button type="button" key={d.id} onClick={() => save(() => app.doc(d))}>
                  {d.name}
                </button>
              ))}
          </>
        )}
        <Actions
          remove={item.id && (() => app.remove("jobs", item))}
          save={item.id ? "Save changes" : "Add application"}
        >
          <button
            className="secondary-button"
            type="button"
            onClick={(e) => {
              if (e.target.form.reportValidity()) save((j) => app.event({ job: j.id }))
            }}
          >
            Save & schedule
          </button>
        </Actions>
      </form>
    </Modal>
  )
}
