import type { Metadata } from "next";
import { RoomsHome } from "~/features/ghost-rooms";
import { site } from "~/shared/config/site";

export const metadata: Metadata = {
  title: "Ghost Rooms",
  description: `Draw with friends before the fuse burns out. Join a room on ${site.name}.`,
  alternates: { canonical: "/rooms" },
};

export default function Rooms() {
  return <RoomsHome />;
}
