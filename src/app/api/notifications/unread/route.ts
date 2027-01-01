import { getCtx } from "@/modules/identity/session";
import { countUnread } from "@/modules/notifications/service";

export async function GET() {
  const ctx = await getCtx();
  if (!ctx) return new Response(null, { status: 401 });
  return Response.json(
    { count: await countUnread(ctx) },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
