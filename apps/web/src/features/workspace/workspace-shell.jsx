"use client"

import { useEffect, useState, Suspense, lazy } from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import {
  BriefcaseBusiness,
  CalendarDays,
  ChevronRight,
  Cloud,
  Compass,
  FileText,
  Mail,
  PanelLeft,
} from "lucide-react"
import { Icon } from "../../components/ui.jsx"
import { Sidebar } from "./sidebar.jsx"
import { useWorkspace } from "./workspace-provider.jsx"

// Keep editors and document tooling out of the initial sign-in bundle.
const WorkspaceDialog = lazy(() => import("./workspace-dialog.jsx"))
const sections = [
  { href: "/applications", title: "Applications", icon: BriefcaseBusiness },
  { href: "/suggestions", title: "Suggestions", icon: Compass },
  { href: "/calendar", title: "Calendar", icon: CalendarDays },
  { href: "/mail", title: "Mail", icon: Mail },
  { href: "/resumes", title: "Resumes & CVs", icon: FileText },
]

export function WorkspaceShell({ children }) {
  const app = useWorkspace()
  const { compose, status, modal } = app
  const [side, toggle] = useState(false)
  const pathname = usePathname()
  const editing = pathname.startsWith("/resumes/")
  useEffect(() => {
    if (editing) return
    function key(e) {
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault()
        if (!modal) app.open("search")
      }
    }
    window.addEventListener("keydown", key)
    return () => window.removeEventListener("keydown", key)
  }, [modal, editing, app.open])
  if (editing) return children
  const page = sections.find((section) => section.href === pathname)?.title ?? "Settings"
  if (pathname === "/") return children

  return (
    <div className={"group " + (side ? "toggled" : "")}>
      <a className="fixed -left-[500px] z-50 bg-canvas p-3 focus:left-4" href="#main">
        Skip to workspace
      </a>
      <div
        className="fixed inset-0 z-3 hidden bg-slate-950/35 max-[1001px]:group-[.toggled]:block"
        onClick={() => toggle(false)}
      />
      <Sidebar sections={sections} pathname={pathname} dismiss={() => toggle(false)} />
      <main id="main" className="min-w-0 min-[1001px]:ml-[var(--side)] group-[.toggled]:ml-0">
        <header className="bar flex h-14 min-w-0 items-center gap-1.5 border-b px-3 text-[13px] font-medium min-[761px]:h-15 min-[761px]:gap-3 min-[761px]:px-6">
          <Icon label="Toggle sidebar" icon={PanelLeft} onClick={() => toggle(!side)} />
          <span className="hidden items-center gap-3 font-normal text-muted min-[761px]:flex">
            Workspace <ChevronRight />
          </span>
          <span>{page}</span>
          <span className="flex-1" />
          <button
            aria-label="Write mail"
            className="secondary-button quick-mail h-9 max-[761px]:gap-0 max-[761px]:border-none max-[761px]:shadow-none"
            onClick={() => compose()}
          >
            <Mail />
            <span>Write mail</span>
          </button>
          <Link
            href="/settings"
            className="sync-status inline-flex h-9 items-center gap-2 rounded-lg px-2.5 text-muted hover:bg-hover hover:no-underline max-[761px]:px-1 max-[761px]:[&>svg]:hidden"
            title="Sync settings"
          >
            <Cloud />
            {status === "Saved" || status === "Saving…" ? status : "Check sync"}
          </Link>
        </header>
        {status !== "Saved" && status !== "Saving…" && (
          <div
            className="flex flex-wrap items-center justify-center gap-3 bg-selected px-5 py-2.5 text-ink"
            role="alert"
          >
            {status === "Conflict"
              ? "Another device saved changes. Review unsaved changes before reloading."
              : status}
            <Link className="font-semibold" href="/settings">Sync settings</Link>
          </div>
        )}
        <div className="mx-auto max-w-[1720px] px-4 py-6 min-[761px]:px-6 min-[1181px]:px-[clamp(24px,3.55vw,70px)] min-[1181px]:py-10">
          {children}
        </div>
      </main>
      {modal && (
        <Suspense fallback={<p role="status">Opening…</p>}>
          <WorkspaceDialog app={app} modal={modal} />
        </Suspense>
      )}
    </div>
  )
}
