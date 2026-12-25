import { Plus } from "lucide-react"

export function PageHeading({ title, count, action, onCreate }) {
  return (
    <div className="title mb-5 flex flex-wrap items-center gap-2 min-[761px]:mb-6 min-[761px]:gap-3">
      <h1>{title}</h1>
      {count != null && (
        <span className="min-w-7 rounded-lg border bg-rail px-1 text-center text-sm leading-6 font-medium text-muted max-[401px]:hidden">
          {count}
        </span>
      )}
      {action && (
        <button className="primary ml-auto max-[761px]:gap-1 max-[761px]:px-2 max-[761px]:text-xs" onClick={() => onCreate()}>
          <Plus />
          {action}
        </button>
      )}
    </div>
  )
}
