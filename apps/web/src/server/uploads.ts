import "server-only";
import { randomUUID } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { DATA_DIR } from "./db";
import { UserError } from "./tasks";

const UPLOAD_DIR = path.join(DATA_DIR, "uploads");
const MAX_BYTES = 5 * 1024 * 1024;
/** Photos are shrunk before being stored, so bigger originals are welcome. */
export const MAX_PHOTO_BYTES = 25 * 1024 * 1024;
const TYPES = { png: "image/png", jpg: "image/jpeg", gif: "image/gif", webp: "image/webp" };

/** The type comes from the file's first bytes, never from what the client declares. SVG is not accepted. */
function sniff(b: Buffer): keyof typeof TYPES | null {
  if (b.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return "png";
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "jpg";
  if (b.subarray(0, 4).toString() === "GIF8") return "gif";
  if (b.subarray(0, 4).toString() === "RIFF" && b.subarray(8, 12).toString() === "WEBP") return "webp";
  return null;
}

export async function saveImage(file: File) {
  if (file.size > MAX_BYTES) throw new UserError("Imagem maior que 5 MB", 413);
  const bytes = Buffer.from(await file.arrayBuffer());
  const ext = sniff(bytes);
  if (!ext) throw new UserError("Envie PNG, JPG, GIF ou WebP");
  return store(bytes, ext);
}

async function store(bytes: Buffer, ext: keyof typeof TYPES) {
  const name = `${randomUUID()}.${ext}`;
  await mkdir(UPLOAD_DIR, { recursive: true });
  await writeFile(path.join(UPLOAD_DIR, name), bytes);
  return name;
}

/**
 * Stores a person's photo as a light WebP, upright and without EXIF data such as GPS.
 * "profile" crops it to a 1000x1000 square; "photo" only limits the longest side to 1600.
 */
export async function savePhoto(file: File, kind: "photo" | "profile") {
  if (file.size > MAX_PHOTO_BYTES) throw new UserError("Foto maior que 25 MB", 413);
  const bytes = Buffer.from(await file.arrayBuffer());
  if (!sniff(bytes)) throw new UserError("Envie PNG, JPG, GIF ou WebP");
  const image = sharp(bytes).rotate();
  const resized =
    kind === "profile"
      ? image.resize(1000, 1000, { fit: "cover" })
      : image.resize(1600, 1600, { fit: "inside", withoutEnlargement: true });
  const output = await resized.webp({ quality: 80 }).toBuffer().catch(() => {
    throw new UserError("Não consegui ler essa imagem");
  });
  return store(output, "webp");
}

/** Bytes and type of a stored image. The name is validated, so it cannot leave the folder. */
export async function loadImage(name: string) {
  const match = /^[a-f0-9-]{36}\.(png|jpg|gif|webp)$/.exec(name);
  if (!match) throw new UserError("Imagem não encontrada", 404);
  try {
    const bytes = await readFile(path.join(UPLOAD_DIR, name));
    return { bytes, mimeType: TYPES[match[1] as keyof typeof TYPES] };
  } catch {
    throw new UserError("Imagem não encontrada", 404);
  }
}

export async function readImage(name: string) {
  const { bytes, mimeType } = await loadImage(name);
  return new Response(new Uint8Array(bytes), {
    headers: {
      "Content-Type": mimeType,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, max-age=31536000, immutable",
    },
  });
}
