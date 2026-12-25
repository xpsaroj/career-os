import test from "node:test"
import assert from "node:assert/strict"
import { api, bindSession, json, origin } from "../src/lib/api.js"
import { connect, createSync, reconcile } from "../src/features/workspace/sync.js"

test("API sends credentials and a tab binding without exposing cookies to JS", async (t) => {
  bindSession("session-id")
  t.after(() => bindSession(null))
  t.mock.method(globalThis, "fetch", async (url, opts) => {
    assert.equal(url, origin + "/api/workspace")
    assert.equal(opts.headers["X-CareerOS-Session"], "session-id")
    assert.equal(opts.headers.Authorization, undefined)
    assert.equal(opts.credentials, "include")
    assert.equal(opts.redirect, "error")
    assert.equal(opts.headers["Content-Type"], "application/json")
    return Response.json({ error: "Conflict" }, { status: 409 })
  })
  await assert.rejects(api("workspace", json("PUT", {})), { status: 409 })
})

test("no private request is made while signed out", async (t) => {
  bindSession(null)
  const fetch = t.mock.method(globalThis, "fetch", () => assert.fail("unexpected request"))
  await assert.rejects(api("workspace"), /Sign in/)
  assert.equal(fetch.mock.callCount(), 0)
})

test("pending changes cannot load offline or cross account boundaries", async (t) => {
  bindSession("one")
  t.after(() => bindSession(null))
  const fetch = t.mock.method(globalThis, "fetch", async () =>
    Response.json({ revision: 2, data: { name: "My data" } }),
  )
  const first = await connect({ id: "alice" })
  assert.equal(first.snapshot.data.name, "My data")
  assert.equal(first.cache, undefined)
  fetch.mock.mockImplementation(async () => {
    throw Error("offline")
  })
  await assert.rejects(connect({ id: "alice" }), /offline/)
  fetch.mock.mockImplementation(async () => Response.json({ revision: 0, data: { name: "" } }))
  bindSession("two")
  assert.equal((await connect({ id: "bob" })).snapshot.data.name, "")
  fetch.mock.mockImplementation(async () => Response.json({ error: "Expired" }, { status: 401 }))
  await assert.rejects(connect({ id: "alice" }), { status: 401 })
})

test("late responses are discarded after the active login changes", async (t) => {
  bindSession("a")
  t.after(() => bindSession(null))
  t.mock.method(globalThis, "fetch", async () => {
    bindSession("b")
    return Response.json({ name: "Account A" })
  })
  await assert.rejects(api("workspace"), /Session changed/)
})

test("edits during a save are coalesced using the acknowledged revision", async (t) => {
  const calls = []
  let finish
  const first = new Promise((resolve) => {
    finish = resolve
  })
  const sync = createSync(
    { snapshot: { revision: 3 } },
    () => {},
    async (change) => {
      calls.push(change)
      return calls.length === 1 ? first : { revision: 5 }
    },
  )
  sync.change({ name: "first" })
  sync.change({ name: "second" })
  sync.change({ name: "last" })
  assert.equal(calls.length, 1)
  assert.ok(sync.pending())
  finish({ revision: 4 })
  await new Promise((resolve) => setImmediate(resolve))
  assert.deepEqual(
    calls.map((c) => [c.data.name, c.revision]),
    [
      ["first", 3],
      ["last", 4],
    ],
  )
  assert.equal(sync.pending(), false)
})

test("conflicts retain edits and do not automatically retry", async (t) => {
  const statuses = []
  let attempts = 0
  const sync = createSync(
    { snapshot: { revision: 2 } },
    (s) => statuses.push(s),
    async () => {
      attempts++
      throw Object.assign(Error("Conflict"), { status: 409 })
    },
  )
  sync.change({ name: "offline" })
  await new Promise((resolve) => setImmediate(resolve))
  await sync.flush()
  assert.equal(attempts, 1)
  assert.equal(statuses.at(-1), "Conflict")
  assert.ok(sync.pending())
})

test("only an acknowledgement of our own change advances a pending snapshot", () => {
  const local = { revision: 2, pending: "two", inFlight: "one", data: { name: "pending" } }
  assert.equal(reconcile(local, { revision: 3, changeId: "other" }), local)
  assert.deepEqual(reconcile(local, { revision: 3, changeId: "one" }), {
    ...local,
    revision: 3,
    inFlight: null,
  })
  const ack = { revision: 4, changeId: "two" }
  assert.equal(reconcile(local, ack), ack)
})

test("link requests and confirmation send credentials only in POST bodies", async (t) => {
  bindSession(null)
  let calls = 0
  t.mock.method(globalThis, "fetch", async (url, opts) => {
    assert.ok(["request", "preview", "verify"].some((path) => url === origin + "/api/auth/" + path))
    assert.equal(opts.method, "POST")
    assert.equal(opts.headers["X-CareerOS-Session"], undefined)
    assert.equal(opts.cache, "no-store")
    assert.equal(opts.credentials, "include")
    calls++
    return new Response(null, { status: 202 })
  })
  await api("auth/request", json("POST", { email: "someone@example.org" }))
  for (const action of ["preview", "verify"])
    await api("auth/" + action, json("POST", { token: "a".repeat(64) }))
  assert.equal(calls, 3)
})
