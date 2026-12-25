import Link from "next/link"
import { Moon, Plus, Search, Settings as Gear, Settings2, Sun, X } from "lucide-react"
import { Month, EventLine } from "../calendar/calendar.jsx"
import { Icon } from "../../components/ui.jsx"
import { Brand } from "../../components/brand.jsx"
import { useWorkspace } from "./workspace-provider.jsx"

export function Sidebar({ sections, pathname, dismiss }) {
  const app = useWorkspace()
  const { blocks, upcoming, drafts, dark, darkToggle, event, open } = app
  return (
    <aside className="fixed inset-y-0 left-0 z-4 flex w-[var(--side)] flex-col overflow-auto border-r bg-rail group-[.toggled]:hidden max-[1001px]:hidden max-[1001px]:group-[.toggled]:flex max-[1001px]:w-[min(304px,96vw)]">
      <div className="flex h-16 shrink-0 items-center gap-2.5 px-5 text-xl font-bold tracking-tight text-ink">
        <Brand />
        <Icon
          className="ml-auto min-[1001px]:hidden"
          icon={X}
          label="Close navigation"
          onClick={dismiss}
        />
      </div>
      <nav aria-label="Workspace" className="grid shrink-0 gap-1 px-3 pb-4">
        <button onClick={() => open("search")}>
          <Search />
          Search<kbd>⌘ K</kbd>
        </button>
        {sections.map(({ href, title, icon: SectionIcon }) => (
          <Link
            key={href}
            href={href}
            aria-current={pathname === href ? "page" : undefined}
            onNavigate={dismiss}
          >
            <SectionIcon />
            {title}
            {href === "/mail" && drafts.length > 0 && <kbd>{drafts.length}</kbd>}
          </Link>
        ))}
      </nav>
      <div className="widgets min-h-0 px-4 min-[1181px]:px-5">
        {blocks
          .filter((b) => !b.hidden)
          .map((b) => (
            <section key={b.id}>
              {b.id === "month" ? (
                <Month app={app} mini />
              ) : b.id === "upcoming" ? (
                <>
                  <div className="row">
                    <strong>Upcoming</strong>
                    <span className="flex-1" />
                    <Icon label="Add event" icon={Plus} onClick={() => event()} />
                  </div>
                  {upcoming.slice(0, 3).map((e) => (
                    <EventLine key={e.id} app={app} event={e} />
                  ))}
                  {!upcoming.length && <small>No upcoming events</small>}
                </>
              ) : (
                <Block b={b} app={app} />
              )}
            </section>
          ))}
        <button className="muted" onClick={() => open("custom")}>
          <Plus />
          Add block
        </button>
      </div>
      <div className="bottom flex shrink-0 items-center border-t bg-rail px-3.5 py-2.5">
        <Link href="/settings" aria-current={pathname === "/settings" ? "page" : undefined} onNavigate={dismiss}>
          <Gear />
          Settings
        </Link>
        <span className="flex-1" />
        <Icon icon={dark ? Sun : Moon} label="Toggle dark mode" onClick={darkToggle} />
      </div>
    </aside>
  )
}

function Block({ b, app }) {
  return (
    <>
      <button className="row" onClick={() => app.open("block", b)}>
        {b.name}
        <Settings2 />
      </button>
      {b.name === "Notes" ? (
        <pre>{b.text}</pre>
      ) : (
        b.text
          ?.split("\n")
          .filter(Boolean)
          .map((t, i) => (
            <label className="task flex items-center" key={i}>
              <input
                type="checkbox"
                checked={!!b.done?.[i]}
                onChange={(e) =>
                  app.change({
                    ...app.data,
                    blocks: app.blocks.map((x) =>
                      x === b ? { ...x, done: { ...x.done, [i]: e.target.checked } } : x,
                    ),
                  })
                }
              />
              {t}
            </label>
          ))
      )}
    </>
  )
}
