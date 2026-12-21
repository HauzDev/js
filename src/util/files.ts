import { readFile } from "node:fs/promises"
import { HauzValidationError } from "../errors"

/**
 * Arquivo aceito nos uploads: `Blob`/`File`, `ArrayBuffer`, `Uint8Array`/`Buffer`
 * ou um **caminho** de arquivo no disco.
 */
export type FileResolvable = Blob | ArrayBuffer | ArrayBufferView | string

/** Arquivo pronto para envio. */
export interface ResolvedFile {
  data: Blob
  contentType: string
}

const MIME: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  gif: "image/gif",
  webp: "image/webp",
  mp4: "video/mp4",
  webm: "video/webm",
}

/** Converte qualquer {@link FileResolvable} em `Blob` + tipo de conteúdo. */
export async function resolveFile(file: FileResolvable, contentType?: string): Promise<ResolvedFile> {
  if (typeof file === "string") {
    const buf = await readFile(file)
    const ext = file.split(".").pop()?.toLowerCase() ?? ""
    const type = contentType ?? MIME[ext] ?? "application/octet-stream"
    return { data: new Blob([new Uint8Array(buf)], { type }), contentType: type }
  }
  if (file instanceof Blob) {
    return { data: file, contentType: contentType ?? (file.type || "application/octet-stream") }
  }
  if (file instanceof ArrayBuffer) {
    const type = contentType ?? "application/octet-stream"
    return { data: new Blob([file], { type }), contentType: type }
  }
  if (ArrayBuffer.isView(file)) {
    const type = contentType ?? "application/octet-stream"
    const copy = new Uint8Array(file.byteLength)
    copy.set(new Uint8Array(file.buffer, file.byteOffset, file.byteLength))
    return { data: new Blob([copy], { type }), contentType: type }
  }
  throw new HauzValidationError("Arquivo inválido: use Blob, ArrayBuffer, Uint8Array/Buffer ou um caminho.")
}
