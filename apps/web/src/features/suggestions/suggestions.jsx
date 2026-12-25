"use client"

import { PageHeading } from "../../components/page-heading.jsx"
import { useWorkspace } from "../workspace/workspace-provider.jsx"
import React, { useEffect, useRef, useState } from "react"
import { ArrowUpRight, Bookmark, Check, Globe, RefreshCw, Settings2 } from "lucide-react"
import { Modal, Field, Actions, Icon, Logo, useRecordForm } from "../../components/ui.jsx"
import { companySite, matchOpenings } from "./match.js"
import { api, json } from "../../lib/api.js"

export function Company({ item, app }) {
  const [v, field] = useRecordForm(item),
    [error, fail] = useState("")
  return (
    <Modal title={v.id ? "Edit company" : "Add company"} close={app.close}>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          try {
            const url = companySite(v.url)
            if (app.companies.some((c) => c.url === url && c.id !== v.id))
              return fail("You already follow this website.")
            app.save("companies", { ...v, name: v.name.trim(), url })
          } catch {
            fail("Enter a public company website or careers URL.")
          }
        }}
      >
        {field("name", "Company", { required: true, pattern: ".*\\S.*", maxLength: 120 })}
        {field("url", "Company website or careers page", {
          required: true,
          maxLength: 1500,
          placeholder: "company.com/careers",
        })}
        <small>
          Use a public link without personal tokens. A direct Greenhouse, Lever or Ashby board usually
          gives the most complete results. CareerOS checks the link from your server.
        </small>
        {error && <p role="alert">{error}</p>}
        <Actions
          save={v.id ? "Save changes" : "Follow company"}
          remove={v.id ? () => app.remove("companies", v) : undefined}
        />
      </form>
    </Modal>
  )
}

