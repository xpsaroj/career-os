"use client"

import { redirect } from "next/navigation"

// The shared gate consumes the email link before authenticated visitors enter.
export default function Home() {
  redirect("/applications")
}
