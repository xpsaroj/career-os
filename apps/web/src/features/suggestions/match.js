export function companySite(value) {
  const text = value.trim()
  const url = new URL(/^[a-z]+:/i.test(text) ? text : "https://" + text)
  if (
    url.protocol !== "https:" ||
    url.password ||
    url.username ||
    url.port ||
    !url.hostname.includes(".")
  )
    throw Error("Enter a public HTTPS website.")
  url.hash = ""
  for (const key of [...url.searchParams.keys()])
    if (/^(utm_|ref$|source$)/i.test(key)) url.searchParams.delete(key)
  return url.href
}
export function matchOpenings(
  items,
  jobs,
  { keywords = "", location = "", remote = false, company = "" } = {},
) {
  const terms = keywords
    .toLowerCase()
    .split(",")
    .map((t) => t.trim())
    .filter(Boolean)
  const saved = new Set(jobs.filter((j) => j.url).map((j) => j.url))
  const unique = new Map()
  for (const item of items) {
    const { role, url, companyId } = item
    if (company && companyId !== company) continue
    const place = (item.location || "") + (item.remote ? " Remote" : "")
    if (!place.toLowerCase().includes(location.trim().toLowerCase())) continue
    if (remote && !/\bremote\b/i.test(place + " " + role)) continue
    const score = terms.filter((t) => role.toLowerCase().includes(t)).length
    if (terms.length && !score) continue
    if (!unique.has(url + "|" + role))
      unique.set(url + "|" + role, { ...item, score, saved: saved.has(url) })
  }
  return [...unique.values()].sort(
    (a, b) =>
      Number(a.saved) - Number(b.saved) ||
      b.score - a.score ||
      (b.posted || "").localeCompare(a.posted || "") ||
      a.role.localeCompare(b.role),
  )
}
