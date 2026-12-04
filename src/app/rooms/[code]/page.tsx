import type { Metadata } from "next";
import { parseRoomCode, RoomNotice, RoomScreen } from "~/features/ghost-rooms";
import { ModeHeader } from "~/shared/components/crayon/mode-header";
import { pageMetadata } from "~/shared/seo/metadata";
import { routeOf } from "~/shared/seo/routes";

type Params = Promise<{ code: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const code = parseRoomCode((await params).code);
  return pageMetadata({
    ...routeOf("/rooms/[code]"),
    path: code ? `/rooms/${code}` : "/rooms",
    title: code ? `Ghost Room ${code}` : "Room not found",
  });
}

export default async function RoomPage({ params }: { params: Params }) {
  const code = parseRoomCode((await params).code);
  if (!code) {
    return (
      <main className="mx-auto flex w-full max-w-5xl flex-col gap-4 pb-10">
        <ModeHeader
          mode="multiplayer"
          title="Ghost Rooms"
          line="That room code does not look right."
          backHref="/rooms"
          backLabel="All rooms"
        />
        <div className="px-3 min-[700px]:px-6">
          <RoomNotice kind="gone" />
        </div>
      </main>
    );
  }
  return <RoomScreen code={code} />;
}
