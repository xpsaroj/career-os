// Run only in the disposable project created by scripts/test.sh.
import assert from "node:assert/strict"
import { createHash, randomUUID } from "node:crypto"

import { inbox } from "./mailpit.js"
import { setTimeout as sleep } from "node:timers/promises"

const { messages, waitFor } = inbox("http://mailpit:8025")
const origin = process.env.TEST_WEB_ORIGIN
assert.ok(origin, "Use scripts/test.sh")
const base = "http://server:8080/api/"
const suffix = randomUUID()
const alice = { email: "alice-" + suffix + "@example.org" }
const bob = { email: "bob-" + suffix + "@example.org" }

function request(path, auth = {}, method = "GET", data) {
  const binary = Buffer.isBuffer(data)
  return fetch(base + path, {
    method,
    headers: {
      Origin: origin,
      ...auth,
      ...(data && { "Content-Type": binary ? "application/octet-stream" : "application/json" }),
    },
    body: binary ? data : JSON.stringify(data),
    redirect: "error",
  })
}
async function sign({ email }, existing = {}) {
  const subject = "Your CareerOS sign-in link"
  const seen = (await messages(email, subject)).map((m) => m.ID)
  assert.equal((await request("auth/request", {}, "POST", { email: email.toUpperCase() })).status, 202)
  const text = await waitFor(email, subject, seen)
  assert.ok(text.includes(origin + "/#sign-in="))
  const token = text.match(/#sign-in=([a-f0-9]{64})/)[1]
  const preview = await request("auth/preview", {}, "POST", { token })
  assert.deepEqual(await preview.json(), { email })
  assert.equal(preview.headers.has("set-cookie"), false)
  // Two simultaneous uses must issue exactly one session.
  const responses = await Promise.all(
    [1, 2].map(() => request("auth/verify", existing, "POST", { token })),
  )
  assert.deepEqual(responses.map((r) => r.status).sort(), [200, 400])
  const response = responses.find((r) => r.ok)
  assert.equal((await request("auth/preview", {}, "POST", { token })).status, 400)
  const cookie = response.headers.get("set-cookie")
  assert.match(cookie, /HttpOnly/i)
  assert.match(cookie, /SameSite=Strict/i)
  const profile = await response.json()
  assert.ok(profile.session)
  assert.equal(profile.password, undefined)
  assert.equal(profile.role, undefined)
  return { Cookie: cookie.split(";")[0], "X-CareerOS-Session": profile.session }
}
const workspace = async (auth) => {
  const res = await request("workspace", auth)
  assert.equal(res.status, 200)
  assert.equal(res.headers.get("cache-control"), "private, no-store")
  return res.json()
}
assert.equal((await request("workspace")).status, 401)
const preflight = await request(
  "workspace",
  {
    "Access-Control-Request-Method": "PUT",
    "Access-Control-Request-Headers": "x-careeros-session,content-type",
  },
  "OPTIONS",
)
assert.ok(preflight.ok)
assert.equal(preflight.headers.get("access-control-allow-origin"), origin)
assert.equal(preflight.headers.get("access-control-allow-credentials"), "true")
assert.equal(
  (await request("auth/request", { Origin: "https://wrong.example.org" }, "POST", alice)).status,
  403,
)
assert.equal((await request("auth/request", {}, "POST", { email: "invalid" })).status, 400)
assert.equal((await request("auth/verify", {}, "POST", { token: "f".repeat(64) })).status, 400)

const a = await sign(alice)
const b = await sign(bob)
assert.equal(
  (await request("workspace", { Cookie: b.Cookie, "X-CareerOS-Session": a["X-CareerOS-Session"] }))
    .status,
  401,
)
assert.equal((await request("workspace", { ...a, Origin: "https://other.example.org" })).status, 403)
assert.equal((await workspace(a)).revision, 0)
assert.equal((await workspace(b)).revision, 0)

const pdf = Buffer.from("%PDF-1.4\n% CareerOS smoke test\n%%EOF")
const file = createHash("sha256").update(pdf).digest("hex")
const data = {
  name: "Alice",
  jobs: [],
  events: [],
  drafts: [],
  docs: [{ id: "doc", name: "Test", format: "PDF", file }],
}
const write = (auth, changeId, revision = 0, body = data) =>
  request("workspace", auth, "PUT", { revision, changeId, data: body })
const id = randomUUID()
assert.equal((await write(a, id)).status, 422)
assert.equal((await request("files/" + file, a, "PUT", Buffer.from("%PDF-invalid"))).status, 400)
assert.equal((await request("files/" + file, a, "PUT", pdf)).status, 204)
assert.deepEqual(await (await write(a, id)).json(), { revision: 1 })
assert.deepEqual(await (await write(a, id)).json(), { revision: 1 })
assert.equal((await write(a, randomUUID())).status, 409)
assert.deepEqual(await workspace(a), { revision: 1, changeId: id, data })
assert.deepEqual(Buffer.from(await (await request("files/" + file, a)).arrayBuffer()), pdf)

// A digest, revision or change ID copied from another account grants no access.
assert.equal((await request("files/" + file, b)).status, 404)
assert.equal((await write(b, id)).status, 422)
assert.equal((await workspace(b)).data.name, "")
assert.equal((await request("files/" + file, b, "PUT", pdf)).status, 204)
assert.equal((await write(b, id, 0, { ...data, name: "Bob" })).status, 200)
assert.equal((await write(b, randomUUID(), 1, { ...data, name: "Bob", docs: [] })).status, 200)
assert.equal((await request("files/" + file, b)).status, 404)
assert.equal((await request("files/" + file, a)).status, 200)
assert.equal((await workspace(a)).data.name, "Alice")
assert.equal((await request("openings", a, "POST", { url: "http://localhost/" })).status, 400)

const returning = await sign(alice, a)
assert.equal((await request("auth/session", a)).status, 401)
assert.deepEqual((await workspace(returning)).data, data)
assert.equal((await workspace(b)).data.name, "Bob")

const upcoming = new Date(Date.now() + 30 * 60 * 1000).toISOString()
const event = {
  id: "event",
  date: upcoming.slice(0, 10),
  time: upcoming.slice(11, 16),
  timeZone: "UTC",
  type: "Interview",
  title: "Phone call",
  reminderMinutes: 60,
}
const reminder = "Upcoming event in CareerOS"
const scheduled = { ...data, events: [event] }
assert.equal((await write(returning, randomUUID(), 1, scheduled)).status, 200)
const body = await waitFor(alice.email, reminder)
assert.match(body, /Interview.*Phone call/)
assert.ok(body.includes(event.time + " (UTC)"))
assert.equal((await write(returning, randomUUID(), 2, scheduled)).status, 200)
assert.equal(
  (await write(b, randomUUID(), 2, { ...scheduled, docs: [], remindersEnabled: false })).status,
  200,
)
await sleep(11000)
assert.equal((await messages(alice.email, reminder)).length, 1)
assert.equal((await messages(bob.email, reminder)).length, 0)
assert.equal((await request("auth/logout", returning, "POST")).status, 204)
assert.equal((await request("workspace", returning)).status, 401)
assert.equal((await fetch("http://server:8080/readyz")).status, 204)
console.log(
  "Passed email verification, replay, account isolation, logout, CORS, upload, reminder and persistence checks.",
)
