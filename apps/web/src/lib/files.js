import { api, digest } from "./api.js"
import { checkFile } from "./file-types.js"
export async function storeFile(bytes, format) {
  checkFile(bytes, format)
  const key = await digest(bytes)
  await api("files/" + key, {
    method: "PUT",
    body: bytes,
    headers: { "Content-Type": "application/octet-stream" },
  })
  return key
}
export async function readFile(doc) {
  if (!/^[a-f0-9]{64}$/.test(doc.file)) throw Error("Invalid document ID.")
  const response = await api("files/" + doc.file)
  const bytes = new Uint8Array(await response.arrayBuffer())
  if ((await digest(bytes)) !== doc.file) throw Error("Document checksum mismatch.")
  checkFile(bytes, doc.format)
  return bytes
}
export async function storeAttachments(files) {
  const saved = []
  for (const file of files) {
    if (file.file) {
      saved.push(file)
      continue
    }
    const format = file.name
      .split(".")
      .pop()
      .toUpperCase()
      .replace(/^JPEG$/, "JPG")
    const key = await storeFile(new Uint8Array(await file.arrayBuffer()), format)
    saved.push({ file: key, name: file.name, format, size: file.size })
  }
  return saved
}
