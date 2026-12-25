"use client"

import { useEffect, useRef, useState } from "react"
import { useRouter } from "next/navigation"
import { ArrowRight, MailCheck } from "lucide-react"
import { useForm } from "react-hook-form"
import { api, bindSession, json, notifyTabs } from "../../lib/api.js"
import { connect } from "../workspace/sync.js"
import { WorkspaceProvider } from "../workspace/workspace-provider.jsx"
import { Brand } from "../../components/brand.jsx"
import "../settings/install.jsx"

export default function WorkspaceGate({ children }) {
  const router = useRouter()
  const [connection, setConnection] = useState(null)
  const [step, show] = useState("loading")
  const [address, setAddress] = useState("")
  const [error, setError] = useState("")
  const token = useRef(null)
  const generation = useRef(0)
  const {
    register,
    handleSubmit,
    formState: { isSubmitting },
  } = useForm()

  function reset(message = "") {
    token.current = null
    bindSession(null)
    setConnection(null)
    setError(message)
    show("request")
  }

  async function authenticate(action, email) {
    const attempt = ++generation.current
    setError("")
    try {
      const options =
        action === "session" ? {} : json("POST", email ? { email } : { token: token.current })
      const response = await api("auth/" + action, options)
      if (attempt !== generation.current) return
      if (action === "request") {
        setAddress(email)
        show("sent")
        return
      }
      const user = await response.json()
      if (attempt !== generation.current) return
      if (action === "preview") {
        setAddress(user.email)
        show("confirm")
        return
      }
      token.current = null
      bindSession(user.session)
      if (action === "verify") notifyTabs()
      const workspace = await connect(user)
      if (attempt === generation.current) setConnection(workspace)
    } catch (e) {
      if (attempt !== generation.current) return
      if (action === "session" && e.status === 401) return reset()
      reset(e.status ? e.message : "Could not reach CareerOS. Check your connection and try again.")
    }
  }

  useEffect(() => {
    const params = new URLSearchParams(location.hash.slice(1))
    if (params.has("sign-in")) {
      token.current = params.get("sign-in")
      history.replaceState(history.state, "", location.pathname + location.search)
    }
    // Opening a link in this same tab may trigger only a fragment navigation.
    // Reload so the browser's pending-edits warning still runs before switching.
    const onHashChange = () => {
      if (new URLSearchParams(location.hash.slice(1)).has("sign-in")) location.reload()
    }
    window.addEventListener("hashchange", onHashChange)
    void authenticate(token.current !== null ? "preview" : "session")
    return () => {
      window.removeEventListener("hashchange", onHashChange)
      generation.current++
    }
  }, [])

  useEffect(() => {
    if (step !== "sent" || connection || typeof BroadcastChannel === "undefined") return
    const channel = new BroadcastChannel("careeros-auth")
    channel.onmessage = () => void authenticate("session")
    return () => channel.close()
  }, [step, connection])

  useEffect(() => {
    if (!connection) return
    let active = true
    const expire = () => {
      if (!active) return
      generation.current++
      reset("Your session ended. Please sign in again.")
    }
    const channel =
      typeof BroadcastChannel !== "undefined" ? new BroadcastChannel("careeros-auth") : null
    if (channel) channel.onmessage = expire
    const check = async () => {
      if (document.hidden) return
      try {
        const user = await (await api("auth/session")).json()
        if (user.session !== connection.user.session) expire()
      } catch (e) {
        if (e.status === 401) expire()
      }
    }
    document.addEventListener("visibilitychange", check)
    window.addEventListener("careeros-expired", expire)
    window.addEventListener("pageshow", check)
    const timer = setInterval(check, 60000)
    return () => {
      active = false
      clearInterval(timer)
      channel?.close()
      document.removeEventListener("visibilitychange", check)
      window.removeEventListener("pageshow", check)
      window.removeEventListener("careeros-expired", expire)
    }
  }, [connection])

  if (connection)
    return (
      <WorkspaceProvider key={connection.user.session} connection={connection} router={router}>
        {children}
      </WorkspaceProvider>
    )
  return (
    <div className="grid min-h-dvh place-items-center bg-rail p-5 text-ink">
      <section className="w-full max-w-sm rounded-3xl border bg-canvas p-7 shadow-xl shadow-black/5 sm:p-9">
        <div className="mb-8">
          <Brand />
        </div>
        {step === "loading" && <p role="status">Checking your session…</p>}
        {step === "request" && (
          <>
            <h1 className="text-2xl font-semibold tracking-tight">Sign in or sign up</h1>
            <p className="my-4 text-sm leading-relaxed text-muted">
              Get a one-time link to your workspace. New here? Confirm your email to create an account.
            </p>
            <form
              method="post"
              onSubmit={handleSubmit(({ email }) => authenticate("request", email.trim()))}
            >
              <label>
                Email address
                <input
                  {...register("email", { required: true })}
                  type="email"
                  placeholder="you@example.com"
                  autoComplete="email"
                  required
                  maxLength={254}
                />
              </label>
              {error && (
                <p role="alert" className="text-sm text-red-700">
                  {error}
                </p>
              )}
              <button className="primary min-h-11" disabled={isSubmitting}>
                {isSubmitting ? "Sending…" : "Email me a link"}
                <ArrowRight />
              </button>
            </form>
          </>
        )}
        {step === "sent" && (
          <div role="status" className="grid gap-3">
            <MailCheck className="size-7 text-accent" />
            <h1>Check your inbox</h1>
            <p className="leading-relaxed">
              We sent a link to <strong className="break-all">{address}</strong>. It expires in 15
              minutes.
            </p>
          </div>
        )}
        {step === "confirm" && (
          <form method="post" onSubmit={handleSubmit(() => authenticate("verify"))}>
            <h1>Confirm sign-in</h1>
            <p>Only continue if this is your email address.</p>
            <strong className="break-all">{address}</strong>
            <button className="primary min-h-11" disabled={isSubmitting}>
              {isSubmitting ? "Signing in…" : "Continue to CareerOS"}
              <ArrowRight />
            </button>
          </form>
        )}
        {["sent", "confirm"].includes(step) && (
          <button
            className="mt-4 w-full whitespace-normal text-accent"
            disabled={isSubmitting}
            onClick={() => reset()}
          >
            Use another email or request a new link
          </button>
        )}
      </section>
    </div>
  )
}
