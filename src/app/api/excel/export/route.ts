import { getLocale } from "next-intl/server";
import { z } from "zod";
import { toLocale } from "@/i18n/locales";
import { AppError } from "@/lib/errors";
import { exportWorkbook } from "@/modules/excel/service";
import { getCtx } from "@/modules/identity/session";

const query = z.object({
  kind: z.enum(["items", "stock", "bom", "requisition"]),
  id: z.uuid().nullable(),
});

export async function GET(request: Request) {
  const ctx = await getCtx();
  if (!ctx) return new Response(null, { status: 401 });
  const { searchParams } = new URL(request.url);
  const input = query.safeParse({ kind: searchParams.get("kind"), id: searchParams.get("id") });
  if (!input.success) return new Response(null, { status: 404 });
  try {
    const { fileName, content } = await exportWorkbook(
      ctx,
      input.data.kind,
      input.data.id,
      toLocale(await getLocale()),
    );
    return new Response(content, {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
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
