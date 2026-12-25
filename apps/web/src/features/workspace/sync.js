import { api, json } from "../../lib/api.js"

// Pending edits live in memory. Only advance their base revision when
// the server confirms our own change, including after a lost response.
export function reconcile(local, remote) {
  if (!local?.pending) return remote
  if (local.pending === remote.changeId) return remote
  if (local.inFlight && local.inFlight === remote.changeId) {
    return { ...local, revision: remote.revision, inFlight: null }
  }
  return local
}

export async function connect(user) {
  const snapshot = await (await api("workspace")).json()
  return { user, snapshot }
}

export function createSync(
  connection,
  report,
  send = (change) => api("workspace", json("PUT", change)).then((r) => r.json()),
) {
  let state = connection.snapshot
  let running = false
  let conflict = false
  let stopped = false
  async function flush() {
    if (running || stopped || conflict) return
    if (!state.pending) {
      return
    }
    running = true
    try {
      while (state.pending && !stopped) {
        const changeId = state.pending
        report("Saving…")
        // After a timeout with more edits, check whether the earlier PUT landed.
        if (state.inFlight && state.inFlight !== changeId) {
          const latest = await (await api("workspace")).json()
          state = reconcile(state, latest)
          if (!state.pending) break
          if (state.pending !== changeId) continue
        }
        state = { ...state, inFlight: changeId }
        const { revision } = await send({ revision: state.revision, data: state.data, changeId })
        state = {
          ...state,
          revision,
          inFlight: null,
          pending: state.pending === changeId ? null : state.pending,
        }
      }
      report("Saved")
    } catch (error) {
      conflict = error.status === 409
      report(conflict ? "Conflict" : error.status ? error.message : "Offline · pending")
    } finally {
      running = false
    }
  }
  return {
    start() {
      stopped = false
      if (conflict) report("Conflict")
      else if (state.pending) void flush()
      else report("Saved")
    },
    stop() {
      stopped = true
    },
    change(data) {
      state = { ...state, data, pending: crypto.randomUUID() }
      void flush()
    },
    discard() {
      state = { ...state, pending: null }
      window.location.reload()
    },
    pending: () => Boolean(state.pending),
    flush,
  }
}
