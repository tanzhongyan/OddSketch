import { uuidSchema } from "@repo/shared/contract";
import { eq } from "drizzle-orm";
import { db } from "~/server/db";
import { itemArt } from "~/server/db/schema";

const notFound = () => new Response("Not found", { status: 404 });

/** Serves staff-uploaded shop item art from the app domain with an immutable one-year cache. */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = uuidSchema.safeParse((await params).id);
  if (!id.success) return notFound();
  const [row] = await db
    .select({ mime: itemArt.mime, bytes: itemArt.bytes })
    .from(itemArt)
    .where(eq(itemArt.id, id.data));
  if (!row) return notFound();
  return new Response(new Uint8Array(row.bytes), {
    headers: {
      "Content-Type": row.mime,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "public, max-age=31536000, immutable",
    },
  });
}