export function Suggestions({ app }) {
  const { companies } = app
  const [results, setResults] = useState({})
  const [filters, setFilters] = useState(
    app.preferences || {
      keywords: "engineer, developer, security, network, systems, devops, software, cyber, analyst",
      location: "",
      remote: false,
    },
  )
  const [company, select] = useState("")
  const [revision, refresh] = useState(0),
    [limit, more] = useState(25)
  const sites = JSON.stringify(companies.map((c) => c.url))
  const sequence = useRef(0)
  useEffect(() => {
    const generation = ++sequence.current
    const queue = JSON.parse(sites)
    async function run() {
      while (queue.length && generation === sequence.current) {
        const url = queue.shift()
        setResults((old) => ({ ...old, [url]: { ...old[url], loading: true, error: "" } }))
        let result
        try {
          const response = await api("openings", json("POST", { url }))
          result = await response.json()
        } catch (err) {
          result = { error: err.message }
        }
        if (generation === sequence.current) setResults((old) => ({ ...old, [url]: result }))
      }
    }
    run()
    run()
    return () => {
      sequence.current++
    }
  }, [sites, revision])
  const pending = companies.some((c) => !results[c.url] || results[c.url].loading)
  const current = companies.some((c) => c.id === company) ? company : ""
  const items = companies.flatMap((c) =>
    (results[c.url]?.jobs || []).map((j) => ({ ...j, company: c.name, companyId: c.id })),
  )
  const matches = matchOpenings(items, app.jobs, { ...filters, company: current })
  function patch(next) {
    setFilters({ ...filters, ...next })
    more(25)
  }
  const dirty = JSON.stringify(filters) !== JSON.stringify(app.preferences)
  return (
    <div className="suggestions grid grid-cols-1 gap-3.5">
      <div className="row flex-wrap">
        <h2>Companies</h2>
        <span className="flex-1" />
        {companies.length > 0 && (
          <button className="secondary-button" onClick={() => refresh(revision + 1)} disabled={pending}>
            <RefreshCw />
            {pending ? "Checking…" : "Check openings"}
          </button>
        )}
      </div>
      {!companies.length ? (
        <div className="empty">
          <Globe />
          <strong>Follow a company to see its openings</strong>
          <p>
            Start with a website, careers page, or public job board. Matching roles will appear here.
          </p>
          <button className="secondary-button" onClick={() => app.open("company")}>
            Add a website
          </button>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(min(245px,100%),1fr))] gap-3">
            {companies.map((c) => {
              const result = results[c.url],
                status =
                  result?.loading || !result
                    ? "Checking…"
                    : result.error
                      ? "Check failed"
                      : result.jobs.length
                        ? result.jobs.length + (result.truncated ? "+" : "") + " openings"
                        : "No listings detected"
              return (
                <article
                  className="source grid grid-cols-1 content-start gap-1.5 rounded-xl border px-4 py-3"
                  key={c.id}
                >
                  <div className="row">
                    <Logo name={c.name} />
                    <a href={result?.pageURL || c.url} target="_blank" rel="noopener noreferrer">
                      {c.name} <ArrowUpRight />
                    </a>
                    <span className="flex-1" />
                    <Icon
                      label={"Manage " + c.name}
                      icon={Settings2}
                      onClick={() => app.open("company", c)}
                    />
                  </div>
                  <strong>{status}</strong>
                  <small>
                    {result?.error ||
                      (!result?.loading &&
                        result?.checked &&
                        (!result.jobs.length
                          ? "Try the direct jobs board. Some sites load openings with JavaScript."
                          : result.source +
                            " · " +
                            new Date(result.checked).toLocaleTimeString([], {
                              hour: "2-digit",
                              minute: "2-digit",
                            })))}
                  </small>
                </article>
              )
            })}
          </div>
          <small>
            Public results are cached for ten minutes. Check the original posting before you apply.
          </small>
        </>
      )}
      <div className="row flex-wrap">
        <h2>Suggested openings</h2>
        <span className="min-w-7 rounded-lg border bg-rail text-center text-sm leading-6 font-medium text-muted max-[401px]:hidden">
          {matches.length}
        </span>
        <span className="flex-1" />
        <button
          disabled={!dirty}
          onClick={() => {
            app.change({ ...app.data, preferences: filters })
            app.notify("Preferences saved")
          }}
        >
          {dirty ? "Save preferences" : "Preferences saved"}
        </button>
      </div>
      <div className="match-fields">
        <Field
          label="Role keywords (any, comma-separated)"
          value={filters.keywords}
          onChange={(e) => patch({ keywords: e.target.value })}
          placeholder="All roles"
        />
        <Field
          label="Location"
          value={filters.location}
          onChange={(e) => patch({ location: e.target.value })}
          placeholder="Anywhere"
        />
        <Field
          label="Company"
          options={[
            { value: "", label: "All companies" },
            ...companies.map((c) => ({ label: c.name, value: c.id })),
          ]}
          value={current}
          onChange={(e) => {
            select(e.target.value)
            more(25)
          }}
        />
      </div>
      <div className="row flex-wrap">
        <label className="task flex items-center">
          <input
            type="checkbox"
            checked={filters.remote}
            onChange={(e) => patch({ remote: e.target.checked })}
          />
          Remote only
        </label>
        <span className="flex-1" />
        <button
          onClick={() => {
            patch({ keywords: "", location: "", remote: false })
            select("")
          }}
        >
          Clear filters
        </button>
      </div>
      {!!companies.length && !matches.length && !pending && (
        <p>
          {items.length
            ? "No matching roles. Clear filters to see every listing."
            : "No openings could be confirmed from these links."}
        </p>
      )}
      {matches.slice(0, limit).map((item) => (
        <div className="opening" key={item.url + "|" + item.role}>
          <Logo name={item.company} />
          <div>
            <a href={item.url} target="_blank" rel="noopener noreferrer">
              {item.role} <ArrowUpRight />
            </a>
            <small>
              {[
                item.company,
                item.location,
                item.remote && !/remote/i.test(item.location) && "Remote",
                item.posted,
              ]
                .filter(Boolean)
                .join(" · ")}
            </small>
          </div>
          <button
            className="secondary-button"
            onClick={() => {
              const found = app.jobs.find((j) => j.url === item.url)
              if (found) return app.edit(found)
              app.save("jobs", {
                company: item.company,
                role: item.role,
                status: "Saved",
                mail: "",
                date: "",
                url: item.url,
                notes: [item.location, item.remote && "Remote"].filter(Boolean).join(" · "),
              })
              app.notify("Saved to Applications")
            }}
          >
            {item.saved ? (
              <>
                <Check />
                Tracked
              </>
            ) : (
              <>
                <Bookmark />
                Save job
              </>
            )}
          </button>
        </div>
      ))}
      {matches.length > limit && (
        <button className="secondary-button" onClick={() => more(limit + 25)}>
          Show more
        </button>
      )}
    </div>
  )
}

export function SuggestionsPage() {
  const app = useWorkspace()
  return (
    <>
      <PageHeading title="Suggestions" action="Add company" onCreate={() => app.open("company")} />
      <Suggestions app={app} />
    </>
  )
}
