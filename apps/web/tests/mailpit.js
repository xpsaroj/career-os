import assert from "node:assert/strict"
import { setTimeout as sleep } from "node:timers/promises"

export function inbox(base) {
  const get = async (path) => {
    const response = await fetch(base + "/api/v1/" + path, { signal: AbortSignal.timeout(3000) })
    assert.ok(response.ok)
    return response.json()
  }
  async function messages(email, subject) {
    const { messages } = await get("messages")
    return messages.filter((m) => m.Subject === subject && m.To.some((to) => to.Address === email))
  }
  async function waitFor(email, subject, skip = []) {
    for (let i = 0; i < 50; i++) {
      const message = (await messages(email, subject)).find((m) => !skip.includes(m.ID))
      if (message) return (await get("message/" + message.ID)).Text
      await sleep(500)
    }
    assert.fail("Timed out waiting for " + subject)
  }
  return { messages, waitFor }
}
