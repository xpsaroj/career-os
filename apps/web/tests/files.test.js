import test from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { bindSession, digest } from "../src/lib/api.js"
import { storeFile, readFile } from "../src/lib/files.js"
import { checkFile } from "../src/lib/file-types.js"

const bytes = new Uint8Array(readFileSync("public/icon-192.png"))
const file = await digest(bytes)
const workspace = {
  jobs: [],
  docs: [{ id: "doc", name: "Image", file, format: "PNG" }],
  events: [],
  drafts: [],
}

function mockSession(t) {
  bindSession("active")
  t.after(() => bindSession(null))
}

test("file validation checks size, type and IDs prior to upload", async (t) => {
  const fetch = t.mock.method(globalThis, "fetch", () => assert.fail("unexpected request"))
  assert.throws(() => checkFile(bytes, "PDF"))
  assert.throws(() => checkFile(new Uint8Array(5242881), "PNG"))
  await assert.rejects(storeFile(bytes, "PDF"))
  await assert.rejects(readFile({ file: "../workspace" }))
  assert.equal(fetch.mock.callCount(), 0)
})

test("upload and download round trip a real image through authenticated file endpoints", async (t) => {
  mockSession(t)
  const fetch = t.mock.method(globalThis, "fetch", async (url, options) => {
    assert.ok(url.endsWith("/api/files/" + file))
    assert.equal(options.headers["X-CareerOS-Session"], "active")
    assert.equal(options.credentials, "include")
    if (options.method === "PUT") {
      assert.deepEqual(options.body, bytes)
      return new Response(null, { status: 204 })
    }
    return new Response(bytes)
  })
  assert.equal(await storeFile(bytes, "PNG"), file)
  assert.deepEqual(await readFile(workspace.docs[0]), bytes)
  assert.equal(fetch.mock.callCount(), 2)
})

test("a corrupted download fails verification", async (t) => {
  mockSession(t)
  t.mock.method(globalThis, "fetch", async () => new Response("unexpected content"))
  await assert.rejects(readFile(workspace.docs[0]), /checksum/)
})

test("a file opened in one session is fetched again after account switch", async (t) => {
  mockSession(t)
  t.mock.method(globalThis, "fetch", async (_, opts) =>
    opts.headers["X-CareerOS-Session"] === "active"
      ? new Response(bytes)
      : Response.json({ error: "Document not found." }, { status: 404 }),
  )
  await readFile(workspace.docs[0])
  bindSession("another")
  await assert.rejects(readFile(workspace.docs[0]), { status: 404 })
})

test("saved draft attachments use the same object store", async (t) => {
  const { storeAttachments } = await import("../src/lib/files.js")
  mockSession(t)
  const requests = t.mock.method(globalThis, "fetch", async (url, options) => {
    assert.ok(url.endsWith("/api/files/" + file))
    return options.method === "PUT" ? new Response(null, { status: 204 }) : new Response(bytes)
  })
  const attachments = await storeAttachments([new File([bytes], "profile.png")])
  assert.equal(attachments[0].file, file)
  assert.deepEqual(await storeAttachments(attachments), attachments)
  assert.deepEqual(await readFile(attachments[0]), bytes)
  assert.equal(requests.mock.callCount(), 2)
})
