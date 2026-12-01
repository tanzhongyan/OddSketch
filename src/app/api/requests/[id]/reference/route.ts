import { uuidSchema } from "@repo/shared/contract";
import { referencePicture } from "~/features/ad-bounties/server";
import { db } from "~/server/db";

const notFound = () => new Response("Not found", { status: 404 });

/** Serves a Request's reference picture from the app's own domain. */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = uuidSchema.safeParse((await params).id);
  if (!id.success) return notFound();
  const picture = await referencePicture(db, id.data);
  if (!picture) return notFound();
  return new Response(new Uint8Array(picture.bytes), {
    headers: {
      "Content-Type": picture.contentType,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "public, max-age=86400",
    },
  });
}
