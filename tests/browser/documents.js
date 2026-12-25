import assert from "node:assert/strict"

export async function checkDocumentEditors(page) {
  const link = (name) => page.getByRole("link", { name, exact: true })
  const button = (name) => page.getByRole("button", { name, exact: true })
  const field = (name) => page.getByLabel(name, { exact: true })
  const inLibrary = () => page.getByRole("heading", { name: "Resumes & CVs", level: 1 }).waitFor()
  const save = async (action) => {
    const written = page.waitForResponse(
      (r) => r.url().endsWith("/api/workspace") && r.request().method() === "PUT",
    )
    await action()
    assert.ok((await written).ok())
    await inLibrary()
  }

  for (const template of ["Campus", "Backend", "Systems"]) {
    await link("Preview " + template).click()
    await page.getByRole("img", { name: template + " preview, page 1" }).waitFor()
    assert.equal(await field("Resume name").inputValue(), template + " example")
    assert.equal(await page.locator("dialog").count(), 0)
    await button("Back to Resumes & CVs").click()
    await inLibrary()
  }
  await link("New resume").click()
  await field("Resume name").fill("Engineering resume")
  await field("Full name").fill("Alex Example")
  await page.getByRole("img", { name: "Campus preview, page 1" }).waitFor()
  assert.equal(await page.locator("aside, dialog").count(), 0)
  await button("Zoom in").click()
  assert.equal(await button("Reset zoom").innerText(), "110%")
  await button("JSON").click()
  assert.equal(JSON.parse(await page.getByRole("textbox", { name: "Resume JSON" }).inputValue()).name, "Alex Example")
  await save(() => button("Save resume").click())
  await link("Engineering resume").click()
  await field("Full name").waitFor()
  assert.match(new URL(page.url()).pathname, /^\/resumes\/[a-f0-9-]+$/)
  await page.reload()
  assert.equal(await field("Full name").inputValue(), "Alex Example")
  await field("Resume name").fill("Edited resume")
  await save(() => field("Resume name").press("Enter"))
  assert.equal(await page.locator("dialog").count(), 0)
  await link("Edited resume").waitFor()
  await link("Duplicate").click()
  assert.equal(await field("Resume name").inputValue(), "Edited resume copy")
  await button("Back to Resumes & CVs").click()

  const viewport = page.viewportSize()
  await page.setViewportSize({ width: 375, height: 812 })
  await link("New CV").click()
  await field("CV name").fill("Research CV")
  await field("Full name").fill("Alex Example")
  await button("Preview").click()
  await page.getByRole("img", { name: "Campus preview, page 1" }).waitFor()
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  await button("Edit").click()
  assert.equal(await field("Full name").inputValue(), "Alex Example")
  await page.setViewportSize(viewport)
  await save(() => button("Save CV").click())
  await link("Research CV").waitFor()

  await button("Upload").click()
  const source = {
    name: "Imported Person",
    contact: "Example City",
    sections: [{ title: "Skills", lines: ["Testing"] }],
  }
  await page.locator('dialog input[type="file"]').setInputFiles({
    name: "Imported.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(source)),
  })
  await button("Open editor").click()
  assert.equal(await field("Full name").inputValue(), source.name)
  assert.match(new URL(page.url()).search, /^\?upload=[a-f0-9-]+$/)
  await save(() => button("Save & write mail").click())
  const mail = page.getByRole("dialog", { name: "Write mail" })
  await mail.waitFor()
  assert.equal(await mail.locator("select[name=doc] option:checked").innerText(), "Resume · Imported")
  await mail.getByRole("button", { name: "Close" }).click()
  await link("Imported").click()
  page.once("dialog", (dialog) => dialog.accept())
  await save(() => button("Delete document").click())
  assert.equal(await link("Imported").count(), 0)
  console.log("Passed template, resume, CV, preview, reload, duplicate, JSON import, mail and deletion checks.")
}
