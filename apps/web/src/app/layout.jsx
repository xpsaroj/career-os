import localFont from "next/font/local"
import "./globals.css"

const inter = localFont({
  src: "./fonts/inter.woff2",
  weight: "100 900",
  display: "swap",
  variable: "--font-inter",
})

export const metadata = {
  title: { default: "CareerOS · Job search workspace", template: "%s · CareerOS" },
  description: "Track applications, prepare your resume and plan interviews.",
  manifest: "/manifest.webmanifest",
  icons: { icon: "/icon.svg", apple: "/icon-180.png" },
  appleWebApp: { capable: true, title: "CareerOS" },
}
export const viewport = { themeColor: "#ffffff", viewportFit: "cover" }

export default function Layout({ children }) {
  return (
    <html lang="en" className={inter.variable}>
      <body>{children}</body>
    </html>
  )
}
