"use client"

import { PageHeading } from "../../components/page-heading.jsx"
import { useWorkspace } from "../workspace/workspace-provider.jsx"
import React, { useState, useRef, useEffect } from "react"
import {
  CalendarDays,
  Mail,
  Plus,
  Settings2,
  Search,
  ArrowUpDown,
  SlidersHorizontal,
  Ellipsis,
  Building2,
  Type,
  CircleDashed,
  CalendarClock,
  Reply,
  Send,
  Table2,
  Columns3,
  Check,
  X,
} from "lucide-react"
import { stages, offset, format } from "../../lib/data.js"
import { Logo, Icon } from "../../components/ui.jsx"
import { Month } from "../calendar/calendar.jsx"

function Status({ j, app }) {
  return (
    <label className={"status s" + stages.indexOf(j.status)} onClick={(e) => e.stopPropagation()}>
      <i />
      {j.status}
      <select
        aria-label={j.company + " status"}
        value={j.status}
        onChange={(e) =>
          app.save("jobs", {
            ...j,
            status: e.target.value,
            date: j.date || (e.target.value === "Saved" ? "" : offset()),
          })
        }
      >
        {stages.map((s) => (
          <option key={s}>{s}</option>
        ))}
      </select>
    </label>
  )
}
export function Tracker({ app }) {
  const [view, choose] = useState("Table"),
    [q, query] = useState(""),
    [popup, pop] = useState(""),
    [filter, apply] = useState(""),
    [sort, sortBy] = useState(""),
    [search, show] = useState(false)
  const root = useRef()
  useEffect(() => {
    const check = (e) => {
      if (!root.current?.contains(e.target)) pop("")
    }
    document.addEventListener("pointerdown", check)
    return () => document.removeEventListener("pointerdown", check)
  }, [])
  const next = (j) => app.upcoming.find((e) => e.job === j.id)
  const columns = [
    ["company", "Company", Building2],
    ["role", "Position", Type],
    ["status", "Status", CircleDashed],
    ["date", "Applied", CalendarDays],
    ["next", "Next step", CalendarClock],
    ["mail", "Email", Mail],
    ...app.columns.map((c) => [c.id, c.name, Type]),
  ]
  const sorted = app.jobs.filter(
    (j) =>
      (!filter || j.status === filter || j.mail === filter) &&
      Object.values(j).join(" ").toLowerCase().includes(q.toLowerCase()),
  )
  const key = sort.replace(/^-/, "")
  const val = (j) => (key === "next" ? (next(j)?.date || "") + (next(j)?.time || "") : j[key])
  if (sort)
    sorted.sort((a, b) => {
      const x = val(a),
        y = val(b)
      return !x || !y
        ? Number(!!y) - Number(!!x)
        : String(x).localeCompare(String(y)) * (sort.startsWith("-") ? -1 : 1)
    })
  const options =
    popup === "Filter"
      ? ["All applications", ...stages, "Sent", "Replied"]
      : [
          "Default order",
          "Applied · newest",
          "Applied · oldest",
          "Next step · earliest",
          "Company · A–Z",
          "Position · A–Z",
          "Status",
        ]
  const values =
    popup === "Filter"
      ? ["", ...stages, "Sent", "Replied"]
      : ["", "-date", "date", "next", "company", "role", "status"]
  const row = (j) => (
    <div className="company">
      <Logo name={j.company} />
      {j.company}
    </div>
  )
  return (
    <>
      {app.hasExamples && (
        <div className="examples-bar">
          <span>Explore CareerOS with example applications and events.</span>
          <button className="secondary-button" onClick={app.startFresh}>
            Clear examples &amp; start fresh
          </button>
        </div>
      )}
      <div
        className="toolbar relative flex flex-wrap justify-between gap-0.5 border-b max-[761px]:flex-col min-[761px]:items-center min-[761px]:gap-3"
        ref={root}
      >
        <div className="views flex items-center gap-4 max-[761px]:border-b">
          {[
            ["Table", Table2],
            ["Board", Columns3],
            ["Calendar", CalendarDays],
          ].map(([name, I]) => (
            <button
              key={name}
              className={view === name ? "active" : ""}
              onClick={() => {
                choose(name)
                pop("")
              }}
            >
              <I />
              {name}
            </button>
          ))}
        </div>
        <div className="tools relative flex items-center justify-end gap-0.5 empty:hidden max-[761px]:[&>button:first-child]:mr-auto">
          {view !== "Calendar" && (
            <>
              {["Filter", "Sort"].map((name, i) => (
                <button
                  key={name}
                  className={(i ? sort : filter) ? "used" : ""}
                  onClick={() => pop(popup === name ? "" : name)}
                >
                  {i ? <ArrowUpDown /> : <SlidersHorizontal />}
                  {name}
                </button>
              ))}
              <Icon
                label="Search applications"
                icon={Search}
                onClick={() => {
                  show(!search)
                  query("")
                  pop("")
                }}
              />
            </>
          )}
          <Icon icon={Settings2} label="Customize workspace" onClick={() => app.open("custom")} />
          {popup && (
            <div className="popover absolute top-10 right-0 z-2 grid min-w-48 rounded-xl border bg-canvas p-1.5 shadow-lg">
              {options.map((o, i) => (
                <button
                  key={o}
                  onClick={() => {
                    ;(popup === "Filter" ? apply : sortBy)(values[i])
                    pop("")
                  }}
                >
                  {o}
                  {values[i] === (popup === "Filter" ? filter : sort) && <Check />}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
      {view !== "Calendar" && (search || filter || sort) && (
        <div className="row filters my-2.5 flex-wrap">
          {search && (
            <input
              aria-label="Search applications"
              autoFocus
              value={q}
              onChange={(e) => query(e.target.value)}
              placeholder="Search applications…"
            />
          )}
          {filter && (
            <button onClick={() => apply("")}>
              {filter}
              <X />
            </button>
          )}
          {sort && (
            <button onClick={() => sortBy("")}>
              {columns.find((c) => c[0] === key)?.[1]} {sort.startsWith("-") ? "↓" : "↑"}
              <X />
            </button>
          )}
        </div>
      )}
      {view === "Calendar" ? (
        <Month app={app} />
      ) : view === "Board" ? (
        <div className="board flex items-start gap-4 overflow-auto py-4">
          {stages.map((s, i) => (
            <div key={s}>
              <h3 className={"status s" + i}>
                <i />
                {s}
              </h3>
              {sorted
                .filter((j) => j.status === s)
                .map((j) => (
                  <button key={j.id} onClick={() => app.edit(j)}>
                    {row(j)}
                    <span>{j.role}</span>
                    <small>
                      {next(j)?.type} {format(next(j)?.date)}
                    </small>
                  </button>
                ))}
              <button onClick={() => app.edit({ status: s, date: i ? offset() : "" })}>
                <Plus />
                Add application
              </button>
            </div>
          ))}
        </div>
      ) : (
        <div className="tablewrap min-[821px]:overflow-auto">
          <table>
            <thead>
              <tr>
                {columns.map(([k, name, I]) => (
                  <th key={k}>
                    <button onClick={() => sortBy(sort === k ? "-" + k : k)}>
                      <I />
                      {name}
                      {key === k ? (sort.startsWith("-") ? " ↓" : " ↑") : ""}
                    </button>
                  </th>
                ))}
                <th />
              </tr>
            </thead>
            <tbody>
              {sorted.map((j) => {
                const e = next(j)
                return (
                  <tr key={j.id} onClick={() => app.edit(j)}>
                    <td>
                      <button className="jobname">{row(j)}</button>
                    </td>
                    <td>{j.role}</td>
                    <td>
                      <Status app={app} j={j} />
                    </td>
                    <td className="date">{format(j.date)}</td>
                    <td>
                      {e ? (
                        <button
                          className="next"
                          title={e.title || e.type}
                          onClick={(x) => {
                            x.stopPropagation()
                            app.event(e)
                          }}
                        >
                          <CalendarDays />
                          {e.date === offset()
                            ? "Today"
                            : e.date === offset(1)
                              ? "Tomorrow"
                              : format(e.date)}
                        </button>
                      ) : (
                        <button
                          className="dash"
                          aria-label={"Schedule " + j.company}
                          onClick={(x) => {
                            x.stopPropagation()
                            app.event({ job: j.id })
                          }}
                        >
                          —
                        </button>
                      )}
                    </td>
                    <td>
                      <button
                        className={"mail " + j.mail}
                        title={j.mail ? "Write reply" : "Compose email"}
                        onClick={(x) => {
                          x.stopPropagation()
                          app.compose(j, undefined, !!j.mail)
                        }}
                      >
                        {j.mail === "Replied" ? <Reply /> : j.mail ? <Send /> : <Mail />}
                        {j.mail || "Write"}
                      </button>
                    </td>
                    {app.columns.map((c) => (
                      <td className="custom-cell" data-title={c.name} key={c.id}>
                        {j[c.id] || "—"}
                      </td>
                    ))}
                    <td>
                      <Icon icon={Ellipsis} label={"Manage " + j.company} />
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
          {!sorted.length && (
            <div className="empty">
              {app.jobs.length
                ? "No matching applications"
                : "Add your first application to start tracking it."}
            </div>
          )}
          <button className="mt-2 text-muted" onClick={() => app.edit()}>
            <Plus />
            New application
          </button>
        </div>
      )}
    </>
  )
}

export function ApplicationsPage() {
  const app = useWorkspace()
  return (
    <>
      <PageHeading title="Applications" count={app.jobs.length} action="New application" onCreate={app.edit} />
      <Tracker app={app} />
    </>
  )
}
