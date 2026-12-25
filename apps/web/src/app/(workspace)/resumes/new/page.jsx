import { DocumentEditor } from "@/features/documents/document-editor"

export const metadata = { title: "New resume or CV" }

export default async function NewDocumentPage({ searchParams }) {
  return <DocumentEditor options={await searchParams} />
}
