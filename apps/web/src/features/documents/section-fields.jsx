import { Plus } from "lucide-react"
import { Field } from "../../components/ui.jsx"

export function SectionFields({ source, change }) {
  let data
  try {
    data = JSON.parse(source)
    if (
      typeof data.name !== "string" ||
      typeof data.contact !== "string" ||
      !Array.isArray(data.sections) ||
      data.sections.some((s) => typeof s?.title !== "string" || !Array.isArray(s.lines) ||
        s.lines.some((line) => typeof line !== "string"))
    ) throw Error()
  } catch {
    return <p role="alert">Switch to JSON and correct the resume structure.</p>
  }
  const update = (patch) => change(JSON.stringify({ ...data, ...patch }, null, 2))
  function edit(i, patch) {
    update({ sections: data.sections.map((s, j) => (j === i ? { ...s, ...patch } : s)) })
  }
  function move(i, n) {
    const sections = [...data.sections]
    sections.splice(i + n, 0, ...sections.splice(i, 1))
    update({ sections })
  }
  return (
    <div className="stack">
      <Field
        label="Full name"
        value={data.name || ""}
        onChange={(e) => update({ name: e.target.value })}
      />
      <Field
        label="Contact line"
        value={data.contact || ""}
        onChange={(e) => update({ contact: e.target.value })}
      />
      <small>Use “Role | Company | Dates” for each entry. Start bullet lines with “- ”.</small>
      {data.sections.map((s, i) => (
        <details key={i}>
          <summary>{s.title || "Untitled section"}</summary>
          <Field
            label="Section heading"
            value={s.title}
            onChange={(e) => edit(i, { title: e.target.value })}
          />
          <Field
            area
            label="Content"
            rows={10}
            className="resize-y leading-relaxed"
            value={s.lines.join("\n")}
            onChange={(e) => edit(i, { lines: e.target.value.split("\n") })}
          />
          <div className="row flex-wrap">
            <button type="button" disabled={!i} onClick={() => move(i, -1)}>
              Move up
            </button>
            <button type="button" disabled={i === data.sections.length - 1} onClick={() => move(i, 1)}>
              Move down
            </button>
            <button
              className="danger"
              type="button"
              onClick={() => {
                if (confirm("Remove this section?"))
                  update({ sections: data.sections.filter((_, j) => i !== j) })
              }}
            >
              Remove
            </button>
          </div>
        </details>
      ))}
      <button
        type="button"
        className="secondary-button"
        onClick={() => update({ sections: [...data.sections, { title: "New section", lines: [""] }] })}
      >
        <Plus />
        Add section
      </button>
    </div>
  )
}
