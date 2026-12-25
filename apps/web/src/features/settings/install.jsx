import React, { useState, useEffect } from "react"
import { Download } from "lucide-react"
import { Modal } from "../../components/ui.jsx"
let request
if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault()
    request = e
    window.dispatchEvent(new Event("installready"))
  })
  if (
    process.env.NODE_ENV === "production" &&
    "serviceWorker" in navigator &&
    window.isSecureContext &&
    location.protocol !== "file:"
  ) {
    navigator.serviceWorker
      .register("/sw.js")
      .then(() => navigator.serviceWorker.ready)
      .then((registration) => {
        const warm = () =>
          registration.active?.postMessage({
            type: "warm",
            resources: performance
              .getEntriesByType("resource")
              .map((r) => r.name)
              .filter((name) => name.startsWith(location.origin + "/")),
          })
        if (document.readyState === "complete") warm()
        else window.addEventListener("load", warm, { once: true })
      })
      .catch((err) => console.warn("Offline setup failed", err))
  }
}
export function Install() {
  const [open, show] = useState(false),
    [available, enable] = useState(!!request)
  const [installed, done] = useState(false)
  useEffect(() => {
    const installed = () => done(true),
      ready = () => enable(true)
    if (window.matchMedia("(display-mode: standalone)").matches || navigator.standalone) installed()
    window.addEventListener("appinstalled", installed)
    window.addEventListener("installready", ready)
    return () => {
      window.removeEventListener("appinstalled", installed)
      window.removeEventListener("installready", ready)
    }
  }, [])
  if (installed) return null
  async function install() {
    if (!request) {
      show(true)
      return
    }
    try {
      await request.prompt()
      if ((await request.userChoice).outcome === "accepted") done(true)
    } catch {
      show(true)
    } finally {
      request = null
      enable(false)
    }
  }
  return (
    <>
      <button type="button" className="secondary-button" onClick={install}>
        <Download />
        Install CareerOS
      </button>
      {open && (
        <Modal title="Install CareerOS" close={() => show(false)}>
          <div className="stack">
            {(!window.isSecureContext || location.protocol === "file:") && (
              <p role="alert">
                Open the hosted HTTPS website or localhost first. A downloaded HTML file cannot be
                installed.
              </p>
            )}
            <p>
              <b>Android</b> · Open the site in Chrome. Choose Install app or Add to Home screen from the
              browser menu.
            </p>
            <p>
              <b>iPhone and iPad</b> · In Safari, tap Share, then Add to Home Screen. Enable Open as Web
              App if shown.
            </p>
            <p>
              <b>Desktop</b> · Use the install icon in Chrome or Edge, or File → Add to Dock in supported
              versions of Safari.
            </p>
            <p>
              Sign in online to open your workspace. Uploads, job lookup, Gmail, remote models and server
              saves need a connection.
            </p>
            {available && (
              <button type="button" className="primary" onClick={install}>
                Install
              </button>
            )}
          </div>
        </Modal>
      )}
    </>
  )
}
