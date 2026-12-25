import { Layers } from "lucide-react"

export function Brand() {
  return (
    <span className="inline-flex items-center gap-2.5 text-xl font-bold tracking-tight text-ink">
      <span className="grid size-9 place-items-center rounded-xl bg-primary text-on-primary">
        <Layers className="size-5" />
      </span>
      CareerOS
    </span>
  )
}
