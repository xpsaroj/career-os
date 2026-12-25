// URLs carry only document IDs and starter choices. Private content stays in the workspace.
export function editorHref({ id, job, kind, template, example, copy, upload } = {}) {
  if (id) return "/resumes/" + encodeURIComponent(id)
  const query = new URLSearchParams()
  if (job) query.set("job", job)
  if (kind === "CV") query.set("kind", kind)
  if (template) query.set("template", template)
  if (example) query.set("example", "1")
  if (copy) query.set("copy", copy)
  if (upload) query.set("upload", upload)
  return "/resumes/new" + (query.size ? "?" + query : "")
}
