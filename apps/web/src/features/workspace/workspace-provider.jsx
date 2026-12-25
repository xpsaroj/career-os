"use client"

import { createContext, useContext, useEffect, useRef, useState } from "react"
import { clearExamples, order, offset, uid, future } from "../../lib/data.js"
import { api, notifyTabs } from "../../lib/api.js"
import { editorHref } from "../documents/editor-route.js"
import { createSync } from "./sync.js"

const WorkspaceContext = createContext(null)

export function useWorkspace() {
  const workspace = useContext(WorkspaceContext)
  if (!workspace) throw Error("Workspace provider is missing")
  return workspace
}

const defaultBlocks = [
  { name: "Calendar", id: "month" },
  { name: "Upcoming", id: "upcoming" },
]
export function WorkspaceProvider({ connection, router, children }) {
  const [data, set] = useState(connection.snapshot.data),
    [modal, openModal] = useState(null),
    [month, setMonth] = useState(new Date()),
    dark = data.theme === "dark"
  const [imported, setImported] = useState(null)
  const [status, report] = useState("Connecting…")
  const [sync] = useState(() => createSync(connection, report))
  useEffect(() => {
    sync.start()
    const retry = () => {
      if (sync.pending()) void sync.flush()
    }
    const timer = setInterval(retry, 30000)
    window.addEventListener("online", retry)
    const warn = (e) => {
      if (sync.pending()) {
        e.preventDefault()
        e.returnValue = ""
      }
    }
    window.addEventListener("beforeunload", warn)
    return () => {
      sync.stop()
      clearInterval(timer)
      window.removeEventListener("online", retry)
      window.removeEventListener("beforeunload", warn)
    }
  }, [sync])
  const [ai, setAI] = useState({ provider: "Manual prompts" }),
    [notice, notify] = useState("")
  const [, refresh] = useState(0),
    current = useRef(data)
  const { jobs, docs, drafts, companies = [], columns = [], blocks = defaultBlocks } = data
  const events = [...data.events].sort(order)
  const job = (id) => jobs.find((j) => j.id === id)
  const upcoming = events.filter(future)
  const open = (type, item = {}) => openModal({ type, item })
  const close = () => openModal(null)
  const edit = (j = { status: "Saved" }) => open("job", j),
    event = (e = {}) => open("event", { date: offset(), time: "10:00", type: "Interview", ...e })
  function doc(item = {}) {
    if (item.file) return open("upload", item)
    close()
    if (!item.id && item.source) {
      const upload = uid()
      setImported({ upload, item })
      router.push(editorHref({ upload }))
    } else {
      router.push(editorHref(item))
    }
  }
  const compose = (j, d, reply = false) =>
    open("compose", {
      reply,
      to: j?.email || "",
      job: j?.id,
      subject: j ? (reply ? "Re: " : "") + "Application for " + j.role : "",
      doc: d?.id || (!reply && j ? docs.find((x) => x.job === j.id)?.id : ""),
      body: "",
    })
  const day = (d) => open("day", { date: d })
  function darkToggle() {
    change({ ...current.current, theme: dark ? "light" : "dark" })
  }
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? "dark" : "light"
    return () => {
      delete document.documentElement.dataset.theme
    }
  }, [dark])
  useEffect(() => {
    const t = setInterval(() => refresh((x) => x + 1), 6e4)
    return () => clearInterval(t)
  }, [])
  useEffect(() => {
    if (notice) {
      const t = setTimeout(() => notify(""), 4500)
      return () => clearTimeout(t)
    }
  }, [notice])
  function change(next) {
    current.current = next
    set(next)
    sync.change(next)
  }
  function save(key, v, next) {
    const d = current.current,
      obj = { ...v, id: v.id || uid() }
    if (obj.sample) delete obj.sample
    change({
      ...d,
      [key]: v.id ? d[key].map((x) => (x.id === v.id ? obj : x)) : [obj, ...(d[key] || [])],
    })
    close()
    next?.(obj)
  }
  function remove(key, v) {
    if (!confirm(key === "jobs" ? "Delete this application and linked events?" : "Delete this item?"))
      return
    const next = { ...data, [key]: data[key].filter((x) => x.id !== v.id) }
    if (key === "jobs") {
      next.events = events.filter((e) => e.job !== v.id)
      for (const collection of ["docs", "drafts"]) {
        next[collection] = data[collection].map((record) =>
          record.job === v.id ? { ...record, job: "" } : record,
        )
      }
    }
    if (key === "docs") next.drafts = drafts.map((d) => (d.doc === v.id ? { ...d, doc: "" } : d))
    change(next)
    close()
    return true
  }
  function markSent(draft) {
    const updated = jobs.map((j) =>
      j.id !== draft.job
        ? j
        : {
            ...j,
            sample: false,
            email: draft.to || j.email,
            mail: j.mail === "Replied" ? "Replied" : "Sent",
            date: j.date || offset(),
            status: j.status === "Saved" ? "Applied" : j.status,
          },
    )
    change({ ...data, jobs: updated, drafts: drafts.filter((d) => d.id !== draft.id) })
    close()
    notify("Marked as sent")
  }
  function startFresh() {
    if (
      !confirm(
        "Remove example applications and events? Your saved work and applications linked to it will stay.",
      )
    )
      return
    change(clearExamples(current.current))
    close()
    notify("Examples cleared")
  }
  async function signOut() {
    if (sync.pending())
      return alert("Save your pending changes or resolve the conflict before signing out.")
    try {
      await api("auth/logout", { method: "POST" })
      notifyTabs()
      window.location.replace("/")
    } catch (error) {
      alert(error.status ? error.message : "Sign out failed. Reconnect and try again.")
    }
  }
  const app = {
    startFresh,
    hasExamples: [...jobs, ...events].some((item) => item.sample),
    ...data,
    data,
    events,
    upcoming,
    columns,
    companies,
    blocks,
    job,
    month,
    setMonth,
    save,
    remove,
    change,
    open,
    close,
    edit,
    event,
    day,
    doc,
    imported,
    leaveEditor: () => {
      setImported(null)
      router.replace("/resumes")
    },
    compose,
    markSent,
    notify,
    ai,
    setAI,
    modal,
    dark,
    darkToggle,
    sync,
    status,
    user: connection.user,
    signOut,
  }
  return (
    <WorkspaceContext value={app}>
      {children}
      {notice && (
        <div
          className="fixed right-5 bottom-6 z-10 max-w-[90vw] rounded-lg bg-ink px-4 py-3 text-canvas"
          role="status"
        >
          {notice}
        </div>
      )}
    </WorkspaceContext>
  )
}
