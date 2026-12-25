"use client"

import { PageHeading } from "../../components/page-heading.jsx"
import { useWorkspace } from "../workspace/workspace-provider.jsx"
import React from "react"
import { ChevronLeft, ChevronRight, Plus } from "lucide-react"
import { iso, format, offset, types, time } from "../../lib/data.js"
import { Modal, JobSelect, Actions, Icon, useRecordForm } from "../../components/ui.jsx"

export function EventForm({ app, item }) {
  const localZone = Intl.DateTimeFormat().resolvedOptions().timeZone
  const [v, f, set] = useRecordForm({ timeZone: localZone, reminderMinutes: 60, ...item })
  return (
    <Modal title={item.id ? "Edit event" : "New event"} close={app.close}>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          const start = new Date(v.date + "T" + v.time)
          if (
            v.timeZone === localZone &&
            (iso(start) !== v.date || start.getHours() !== Number(v.time.slice(0, 2)))
          ) {
            return alert("That time does not exist in your time zone. Choose another time.")
          }
          app.save("events", { ...v, reminderMinutes: Number(v.reminderMinutes) })
        }}
      >
        <JobSelect jobs={app.jobs} value={v.job} change={(job) => set({ ...v, job })} />
        {f("type", "Event type", { options: types })}
        {f("title", "Event title", { placeholder: v.type, required: v.type === "Other" })}
        <div className="grid grid-cols-1 gap-3 min-[761px]:grid-cols-2">
          {f("date", "Date", { type: "date", required: true })}
          {f("time", "Time", { type: "time", required: true })}
        </div>
        <small>Event time zone · {v.timeZone}</small>
        {app.data.remindersEnabled !== false ? (
          f("reminderMinutes", "Email reminder", {
            options: [
              { value: 0, label: "Off" },
              { value: 15, label: "15 minutes before" },
              { value: 60, label: "1 hour before" },
              { value: 1440, label: "1 day before" },
            ],
          })
        ) : (
          <small>Email reminders are turned off in Settings.</small>
        )}
        {f("location", "Meeting link or location")}
        {/^https?:\/\//i.test(v.location) && (
          <a href={v.location} target="_blank" rel="noreferrer">
            Open meeting link
          </a>
        )}
        {f("notes", "Notes", { area: true })}
        <Actions
          remove={item.id && (() => app.remove("events", item))}
          save={item.id ? "Save changes" : "Add event"}
        />
      </form>
    </Modal>
  )
}
export function EventLine({ app, event: e }) {
  const job = app.job(e.job)
  const day = e.date === offset() ? "Today" : e.date === offset(1) ? "Tomorrow" : format(e.date)
  return (
    <button
      type="button"
      className={
        "event w-full min-w-0 justify-start gap-2.5 px-0 py-1.5 text-left whitespace-normal c" +
        types.indexOf(e.type)
      }
      onClick={() => app.event(e)}
    >
      <span>
        <b>
          {job?.company || e.title || e.type}
          {job && " · " + (e.title || e.type)}
        </b>
        <small>
          {day}, {time(e)}
        </small>
      </span>
    </button>
  )
}
export function Month({ app, mini = false }) {
  const { month, setMonth, events } = app
  const y = month.getFullYear(),
    m = month.getMonth(),
    start = new Date(y, m, 1)
  const n = (start.getDay() + 6) % 7
  const count = Math.ceil((new Date(y, m + 1, 0).getDate() + n) / 7) * 7
  return (
    <div className={mini ? "mini" : "month"}>
      <div className="row">
        <strong>{start.toLocaleDateString("en-US", { month: "long", year: "numeric" })}</strong>
        <span className="flex-1" />
        {!mini && (
          <button className="secondary-button" onClick={() => setMonth(new Date())}>
            Today
          </button>
        )}
        <Icon
          label="Previous month"
          icon={ChevronLeft}
          onClick={() => setMonth(new Date(y, m - 1, 1))}
        />
        <Icon label="Next month" icon={ChevronRight} onClick={() => setMonth(new Date(y, m + 1, 1))} />
      </div>
      <div className="days grid grid-cols-7">
        {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => (
          <small key={d}>{mini ? d[0] : d}</small>
        ))}
        {Array.from({ length: count }, (_, i) => {
          const d = offset(i - n, start),
            list = events.filter((e) => e.date === d)
          const cls =
            (d === offset() ? "today " : "") +
            (d.slice(5, 7) !== iso(start).slice(5, 7) ? "outside" : "")
          const day = Number(d.slice(-2))
          return mini ? (
            <button key={d} className={cls} aria-label={d} onClick={() => app.day(d)}>
              {day}
              <span>
                {list.slice(0, 3).map((e) => (
                  <i className={"c" + types.indexOf(e.type)} key={e.id} />
                ))}
              </span>
            </button>
          ) : (
            <div key={d} className={cls}>
              <button aria-label={d} onClick={() => app.day(d)}>
                <b>{day}</b>
                <span className="markers">
                  {list.slice(0, 3).map((e) => (
                    <i key={e.id} className={"c" + types.indexOf(e.type)} />
                  ))}
                  {app.jobs.some((j) => j.date === d) && <i className="c5" />}
                </span>
                <Plus size={14} />
              </button>
              {list.map((e) => (
                <button
                  key={e.id}
                  onClick={() => app.event(e)}
                  className={"chip c" + types.indexOf(e.type)}
                >
                  {time(e)} {app.job(e.job)?.company} {e.title || e.type}
                </button>
              ))}
              {app.jobs
                .filter((j) => j.date === d)
                .map((j) => (
                  <button className="chip c5" key={j.id} onClick={() => app.edit(j)}>
                    {j.company} · Applied
                  </button>
                ))}
            </div>
          )
        })}
      </div>
      {!mini && (
        <div className="agenda">
          <h3>Events this month</h3>
          {events
            .filter((e) => e.date.startsWith(iso(start).slice(0, 7)))
            .map((e) => (
              <EventLine key={e.id} app={app} event={e} />
            ))}
          {!events.some((e) => e.date.startsWith(iso(start).slice(0, 7))) && (
            <small>Tap a date to add an event.</small>
          )}
        </div>
      )}
    </div>
  )
}

export function CalendarPage() {
  const app = useWorkspace()
  return (
    <>
      <PageHeading title="Calendar" action="New event" onCreate={app.event} />
      <Month app={app} />
    </>
  )
}
