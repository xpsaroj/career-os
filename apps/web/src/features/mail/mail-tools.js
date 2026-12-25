import { promptFor } from "../documents/documents.js"
import { analysisPrompt } from "./ai.js"

export function composeURL(draft) {
  const url = new URL("https://mail.google.com/mail/")
  url.search = new URLSearchParams({
    view: "cm",
    fs: "1",
    to: draft.to || "",
    su: draft.subject || "",
    body: draft.body || "",
  })
  for (const key of ["cc", "bcc"]) if (draft[key]) url.searchParams.set(key, draft[key])
  return url.href
}
export function conversationURL(draft) {
  if (/^[0-9a-f]{10,32}$/i.test(draft.thread || ""))
    return "https://mail.google.com/mail/#all/" + draft.thread
  return "https://mail.google.com/mail/#search/" + encodeURIComponent(draft.to || draft.subject || "")
}
export function mailPrompt(job, doc, draft, api = false) {
  const context =
    "Additional facts and instructions from me: " +
    (draft.context || "None supplied") +
    "\nCurrent draft: " +
    (draft.body || "None") +
    "\nSender: " +
    (draft.name || "Use no signature unless supplied")
  if (draft.reply) {
    const message = {
      body: draft.received || "[paste recruiter message here]",
      date: draft.receivedAt,
      subject: draft.subject,
    }
    const analysis = analysisPrompt(job || { company: "the employer", role: "the position" }, message)
    return analysis + "\n\n" + context + "\nUse only supplied availability. Do not include placeholders."
  }
  const prompt = promptFor(job, doc, true)
  return (
    prompt +
    "\n\n" +
    context +
    (api ? '\nReturn the subject and message as JSON only: {"subject":"...","body":"..."}.' : "")
  )
}
