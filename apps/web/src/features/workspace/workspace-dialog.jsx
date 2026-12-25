import { useState } from "react"
import { FileText, CalendarDays, Plus } from "lucide-react"
import { format } from "../../lib/data.js"
import { Logo, Modal } from "../../components/ui.jsx"
import { Company } from "../suggestions/suggestions.jsx"
import { EventLine, EventForm } from "../calendar/calendar.jsx"
import { JobForm } from "../applications/job-form.jsx"
import { Upload } from "../documents/resumes.jsx"
import { Compose } from "../mail/mail.jsx"
import { Customize } from "../settings/customize.jsx"

const dialogs = {
  company: Company,
  job: JobForm,
  event: EventForm,
  compose: Compose,
  upload: Upload,
  custom: Customize,
  day: Day,
  search: SearchAll,
  block: BlockEdit,
}

export default function WorkspaceDialog({ app, modal }) {
  const Dialog = dialogs[modal.type]
  return <Dialog app={app} item={modal.item} key={modal.type + (modal.item?.id || "")} />
}

function BlockEdit({ app, item }) {
  const [text, set] = useState(item.text || "")
  return (
    <Modal title={item.name} close={app.close}>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          app.save("blocks", { ...item, text, done: {} })
        }}
      >
        <textarea
          aria-label={item.name}
          placeholder={item.name === "Tasks" ? "One task per line" : "Write your notes"}
          rows={8}
          value={text}
          onChange={(e) => set(e.target.value)}
        />
        <footer>
          <button type="button" onClick={() => app.remove("blocks", item)}>
            Delete block
          </button>
          <button className="primary">Save</button>
        </footer>
      </form>
    </Modal>
  )
}
function Day({ app, item: { date } }) {
  return (
    <Modal title={format(date, { dateStyle: "full" })} close={app.close}>
      <div className="stack">
        {app.events
          .filter((e) => e.date === date)
          .map((e) => (
            <EventLine key={e.id} app={app} event={e} />
          ))}
        {app.jobs
          .filter((j) => j.date === date)
          .map((j) => (
            <button key={j.id} onClick={() => app.edit(j)}>
              Applied · {j.company}
            </button>
          ))}
        <button className="primary" onClick={() => app.event({ date })}>
          <Plus />
          Add event
        </button>
      </div>
    </Modal>
  )
}
function SearchAll({ app }) {
  const [q, set] = useState("")
  const results = [
    ...app.companies.map((c) => [c.name, c.url, "Company", () => app.open("company", c)]),
    ...app.jobs.map((j) => [j.company, j.role, j.status, () => app.edit(j)]),
    ...app.events.map((e) => [
      app.job(e.job)?.company,
      e.title || e.type,
      format(e.date),
      () => app.event(e),
    ]),
    ...app.docs.map((d) => [app.job(d.job)?.company, d.name, d.kind || "Resume", () => app.doc(d)]),
  ].filter((row) => row.slice(0, 3).join(" ").toLowerCase().includes(q.trim().toLowerCase()))
  return (
    <Modal title="Search workspace" close={app.close}>
      <div className="stack">
        <input
          autoFocus
          aria-label="Search workspace"
          placeholder="Company, position, event, resume or CV"
          value={q}
          onChange={(e) => set(e.target.value)}
        />
        <div className="results">
          {results.map(([company, label, meta, action], i) => (
            <button key={i} onClick={action}>
              {company ? (
                <Logo name={company} />
              ) : ["Resume", "CV"].includes(meta) ? (
                <FileText />
              ) : (
                <CalendarDays />
              )}
              <span>
                {company && <b>{company}</b>}
                {label}
              </span>
              <small>{meta}</small>
            </button>
          ))}
          {!results.length && <p>No matches found.</p>}
        </div>
      </div>
    </Modal>
  )
}
