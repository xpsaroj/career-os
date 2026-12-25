import test from "node:test"
import assert from "node:assert/strict"
import { seed } from "../src/lib/data.js"
test("Install icons, offline fallback and API cache exclusions", async () => {
  const { readFileSync } = await import("node:fs")
  const { runInNewContext } = await import("node:vm")
  const manifest = JSON.parse(readFileSync("public/manifest.webmanifest"))
  assert.equal(manifest.display, "standalone")
  for (const icon of manifest.icons) {
    const png = readFileSync("public" + icon.src)
    assert.equal(png.readUInt32BE(16) + "x" + png.readUInt32BE(20), icon.sizes)
  }
  const events = {},
    origin = "https://career.example"
  let shell = []
  const cache = {
    addAll: async (files) => {
      shell = files
    },
    match: (path) => (shell.includes(path) ? "cached" : undefined),
  }
  runInNewContext(readFileSync("public/sw.js", "utf8"), {
    self: { location: { origin }, addEventListener: (n, f) => (events[n] = f) },
    caches: { open: async () => cache },
    URL,
    fetch: async () => {
      throw Error("offline")
    },
  })
  let pending
  events.install({ waitUntil: (p) => (pending = p) })
  await pending
  for (const path of shell) if (path !== "/") assert.ok(readFileSync("public" + path).length)
  const request = (url) => {
    let reply
    events.fetch({
      request: { url, method: "GET", mode: "navigate", headers: new Headers() },
      respondWith: (p) => (reply = p),
    })
    return reply
  }
  assert.equal(await request(origin + "/"), "cached")
  assert.equal(request(origin + "/api/workspace"), undefined)
  assert.equal(request(origin + "/api/files/test"), undefined)
  assert.equal(request("https://gmail.googleapis.com/"), undefined)
})
test("Model generation produces editable messages and never calls Gmail", async () => {
  const { analyze } = await import("../src/features/mail/ai.js")
  const old = globalThis.fetch
  const model = { provider: "OpenAI-compatible", url: "https://model.example/chat", model: "test" }
  try {
    globalThis.fetch = async (url, request) => {
      assert.equal(url.href, model.url)
      const content = JSON.parse(request.body).messages[0].content
      return Response.json({ choices: [{ message: { content } }] })
    }
    const application = { subject: "Engineer", body: "Hello" }
    assert.deepEqual(await analyze(model, JSON.stringify(application), false), application)
    const review = await analyze(
      model,
      JSON.stringify({ summary: "Interview", reply: "Thank you", date: "2026-12-21" }),
    )
    assert.equal(review.reply, "Thank you")
    assert.equal(review.date, "2026-12-21")
  } finally {
    globalThis.fetch = old
  }
})
test("Suggestions rank matches, filter by location and recognize saved links", async () => {
  const { matchOpenings, companySite } = await import("../src/features/suggestions/match.js")
  assert.equal(companySite("example.org/careers?utm_source=test"), "https://example.org/careers")
  const items = [
    { role: "Engineer", url: "a", location: "London" },
    { role: "Network Engineer", url: "b", location: "Nepal", remote: true },
    { role: "Retail", url: "c" },
  ]
  assert.equal(matchOpenings(items, [], { keywords: "network, engineer" })[0].url, "b")
  assert.equal(matchOpenings(items, [{ url: "b" }], { remote: true, location: "nep" })[0].saved, true)
  assert.equal(matchOpenings(items, [], { keywords: "analyst" }).length, 0)
})
test("Clear examples keeps real work, including links to example companies", async () => {
  const { clearExamples } = await import("../src/lib/data.js")
  const original = seed()
  const real = { id: "my-event", job: "0" }
  original.events.push(real)
  original.jobs.push({ id: "custom" })
  original.docs.push({ job: "1" })
  original.drafts.push({ job: "2" })
  const cleaned = clearExamples(original)
  assert.deepEqual(
    cleaned.jobs.map((j) => j.id),
    ["0", "1", "2", "custom"],
  )
  assert.ok(cleaned.jobs.every((j) => !j.sample))
  assert.deepEqual(cleaned.events, [real])
  assert.ok(original.jobs[0].sample)
  assert.deepEqual(clearExamples(seed()).jobs, [])
  assert.deepEqual(clearExamples(seed()).events, [])
})

test("upcoming interviews respect the saved zone when the device travels", async () => {
  const { isUpcoming } = await import("../src/lib/data.js")
  const now = new Date("2026-12-24T06:15:00Z")
  const event = { date: "2026-12-24", time: "12:00", timeZone: "Asia/Kathmandu" }
  assert.ok(isUpcoming(event, now))
  assert.equal(isUpcoming({ ...event, time: "11:59" }, now), false)
  assert.ok(isUpcoming({ ...event, time: "11:59", timeZone: "UTC" }, now))
})
