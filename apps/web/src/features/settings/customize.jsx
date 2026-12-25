import { useState } from "react"
import { Modal, Actions } from "../../components/ui.jsx"
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react"
import { uid } from "../../lib/data.js"

export function Customize({ app }) {
  const [blocks, set] = useState(app.blocks),
    [cols, columns] = useState(app.columns),
    [name, write] = useState("")
  function move(i, n) {
    const a = [...blocks]
    a.splice(i + n, 0, ...a.splice(i, 1))
    set(a)
  }
  return (
    <Modal title="Customize workspace" close={app.close}>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          app.change({ ...app.data, blocks, columns: cols })
          app.close()
        }}
      >
        <h3>Sidebar blocks</h3>
        {blocks.map((b, i) => (
          <div className="row" key={b.id}>
            {b.name}
            <span className="flex-1" />
            <button type="button" aria-label="Move up" disabled={!i} onClick={() => move(i, -1)}>
              <ArrowUp />
            </button>
            <button
              type="button"
              aria-label="Move down"
              disabled={i === blocks.length - 1}
              onClick={() => move(i, 1)}
            >
              <ArrowDown />
            </button>
            <button
              type="button"
              onClick={() => set(blocks.map((x) => (x === b ? { ...x, hidden: !x.hidden } : x)))}
            >
              {b.hidden ? "Show" : "Hide"}
            </button>
          </div>
        ))}
        <div className="row flex-wrap">
          {["Notes", "Tasks"].map((n) => (
            <button
              className="secondary-button"
              type="button"
              key={n}
              onClick={() => set([...blocks, { id: uid(), name: n }])}
            >
              <Plus />
              {n}
            </button>
          ))}
        </div>
        <h3>Custom table columns</h3>
        {cols.map((c) => (
          <div key={c.id} className="row">
            {c.name}
            <span className="flex-1" />
            <button
              type="button"
              aria-label="Remove column"
              onClick={() => columns(cols.filter((x) => x !== c))}
            >
              <Trash2 />
            </button>
          </div>
        ))}
        <div className="row">
          <input
            aria-label="Column name"
            value={name}
            onChange={(e) => write(e.target.value)}
            placeholder="e.g. Salary range"
          />
          <button
            type="button"
            className="secondary-button"
            disabled={!name.trim()}
            onClick={() => {
              columns([...cols, { id: uid(), name }])
              write("")
            }}
          >
            Add column
          </button>
        </div>
        <Actions />
      </form>
    </Modal>
  )
}
