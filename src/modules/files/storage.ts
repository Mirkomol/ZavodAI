import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { z } from "zod";

const root = () => path.resolve(process.env.STORAGE_DIR ?? "storage");

/** Kalit faqat tizim yaratgan UUID böladi, shuning uchun papkadan tashqariga chiqib bölmaydi. */
function locate(key: string): string {
  return path.join(root(), z.uuid().parse(key));
}

export async function saveFile(content: Uint8Array): Promise<string> {
  const key = crypto.randomUUID();
  await mkdir(root(), { recursive: true });
  await writeFile(locate(key), content, { flag: "wx" });
  return key;
}

/** Fayl diskda bölmasa (masalan, zaxiradan faqat baza tiklangan bölsa) null qaytaradi. */
export async function readStoredFile(key: string): Promise<Uint8Array | null> {
  try {
    return await readFile(locate(key));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw error;
  }
}

export const deleteFile = (key: string) => rm(locate(key), { force: true });
