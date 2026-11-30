import Link from "next/link";
import {
  type Cosmetic,
  type CosmeticKind,
  ItemThumb,
  type Profile,
  ProfilePortrait,
  sceneOf,
} from "~/features/shop";
import { CrayonLink } from "~/shared/components/crayon/crayon-link";
import { focusOutline } from "~/shared/components/crayon/focus";
import { StickerCard } from "~/shared/components/crayon/sticker-card";
import { cn } from "~/shared/lib/utils";
import { providerLabel } from "../view-model";

const SLOTS: { kind: CosmeticKind; label: string }[] = [
  { kind: "tool", label: "Tool" },
  { kind: "character", label: "Character" },
  { kind: "pen", label: "Pen" },
  { kind: "frame", label: "Frame" },
];

export interface ProfileCardProps {
  profile: Pick<Profile, "handle" | "linked" | "provider">;
  /** The equipped item per kind. */
  look: Record<CosmeticKind, Cosmetic | null>;
}

/** The avatar sticker: the framed character with its tool, the handle, the link status and the four equipped slots. */
export function ProfileCard({ profile, look }: ProfileCardProps) {
  const scene = sceneOf(look);
  return (
    <StickerCard className="items-center gap-3 py-4 text-center">
      <ProfilePortrait
        look={scene.look}
        label={`${look.character?.name ?? "Your character"} holding ${look.tool?.name ?? "a tool"} in a ${look.frame?.name ?? "plain"} frame`}
        className="aspect-square w-full max-w-[300px]"
      />
      <div>
        <h1 className="m-0 font-heading text-[34px] leading-tight break-words">{profile.handle}</h1>
        <p className="m-0 text-sm text-muted-foreground">
          {profile.linked
            ? `Linked to ${providerLabel(profile.provider)} · progress is saved`
            : "Guest player · progress stays on this device"}
        </p>
      </div>
      <ul className="m-0 grid w-full list-none grid-cols-2 gap-2.5 p-0 text-left">
        {SLOTS.map(({ kind, label }) => {
          const item = look[kind];
          return (
            <li key={kind} className="min-w-0">
              <Link
                href="/shop"
                className={cn(
                  "flex min-h-14 items-center gap-2.5 rounded-[10px_14px_9px_12px] border-2 border-border bg-secondary px-2.5 py-1.5 text-foreground",
                  focusOutline,
                )}
              >
                <span className="grid size-11 shrink-0 place-items-center rounded-md border-2 border-border bg-chip">
                  {item ? <ItemThumb item={item} alt="" className="size-9" /> : null}
                </span>
                <span className="flex min-w-0 flex-col">
                  <span className="text-sm text-muted-foreground">{label}</span>
                  <b className="text-sm break-words">{item?.name ?? "None"}</b>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
      <CrayonLink look="button" tone="secondary" href="/shop" className="min-h-11 text-xl">
        Change in shop
      </CrayonLink>
    </StickerCard>
  );
}
