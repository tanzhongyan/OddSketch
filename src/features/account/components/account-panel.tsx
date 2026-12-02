import { Ghost } from "lucide-react";
import type { SignInState } from "~/features/auth";
import { CrayonButton } from "~/shared/components/crayon/crayon-button";
import { CrayonLink } from "~/shared/components/crayon/crayon-link";
import { LinkCtaView } from "~/shared/components/crayon/link-cta";
import { ThemeSwitch } from "~/shared/components/theme-switch";
import { cn } from "~/shared/lib/utils";
import type { AccountView } from "../use-account";

const PROVIDER_LABEL = { google: "Google", discord: "Discord" } as const;

/** The player's equipped character in a crayon circle, or the handle's first letter. */
export function Avatar({
  handle,
  character,
  size,
  iconFallback = false,
}: {
  handle: string;
  character: string | null;
  size: 36 | 48;
  iconFallback?: boolean;
}) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "inline-grid shrink-0 place-items-center overflow-hidden rounded-full border-2 border-border bg-chip font-heading text-wood-ink",
        size === 36 ? "size-9 text-xl" : "size-12 text-[26px]",
      )}
    >
      {character ? (
        // biome-ignore lint/performance/noImgElement: fixed vector art served from /public
        <img
          src={character}
          alt=""
          width={size}
          height={size}
          className="size-[86%] object-contain"
        />
      ) : iconFallback ? (
        <Ghost aria-hidden="true" className="size-5" strokeWidth={2.4} />
      ) : (
        handle.trim().charAt(0).toUpperCase()
      )}
    </span>
  );
}

function PointsRow({ balance }: { balance: number | null }) {
  return (
    <div className="flex flex-col gap-0.5 rounded-[10px_14px_8px_12px] bg-secondary px-3 py-2 min-[1440px]:hidden">
      <p className="m-0 font-pixel text-xl">
        {balance === null ? "..." : balance.toLocaleString("en")} pts
      </p>
      <p className="m-0 text-sm text-muted-foreground">Redeem points for power-ups and cosmetics</p>
    </div>
  );
}

function ThemeRow() {
  return (
    <div className="flex flex-col gap-1.5 min-[1180px]:hidden">
      <p className="m-0 text-sm font-bold">Theme</p>
      <ThemeSwitch className="w-full [&>*]:flex-1" labelled />
    </div>
  );
}

export interface AccountPanelViewProps {
  view: Exclude<AccountView, { status: "loading" }>;
  signIn: SignInState;
  signingOut: boolean;
  onSignOut: () => void;
  /** Called before following the Profile link, so the panel closes. */
  onNavigate?: () => void;
}

/** The Account_Panel body: sign-in choices for a guest, or the player, points and sign-out. */
export function AccountPanelView({
  view,
  signIn,
  signingOut,
  onSignOut,
  onNavigate,
}: AccountPanelViewProps) {
  return (
    <div className="flex flex-col gap-3.5">
      {view.status === "guest" ? (
        <LinkCtaView {...signIn} density="compact" headingLevel={2} />
      ) : (
        <div className="flex items-center gap-3">
          <Avatar handle={view.handle} character={view.character} size={48} />
          <div className="min-w-0">
            <h2 tabIndex={-1} className="m-0 truncate text-lg leading-tight font-bold outline-none">
              {view.handle}
            </h2>
            <p className="m-0 text-sm text-muted-foreground">
              Signed in with {PROVIDER_LABEL[view.provider]}
            </p>
          </div>
        </div>
      )}
      <PointsRow balance={view.balance} />
      {view.status === "linked" ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <CrayonLink href="/profile" onClick={onNavigate}>
            Profile
          </CrayonLink>
          <CrayonButton tone="secondary" disabled={signingOut} onClick={onSignOut}>
            {signingOut ? "Signing out..." : "Sign out"}
          </CrayonButton>
        </div>
      ) : null}
      <ThemeRow />
    </div>
  );
}
