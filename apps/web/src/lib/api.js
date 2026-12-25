export const origin = process.env.NEXT_PUBLIC_API_ORIGIN || "http://localhost:8080"

// The secret is an HttpOnly cookie. This public identifier only pins requests
// to the login that opened the tab, even if a different tab replaces the cookie.
let session = null
export function bindSession(id) {
  session = id
}

export async function api(path, options = {}) {
  const isPublic = ["auth/session", "auth/request", "auth/preview", "auth/verify"].includes(path)
  const expected = session
  if (!isPublic && !expected) throw new Error("Sign in to continue.")
  const response = await fetch(origin + "/api/" + path, {
    ...options,
    cache: "no-store",
    credentials: "include",
    redirect: "error",
    signal: AbortSignal.timeout(30000),
    headers: { ...options.headers, ...(!isPublic && { "X-CareerOS-Session": expected }) },
  })
  if (!isPublic && expected !== session) throw new Error("Session changed.")
  if (!response.ok) {
    if (!isPublic && response.status === 401 && typeof window !== "undefined") {
      window.dispatchEvent(new Event("careeros-expired"))
    }
    const body = await response.json().catch(() => null)
    const message =
      response.status === 413
        ? "Request exceeds the size limit."
        : "API request failed (" + response.status + ")."
    throw Object.assign(new Error(body?.error || message), { status: response.status })
  }
  return response
}

export const json = (method, data) => ({
  method,
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(data),
})

export async function digest(bytes) {
  const hash = await crypto.subtle.digest("SHA-256", bytes)
  return Array.from(new Uint8Array(hash), (x) => x.toString(16).padStart(2, "0")).join("")
}

export function notifyTabs() {
  if (typeof BroadcastChannel === "undefined") return
  const channel = new BroadcastChannel("careeros-auth")
  channel.postMessage("changed")
  channel.close()
}
