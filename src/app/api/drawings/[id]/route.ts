import { z } from "zod";
import { AppError } from "@/lib/errors";
import { getCtx } from "@/modules/identity/session";
import { openDrawing } from "@/modules/requisitions/service";

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await getCtx();
  if (!ctx) return new Response(null, { status: 401 });
  const id = z.uuid().safeParse((await params).id);
  if (!id.success) return new Response(null, { status: 404 });
  try {
    const { fileName, content } = await openDrawing(ctx, id.data);
    return new Response(new Uint8Array(content), {
      headers: {
        // Doim yuklab olinadi: fayl ichidagi skript sayt nomidan ishlamaydi.
        "Content-Type": "application/octet-stream",
        "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(fileName)}`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    if (error instanceof AppError) {
      return new Response(null, { status: error.code === "forbidden" ? 403 : 404 });
    }
    throw error;
  }
}
