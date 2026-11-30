import { Flame } from "lucide-react";
import { type Cosmetic, ItemArt, type Profile } from "~/features/shop";
import { LabelTag } from "~/shared/components/crayon/label-tag";
import { StickerCard } from "~/shared/components/crayon/sticker-card";
import { providerLabel } from "../view-model";

export interface ProfileCardProps {
  profile: Pick<Profile, "handle" | "linked" | "provider">;
  character: Cosmetic | null;
  frame: Cosmetic | null;
  balance: number | null;
  streak: number | null;
}

/** Handle, the equipped frame around the equipped character, link status, balance and streak. */
export function ProfileCard({ profile, character, frame, balance, streak }: ProfileCardProps) {
  return (
    <StickerCard className="flex-row flex-wrap items-center gap-5 py-5">
      <div className="relative grid size-32 shrink-0 place-items-center">
        {character ? <ItemArt src={character.image} name={character.name} /> : null}
        {frame ? (
          <ItemArt
            src={frame.image}
            name={frame.name}
            className="pointer-events-none absolute inset-0 size-32"
          />
        ) : null}
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <h1 className="m-0 font-heading text-4xl leading-tight break-words">{profile.handle}</h1>
        <LabelTag tilt="right" className="px-2 py-1 text-sm font-bold">
          {profile.linked ? `Linked · ${providerLabel(profile.provider)}` : "Guest"}
        </LabelTag>
        <dl className="m-0 flex flex-wrap gap-x-6 gap-y-1">
          <div className="flex items-baseline gap-2">
            <dt className="text-muted-foreground">Points</dt>
            <dd className="m-0 font-heading text-2xl" data-testid="profile-balance">
              {balance === null ? "..." : balance.toLocaleString("en")}
            </dd>
          </div>
          <div className="flex items-baseline gap-2">
            <dt className="flex items-center gap-1 text-muted-foreground">
              <Flame aria-hidden="true" className="size-4" />
              Streak
            </dt>
            <dd className="m-0 font-heading text-2xl">
              {streak === null ? "..." : `${streak} ${streak === 1 ? "day" : "days"}`}
            </dd>
          </div>
        </dl>
      </div>
    </StickerCard>
  );
}
