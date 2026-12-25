export const stages = ["Saved", "Applied", "Interview", "Technical", "Offer", "Rejected", "Withdrawn"]
export const types = [
  "Interview",
  "Technical round",
  "Phone screen",
  "Final interview",
  "Follow-up",
  "Deadline",
  "Other",
]
export const iso = (d) =>
  [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, "0"),
    String(d.getDate()).padStart(2, "0"),
  ].join("-")
export function offset(n = 0, d = new Date()) {
  const t = new Date(d)
  t.setDate(t.getDate() + n)
  return iso(t)
}
export const format = (d, opts = { month: "short", day: "numeric" }) =>
  d ? new Date(d.includes("T") ? d : d + "T12:00").toLocaleDateString("en-US", opts) : "—"
const deviceZone = Intl.DateTimeFormat().resolvedOptions().timeZone
const clocks = new Map()

// The calendar shows an event's original wall time, even when travelling.
export function time(event) {
  const display = new Date(event.date + "T" + event.time + "Z").toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
    timeZone: "UTC",
  })
  return event.timeZone && event.timeZone !== deviceZone ? display + " " + event.timeZone : display
}

export function isUpcoming(event, now) {
  const zone = event.timeZone || deviceZone
  if (zone === deviceZone) return new Date(event.date + "T" + event.time) >= now
  if (!clocks.has(zone)) {
    clocks.set(
      zone,
      new Intl.DateTimeFormat("en-CA", {
        timeZone: zone,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hourCycle: "h23",
      }),
    )
  }
  const { year, month, day, hour, minute, second } = Object.fromEntries(
    clocks
      .get(zone)
      .formatToParts(now)
      .map(({ type, value }) => [type, value]),
  )
  return (
    event.date + event.time + ":00" >=
    year + "-" + month + "-" + day + hour + ":" + minute + ":" + second
  )
}
export const order = (a, b) => (a.date + a.time).localeCompare(b.date + b.time)
export const future = (e) => isUpcoming(e, new Date())
export const uid = () => crypto.randomUUID()
export function seed() {
  const jobs = [
    ["GitHub", "Backend Engineer", 2, 2, "Replied"],
    ["Linear", "Software Engineer", 1, 3, "Sent"],
    ["Cloudflare", "Security Engineer", 3, 4, "Replied"],
    ["Notion", "Frontend Engineer", 1, 5, "Sent"],
    ["Vercel", "Platform Engineer", 0, 0, ""],
    ["Stripe", "Software Engineer", 2, 7, "Replied"],
    ["Spotify", "Network Engineer", 1, 8, "Sent"],
    ["Dropbox", "Systems Engineer", 4, 10, "Replied"],
    ["Atlassian", "DevOps Engineer", 5, 11, "Replied"],
    ["Docker", "Cloud Engineer", 0, 0, ""],
    ["GitLab", "Security Analyst", 1, 14, "Sent"],
    ["Figma", "Frontend Engineer", 5, 17, "Replied"],
  ].map(([company, role, s, n, mail], i) => ({
    company,
    role,
    status: stages[s],
    date: n ? offset(-n) : "",
    mail,
    id: String(i),
    sample: true,
  }))
  const events = [
    [0, 0, "14:00", 0],
    [2, 1, "10:30", 1],
    [5, 2, "15:00", 2],
    [3, 4, "09:00", 4],
    [4, 6, "17:00", 5],
    [1, 5, "11:00", 4],
  ].map(([job, n, time2, k], i) => ({
    id: "e" + i,
    job: String(job),
    date: offset(n),
    time: time2,
    type: types[k],
    sample: true,
  }))
  return { jobs, events, docs: [], drafts: [], name: "" }
}
export const example = {
  name: "Your name",
  contact: "Email · Location · Portfolio",
  sections: [
    { title: "Summary", lines: ["Describe your engineering focus."] },
    { title: "Experience", lines: ["Role | Company | Dates", "- Describe a project and its impact."] },
    { title: "Education", lines: ["Degree | Institution"] },
    { title: "Skills", lines: ["Languages, frameworks and tools"] },
  ],
}
export const cvExample = {
  name: "Your name",
  contact: "Email · Location · Portfolio · Research profile",
  sections: [
    { title: "Profile", lines: ["Describe your technical focus and research interests."] },
    { title: "Education", lines: ["Degree | University | Dates", "Thesis and supervisor"] },
    {
      title: "Professional experience",
      lines: ["Role | Organization | Dates", "- Responsibilities and measurable results."],
    },
    {
      title: "Research and projects",
      lines: ["Project | Lab or institution | Dates", "- Describe your contribution and findings."],
    },
    { title: "Publications and presentations", lines: ["Authors, title, venue, year and DOI"] },
    { title: "Teaching and service", lines: ["Role | Organization | Dates"] },
    { title: "Awards and certifications", lines: ["Name | Issuer | Year"] },
    { title: "Technical skills", lines: ["Languages, platforms and tools"] },
  ],
}

export function clearExamples(data) {
  const events = data.events.filter((e) => !e.sample)
  const linked = new Set([...events, ...data.docs, ...data.drafts].map((item) => item.job))
  const jobs = data.jobs
    .filter((j) => !j.sample || linked.has(j.id))
    .map((j) => (j.sample ? { ...j, sample: false } : j))
  return { ...data, jobs, events }
}
