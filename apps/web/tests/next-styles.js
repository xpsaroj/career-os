// Check the actual CSS linked by the home page.
// A successful HTTP response alone can hide a skipped Tailwind transform.
import assert from "node:assert/strict"
import { spawn } from "node:child_process"
import { once } from "node:events"
import { readFile } from "node:fs/promises"
import { setTimeout as sleep } from "node:timers/promises"

const base = "http://127.0.0.1:3000"

async function checkPage(load) {
  const html = await load("/")
  assert.match(html, /Checking your session/)
  const paths = [...html.matchAll(/<link\b[^>]*>/gi)]
    .map(([tag]) => tag)
    .filter((tag) => /\brel="stylesheet"/i.test(tag))
    .map((tag) => tag.match(/\bhref="([^"]+)"/i)?.[1])
  assert.ok(paths.length, "No stylesheet linked from the home page")
  const styles = []
  for (const href of paths) {
    assert.ok(href?.startsWith("/_next/static/"), "Unexpected CSS asset path")
    styles.push(await load(href.replaceAll("&amp;", "&")))
  }
  const css = styles.join("\n")
  assert.ok(!/@(?:apply|theme|source|tailwind)\b/.test(css), "Unprocessed Tailwind directives")
  assert.ok(/\.min-h-dvh\s*\{[^}]*min-height:\s*100dvh/.test(css), "Missing sign-in layout utility")
  assert.ok(/\.primary\s*\{[^}]*background-color:/.test(css), "Missing compiled primary button styles")
  console.log("CareerOS home page and compiled Tailwind styles verified")
}

async function request(path) {
  const response = await fetch(base + path, { signal: AbortSignal.timeout(60000) })
  assert.equal(response.status, 200, path + " returned HTTP " + response.status)
  return response.text()
}

async function checkRunning(dev) {
  for (let i = 0; i < 60; i++) {
    if (dev && (dev.exitCode !== null || dev.signalCode)) throw Error("Next dev exited during startup")
    try {
      await checkPage(request)
      return
    } catch (error) {
      if (error.cause?.code !== "ECONNREFUSED") throw error
      await sleep(500)
    }
  }
  throw Error("Timed out waiting for Next.js")
}

async function checkDev() {
  // The disposable test container is Linux. Stop only the group this test owns.
  const dev = spawn("npm", ["run", "dev"], { stdio: "inherit", detached: true })
  const exited = once(dev, "exit")
  try {
    await checkRunning(dev)
  } finally {
    if (dev.exitCode === null && !dev.signalCode) {
      process.kill(-dev.pid, "SIGTERM")
      await exited
    }
  }
}

if (process.argv.includes("--start-dev")) {
  await checkDev()
} else if (process.argv.includes("--built")) {
  await checkPage((path) => {
    if (path === "/") return readFile(".next/server/app/index.html", "utf8")
    const asset = new URL(path, base).pathname.slice("/_next/".length)
    return readFile(".next/" + asset, "utf8")
  })
} else {
  await checkRunning()
}
