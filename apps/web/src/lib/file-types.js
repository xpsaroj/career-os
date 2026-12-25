export const fileLimit = 5 * 1024 * 1024
export const formats = {
  PDF: "application/pdf",
  DOCX: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  DOC: "application/msword",
  PNG: "image/png",
  JPG: "image/jpeg",
}
export function checkFile(bytes, format) {
  if (!bytes.length || bytes.length > fileLimit) throw Error("Choose a non-empty file up to 5 MB.")
  const header = {
    PDF: [37, 80, 68, 70, 45],
    DOCX: [80, 75, 3, 4],
    DOC: [208, 207, 17, 224, 161, 177, 26, 225],
    PNG: [137, 80, 78, 71, 13, 10, 26, 10],
    JPG: [255, 216, 255],
  }[format]
  if (!Array.isArray(header) || !header.every((v, i) => bytes[i] === v))
    throw Error("The file header does not match a supported document or image format.")
}

export const encode = (bytes) => {
  let s = ""
  for (let i = 0; i < bytes.length; i += 8192) s += String.fromCharCode(...bytes.subarray(i, i + 8192))
  return btoa(s)
}
