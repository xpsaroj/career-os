import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"
import { chromium } from "playwright"
import { inbox } from "./mailpit.js"
import { checkDocumentEditors } from "./documents.js"

const browser = await chromium.launch()
try {
  const context = await browser.newContext({ reducedMotion: "reduce" })
  const page = await context.newPage()
  const errors = []
  page.on("pageerror", (error) => errors.push(error.message))
  const button = (name) => page.getByRole("button", { name, exact: true })
  const email = "ui-" + randomUUID() + "@example.org"
  await page.goto("http://localhost:3000")
  await page.getByLabel("Email address").fill(email)
  await button("Email me a link").click()
  await page.getByText("Check your inbox").waitFor()
  const text = await inbox("http://mailpit:8025").waitFor(email, "Your CareerOS sign-in link")
  const link = text.match(/http:\/\/localhost:3000\/#sign-in=[a-f0-9]{64}/)[0]
  // Open the link in a new tab, the way an email client would.
  const workspace = await context.newPage()
  workspace.on("pageerror", (error) => errors.push(error.message))
  await workspace.goto(link)
  await workspace.getByText(email, { exact: true }).waitFor()
  assert.equal(workspace.url(), "http://localhost:3000/")
  await workspace.getByRole("button", { name: "Continue to CareerOS" }).click()
  await workspace.waitForURL("http://localhost:3000/applications")
  await workspace.getByRole("button", { name: "New application" }).first().click()
  await workspace.getByLabel("Company", { exact: true }).fill("Example Company")
  await workspace.getByLabel("Position", { exact: true }).fill("Engineer")
  const saved = workspace.waitForResponse(
    (r) => r.url().endsWith("/api/workspace") && r.request().method() === "PUT",
  )
  await workspace.getByRole("button", { name: "Add application", exact: true }).click()
  assert.ok((await saved).ok())
  await workspace.reload()
  await workspace.getByRole("button", { name: "Example Company", exact: true }).waitFor()
  const route = async (title, slug) => {
    const link = workspace.getByRole("link", { name: title, exact: true })
    await link.click()
    await workspace.waitForURL("http://localhost:3000/" + slug)
    await workspace.getByRole("heading", { level: 1, name: title, exact: true }).waitFor()
    // On mobile the sidebar closes as soon as the route changes.
    const destination = workspace.locator(`aside a[href="/${slug}"]`)
    assert.equal(await destination.getAttribute("aria-current"), "page")
    assert.equal(await workspace.title(), title + " · CareerOS")
  }
  const palette = () =>
    workspace.evaluate(() => {
      const background = (selector) => getComputedStyle(document.querySelector(selector)).backgroundColor
      return {
        canvas: background("body"),
        sidebar: background("aside"),
        primary: background(".title .primary"),
        selected: background('aside a[aria-current="page"]'),
        accent: getComputedStyle(document.querySelector('aside a[aria-current="page"]')).color,
      }
    })
  const blue = await workspace.evaluate(() => {
    const swatch = document.createElement("span")
    swatch.style.color = "var(--color-blue-600)"
    document.body.append(swatch)
    const color = getComputedStyle(swatch).color
    swatch.remove()
    return color
  })
  const darkPalette = {
    canvas: "rgb(25, 27, 32)",
    sidebar: "rgb(20, 22, 26)",
    primary: blue,
    selected: "rgb(36, 52, 83)",
    accent: "rgb(131, 170, 255)",
  }
  assert.deepEqual(await palette(), {
    canvas: "rgb(255, 255, 255)",
    sidebar: "rgb(248, 249, 251)",
    primary: blue,
    selected: "rgb(233, 240, 255)",
    accent: "rgb(36, 93, 229)",
  })
  const themed = workspace.waitForResponse(
    (r) => r.url().endsWith("/api/workspace") && r.request().method() === "PUT",
  )
  await workspace.getByRole("button", { name: "Toggle dark mode" }).click()
  await workspace.locator("html[data-theme=dark]").waitFor()
  assert.ok((await themed).ok())
  assert.deepEqual(await palette(), darkPalette)
  await route("Suggestions", "suggestions")
  await route("Calendar", "calendar")
  await workspace.reload()
  await workspace.locator("html[data-theme=dark]").waitFor()
  await workspace.getByRole("heading", { level: 1, name: "Calendar" }).waitFor()
  assert.deepEqual(await palette(), darkPalette)
  await route("Mail", "mail")
  await route("Resumes & CVs", "resumes")
  await workspace.goBack()
  await workspace.getByRole("heading", { level: 1, name: "Mail" }).waitFor()
  await route("Resumes & CVs", "resumes")
  await checkDocumentEditors(workspace)
  await route("Applications", "applications")
  await workspace.getByRole("button", { name: "Example Company", exact: true }).waitFor()
  await workspace.setViewportSize({ width: 375, height: 812 })
  assert.ok(await workspace.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  await workspace.getByRole("button", { name: "Toggle sidebar" }).click()
  await route("Settings", "settings")
  assert.ok(await workspace.locator("aside").isHidden())
  assert.equal(await workspace.getByText(/backup/i).count(), 0)
  assert.ok(await workspace.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  await workspace.getByRole("button", { name: "Sign out" }).click()
  await workspace.getByLabel("Email address").waitFor()
  await page.setViewportSize({ width: 375, height: 812 })
  await page.goto("about:blank")
  await page.goto(link)
  await page.getByRole("alert").filter({ hasText: "already been used" }).waitFor()
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  assert.deepEqual(errors, [])
  console.log("Passed browser sign-in, save, all routes, theme persistence, mobile layout, logout and replay.")
} finally {
  await browser.close()
}
