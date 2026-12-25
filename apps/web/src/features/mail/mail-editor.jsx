import React, { useState, useRef } from "react"
import {
  Bold,
  Italic,
  Underline,
  Strikethrough,
  Link2,
  List,
  ListOrdered,
  Quote,
  RemoveFormatting,
  Paperclip,
  X,
  Palette,
} from "lucide-react"
import { Icon } from "../../components/ui.jsx"
import { emailContent } from "./email-format.js"

export function MailEditor({ value = "", change, content, files, attach, doc, detach, fail }) {
  const [preview, show] = useState(false)
  const field = useRef(),
    picker = useRef()
  function format(before, after = before, line = false) {
    const input = field.current
    let start = input.selectionStart,
      end = input.selectionEnd
    if (line) start = value.lastIndexOf("\n", start - 1) + 1
    const text = value.slice(start, end) || "text"
    let result = before + text + after
    if (line)
      result = text
        .split("\n")
        .map((s, i) => (before === "1. " ? i + 1 + ". " : before) + s)
        .join("\n")
    if (!before) result = emailContent(text).text
    change(value.slice(0, start) + result + value.slice(end))
    requestAnimationFrame(() => {
      input.focus()
      input.setSelectionRange(start + before.length, start + result.length - after.length)
    })
  }
  function link() {
    const url = prompt("Link address", "https://")?.trim()
    if (!url) return
    if (!/^(https?:\/\/|mailto:)\S+$/i.test(url)) return fail("Enter an https, http or mailto link.")
    format("[", "](" + url.replaceAll(")", "%29").replaceAll("(", "%28") + ")")
  }
  const actions = [
    [Bold, "Bold", "**"],
    [Italic, "Italic", "*"],
    [Underline, "Underline", "<u>", "</u>"],
    [Strikethrough, "Strikethrough", "~~"],
    [Link2, "Insert link"],
    [List, "Bulleted list", "- ", "", true],
    [ListOrdered, "Numbered list", "1. ", "", true],
    [Quote, "Quote", "> ", "", true],
    [RemoveFormatting, "Clear formatting", ""],
  ]
  return (
    <div className="message">
      <div className="row">
        <strong>Message</strong>
        <span className="flex-1" />
        {["Markdown", "Preview"].map((label, i) => (
          <button type="button" key={label} aria-pressed={preview === !!i} onClick={() => show(!!i)}>
            {label}
          </button>
        ))}
      </div>
      <div className="writing">
        <textarea
          ref={field}
          aria-label="Message"
          hidden={preview}
          rows={8}
          value={value}
          placeholder="Write or paste your message here"
          onChange={(e) => change(e.target.value)}
          onKeyDown={(e) => {
            const i = ["b", "i", "u", "s", "k"].indexOf(e.key.toLowerCase())
            if ((e.ctrlKey || e.metaKey) && i >= 0 && i !== 3) {
              e.preventDefault()
              if (i === 4) link()
              else format(...actions[i].slice(2))
            }
          }}
        />
        {preview && (
          <div
            className="mail-preview"
            dangerouslySetInnerHTML={{
              __html: content.html || "Your message preview will appear here.",
            }}
          />
        )}
        <div className="format-bar" role="group" aria-label="Message tools">
          <input
            type="file"
            hidden
            multiple
            ref={picker}
            onChange={(e) => {
              const next = [...files, ...e.target.files]
              e.target.value = ""
              if (next.length > 20) return fail("Choose up to 20 attachments.")
              if (next.reduce((sum, f) => sum + f.size, 0) > 20 * 1024 * 1024)
                return fail("Choose files totaling up to 20 MB.")
              attach(next)
              fail("")
            }}
          />
          <Icon icon={Paperclip} label="Attach files" onClick={() => picker.current.click()} />
          {!preview && (
            <>
              <select
                aria-label="Font size"
                value=""
                onChange={(e) => format('<span style="font-size:' + e.target.value + 'px">', "</span>")}
              >
                <option value="" disabled>
                  Size
                </option>
                <option value="12">Small</option>
                <option value="16">Normal</option>
                <option value="20">Large</option>
              </select>
              {actions.map(([icon, label, ...args]) => (
                <Icon
                  key={label}
                  icon={icon}
                  label={label}
                  onClick={() => (args.length ? format(...args) : link())}
                />
              ))}
              <label title="Text color">
                <Palette />
                <input
                  type="color"
                  aria-label="Text color"
                  onChange={(e) => format('<span style="color:' + e.target.value + '">', "</span>")}
                />
              </label>
            </>
          )}
        </div>
      </div>
      {doc && (
        <div className="attachment">
          <Paperclip />
          <span>
            {doc.name} · {doc.format || "PDF"}
          </span>
          <Icon icon={X} label="Remove document" onClick={detach} />
        </div>
      )}
      {files.map((file, i) => (
        <div key={i} className="attachment">
          <Paperclip />
          <span>
            {file.name} · {Math.ceil(file.size / 1024)} KB
          </span>
          <Icon
            icon={X}
            label={"Remove " + file.name}
            onClick={() => attach(files.filter((_, n) => i !== n))}
          />
        </div>
      ))}
      {!!files.length && (
        <small>
          Saving a draft uploads PDF, Word, PNG and JPEG files up to 5 MB each. For other files, download
          the .eml instead.
        </small>
      )}
    </div>
  )
}
