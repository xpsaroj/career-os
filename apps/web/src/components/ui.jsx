import { useForm } from "react-hook-form"
import React, { useEffect, useRef } from "react"
import { X, Trash2 } from "lucide-react"
import { FcGoogle } from "react-icons/fc"
import { BiLogoAdobe } from "react-icons/bi"
import { FaAmazon, FaMicrosoft } from "react-icons/fa6"
import { SiAtlassian, SiCisco, SiTesla } from "react-icons/si"
const logos = new Set([
  "apple",
  "ibm",
  "intel",
  "meta",
  "netflix",
  "nvidia",
  "slack",
  "github",
  "linear",
  "cloudflare",
  "notion",
  "vercel",
  "stripe",
  "spotify",
  "dropbox",
  "docker",
  "gitlab",
  "figma",
  "gmail",
])
const marks = new Map([
  ["atlassian", [SiAtlassian, "#1769df"]],
  ["google", [FcGoogle]],
  ["microsoft", [FaMicrosoft, "#1671bf"]],
  ["amazon", [FaAmazon, "#ed8b00"]],
  ["cisco", [SiCisco, "#087fac"]],
  ["adobe", [BiLogoAdobe, "#eb1000"]],
  ["tesla", [SiTesla, "#cc162b"]],
])
export function Logo({ name }) {
  const key = name.trim().toLowerCase()
  const [Mark, color] = marks.get(key) || []
  const image = logos.has(key) && "/logos/" + key + ".svg"
  return (
    <span aria-hidden="true" className={"logo " + (image || Mark ? key : "")}>
      {image ? <img alt="" src={image} /> : Mark ? <Mark color={color} /> : name[0]}
    </span>
  )
}
export function Icon({ icon: I, label, ...props }) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      {...props}
      className={"icon " + (props.className || "")}
    >
      <I />
    </button>
  )
}
export function Modal({ title, close, children, drawer, expanded, headerAction }) {
  const ref = useRef()
  useEffect(() => {
    ref.current.showModal()
  }, [])
  return (
    <dialog
      ref={ref}
      className={drawer ? (expanded ? "drawer expanded" : "drawer") : ""}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      aria-label={title}
    >
      <header>
        <h2>{title}</h2>
        {headerAction}
        <Icon icon={X} label="Close" onClick={close} />
      </header>
      {children}
    </dialog>
  )
}
export function Field({ label, options, area, ...p }) {
  return (
    <label>
      {label}
      {options ? (
        <select {...p}>
          {options.map((o) =>
            typeof o === "string" ? (
              <option key={o}>{o}</option>
            ) : (
              <option value={o.value} key={o.value}>
                {o.label}
              </option>
            ),
          )}
        </select>
      ) : area ? (
        <textarea {...p} />
      ) : (
        <input {...p} />
      )}
    </label>
  )
}
// Form values include non-input properties such as document and application IDs.
// Preserve them when a picker or editor changes multiple fields at once.
export function useRecordForm(defaultValues) {
  const { watch, register, setValue } = useForm({ defaultValues })
  const values = watch()
  const set = (next) => {
    for (const [key, value] of Object.entries(next)) {
      if (value !== values[key] && safeField(key)) setValue(key, value, { shouldDirty: true })
    }
  }
  const field = (key, label, props = {}) => {
    if (!safeField(key)) return null
    return <Field key={key} label={label} {...register(key)} value={values[key] ?? ""} {...props} />
  }
  return [values, field, set]
}

function safeField(key) {
  return /^[a-zA-Z0-9_-]+$/.test(key) && !Object.hasOwn(Object.prototype, key) && key !== "prototype"
}

export function Actions({ remove, children, save = "Save changes" }) {
  return (
    <footer>
      {remove && <Icon label="Delete" icon={Trash2} className="danger" onClick={remove} />}
      <span className="flex-1" />
      {children}
      <button className="primary" type="submit">
        {save}
      </button>
    </footer>
  )
}
export function JobSelect({ jobs, value, change, required = false }) {
  return (
    <Field
      label="Application"
      required={required}
      value={value || ""}
      onChange={(e) => change(e.target.value)}
      options={[
        { value: "", label: required ? "Choose application" : "No linked application" },
        ...jobs.map((j) => ({ value: j.id, label: j.company + " · " + j.role })),
      ]}
    />
  )
}
