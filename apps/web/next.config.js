const api = process.env.NEXT_PUBLIC_API_ORIGIN
if (process.env.NODE_ENV === "production" && !api) {
  throw new Error("Set NEXT_PUBLIC_API_ORIGIN to the public CareerOS API origin before building.")
}
if (
  api &&
  (new URL(api).origin !== api ||
    !(api.startsWith("https://") || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(api)))
) {
  throw new Error("Use HTTPS or localhost with no path or trailing slash for NEXT_PUBLIC_API_ORIGIN.")
}

export default {
  poweredByHeader: false,
  devIndicators: false,
  ...(process.env.CONTAINER_BUILD === "1" ? { output: "standalone" } : {}),
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "no-referrer" },
          {
            key: "Content-Security-Policy",
            value: "base-uri 'self'; frame-ancestors 'none'; form-action 'self'; object-src 'none'",
          },
        ],
      },
      { source: "/sw.js", headers: [{ key: "Cache-Control", value: "no-cache" }] },
    ]
  },
}
