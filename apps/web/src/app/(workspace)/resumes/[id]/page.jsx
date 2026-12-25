import { DocumentEditor } from "@/features/documents/document-editor"

export const metadata = { title: "Edit resume or CV" }

export default async function EditDocumentPage({ params }) {
  const { id } = await params
  return <DocumentEditor id={id} />
}
