"use client";

import type { SponsorTierId } from "@repo/shared/contract";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { useSignIn } from "~/features/auth";
import { ItemCard, useStatusRegion } from "~/features/shop";
import { CrayonButton } from "~/shared/components/crayon/crayon-button";
import { CrayonLink } from "~/shared/components/crayon/crayon-link";
import { LinkCtaView } from "~/shared/components/crayon/link-cta";
import { StickerCard } from "~/shared/components/crayon/sticker-card";
import { Checkbox } from "~/shared/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "~/shared/components/ui/dialog";
import { Label } from "~/shared/components/ui/label";
import { Skeleton } from "~/shared/components/ui/skeleton";
import { FIXTURE_PORTS } from "~/shared/lib/fixture-ports";
import { cn } from "~/shared/lib/utils";
import { useTRPCClient } from "~/trpc/react";
import { checkoutBanner, nextPollMs } from "../checkout-status";
import {
  createFixtureSponsorPort,
  formatMinorPrice,
  type SponsorPort,
  type SponsorScenario,
} from "../fixtures";
import { createTrpcSponsorPort } from "../trpc-port";

/** Settled reads of a query, successes and failures alike. */
const reads = (state: { dataUpdateCount: number; errorUpdateCount: number } | undefined) =>
  state ? state.dataUpdateCount + state.errorUpdateCount : 0;

const SKELETON_IDS = ["a", "b", "c"];

export function SponsorSkeleton() {
  return (
    <div
      role="status"
      aria-label="Loading sponsor tiers"
      className="grid gap-4 min-[700px]:grid-cols-3"
    >
      {SKELETON_IDS.map((id) => (
        <Skeleton key={id} className="h-96 rounded-[18px_24px_16px_22px]" />
      ))}
    </div>
  );
}

/** Shown when the `sponsor_page` flag is off or checkout is unavailable. */
export function SponsorClosed() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-col px-4 py-12">
      <StickerCard className="gap-3 py-5">
        <h1 className="m-0 font-heading text-4xl">Sponsoring is closed for now</h1>
        <p className="m-0 text-pretty">
          Sponsor tiers are paused for a bit. Everything in the game stays free to play.
        </p>
        <CrayonLink look="button" tone="daily" href="/" className="self-start">
          Back home
        </CrayonLink>
      </StickerCard>
    </main>
  );
}

function SponsorLinkDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Dialog open={open} onOpenChange={(next) => (next ? undefined : onClose())}>
      <DialogContent
        showCloseButton
        className="border-3 border-border bg-card text-card-foreground shadow-[4px_5px_0_var(--color-shadow)]"
      >
        <DialogTitle className="sr-only">Link an account to sponsor</DialogTitle>
        <DialogDescription className="sr-only">
          Sponsoring needs a linked account so your gold cosmetic and bonus points stay with you.
        </DialogDescription>
        {open ? <SponsorLinkBody /> : null}
      </DialogContent>
    </Dialog>
  );
}

function SponsorLinkBody() {
  const redirectTo =
    typeof window !== "undefined" ? `${window.location.origin}/sponsor` : "/sponsor";
  const signIn = useSignIn({ redirectTo });
  return (
    <LinkCtaView
      {...signIn}
      headingLevel={3}
      note="Sponsoring needs a linked account so your gold gift stays with you."
      className="border-0 shadow-none"
    />
  );
}

export interface SponsorPageProps {
  /** A fixture scenario for dev and stories; without it the page uses the real routes. */
  scenario?: SponsorScenario;
  /** The Checkout session id from the return URL. The page asks the server what became of it. */
  sessionId?: string | null;
  port?: SponsorPort;
  onNavigate?: (url: string) => void;
}

/** The /sponsor screen: one-off real-money tiers with age confirmation and hosted checkout. */
export function SponsorPage({
  scenario,
  sessionId = null,
  port: injectedPort,
  onNavigate,
}: SponsorPageProps) {
  const client = useTRPCClient();
  const port = useMemo(
    () =>
      injectedPort ??
      (scenario || FIXTURE_PORTS
        ? createFixtureSponsorPort(scenario)
        : createTrpcSponsorPort(client)),
    [injectedPort, scenario, client],
  );
  const [ageConfirmed, setAgeConfirmed] = useState(false);
  const [linkOpen, setLinkOpen] = useState(false);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const { announce, region } = useStatusRegion();

  const tiersQuery = useQuery({
    queryKey: ["sponsor", "tiers", scenario],
    queryFn: () => port.tiers(),
    retry: 1,
  });
  const linkedQuery = useQuery({
    queryKey: ["sponsor", "linked", scenario],
    queryFn: () => port.isLinked(),
    retry: 1,
  });

  const queryClient = useQueryClient();
  const statusKey = ["sponsor", "checkout-status", sessionId];
  const statusQuery = useQuery({
    queryKey: statusKey,
    queryFn: () => port.checkoutStatus({ sessionId: sessionId ?? "" }),
    enabled: sessionId !== null,
    retry: 1,
    // Failed reads count toward the cap too, so an unreachable server is not polled forever.
    refetchInterval: (query) => nextPollMs(query.state.data?.status, reads(query.state)),
  });
  const banner = checkoutBanner({
    sessionId,
    status: statusQuery.data?.status,
    errored: statusQuery.isError,
    polls: reads(queryClient.getQueryState(statusKey)),
  });

  const checkout = useMutation({
    mutationFn: (input: { tier: SponsorTierId; cosmeticId: string }) =>
      port.checkout({ ...input, ageConfirmed: true }),
    onSuccess: ({ url }) => {
      announce("Opening checkout");
      if (onNavigate) onNavigate(url);
      else window.location.assign(url);
    },
    onError: () => {
      const message = "Could not start checkout right now. Try again in a moment.";
      setCheckoutError(message);
      announce(message);
    },
  });

  const isLinked = linkedQuery.data ?? false;
  const linkedLoaded = linkedQuery.data !== undefined;
  const data = tiersQuery.data;

  if (data && !data.open) {
    return <SponsorClosed />;
  }

  const handleStart = (tier: SponsorTierId, cosmeticId: string) => {
    if (!linkedLoaded || checkout.isPending) return;
    setCheckoutError(null);
    if (!isLinked) {
      setLinkOpen(true);
      announce("Link an account first to sponsor.");
      return;
    }
    if (!ageConfirmed) return;
    checkout.mutate({ tier, cosmeticId });
  };

  return (
    <main className="mx-auto flex w-full max-w-5xl flex-col gap-5 px-3 pt-4 pb-24 min-[700px]:px-6 min-[700px]:pb-10">
      {region}
      <header className="flex flex-col gap-2">
        <h1 className="m-0 font-heading text-4xl leading-tight text-balance min-[700px]:text-5xl">
          Help us keep the graveyard open. Get something shiny.
        </h1>
        <p className="m-0 max-w-prose text-base text-pretty text-muted-foreground">
          Sponsors fund the shovels. Everything here is just for looks.
        </p>
        <p className="m-0 max-w-prose text-base font-bold text-pretty">
          Bonus points buy the same things as points you earn.
        </p>
      </header>

      {banner === "paid" ? (
        <StickerCard
          role="status"
          className="border-sponsor-gold bg-card py-3.5 text-card-foreground"
        >
          <p className="m-0 font-heading text-2xl">Thanks. Your gold is already digging.</p>
        </StickerCard>
      ) : null}
      {banner === "checking" ? (
        <StickerCard role="status" variant="dashed" className="py-3.5">
          <p className="m-0 font-bold">Checking your payment. This takes a few seconds.</p>
        </StickerCard>
      ) : null}
      {banner === "unconfirmed" ? (
        <StickerCard role="status" variant="dashed" className="py-3.5">
          <p className="m-0 font-bold">
            We have not heard back about your payment yet. If you were charged, your gold arrives
            shortly. Refresh this page in a minute.
          </p>
        </StickerCard>
      ) : null}
      {banner === "failed" ? (
        <StickerCard role="alert" className="border-error py-3">
          <p className="m-0 font-bold text-error">
            The payment did not go through. You can pick a tier to try again.
          </p>
        </StickerCard>
      ) : null}

      {linkedLoaded && !isLinked ? (
        <StickerCard variant="dashed" className="gap-2 py-3.5">
          <p className="m-0 font-bold">
            Playing as a guest? Link an account first so your gold cosmetic and bonus points stay
            with you.
          </p>
          <CrayonButton
            tone="secondary"
            onClick={() => setLinkOpen(true)}
            className="min-h-11 self-start text-xl"
          >
            Link account
          </CrayonButton>
        </StickerCard>
      ) : null}

      <StickerCard variant="panel" className="gap-2 py-3.5">
        <div className="flex items-start gap-3">
          <Checkbox
            id="sponsor-age-confirm"
            checked={ageConfirmed}
            aria-describedby={!ageConfirmed ? "sponsor-age-hint" : undefined}
            onCheckedChange={(checked) => setAgeConfirmed(checked === true)}
            className="mt-0.5"
          />
          <div className="flex flex-col gap-1">
            <Label
              htmlFor="sponsor-age-confirm"
              className="cursor-pointer text-base leading-snug font-bold text-card-foreground"
            >
              I am 18 or older, or a parent or guardian agrees to this purchase
            </Label>
            {!ageConfirmed ? (
              <p id="sponsor-age-hint" className="m-0 text-sm text-muted-foreground">
                Tick this box before starting checkout.
              </p>
            ) : null}
          </div>
        </div>
      </StickerCard>

      {checkoutError ? (
        <StickerCard role="alert" className="border-error py-3">
          <p className="m-0 font-bold text-error">{checkoutError}</p>
        </StickerCard>
      ) : null}

      <section aria-labelledby="sponsor-tiers-heading" className="flex flex-col gap-3">
        <h2 id="sponsor-tiers-heading" className="m-0 font-heading text-3xl">
          Pick a size. Every size sparkles.
        </h2>

        {tiersQuery.isPending ? <SponsorSkeleton /> : null}

        {tiersQuery.isError ? (
          <StickerCard role="alert" className="max-w-md gap-3 py-4">
            <h3 className="m-0 font-heading text-2xl">Sponsor tiers did not load</h3>
            <p className="m-0">Check your connection, then try again.</p>
            <CrayonButton
              tone="daily"
              onClick={() => void tiersQuery.refetch()}
              className="self-start"
            >
              Retry
            </CrayonButton>
          </StickerCard>
        ) : null}

        {data && data.tiers.length > 0 ? (
          <ul className="m-0 grid list-none gap-4 p-0 min-[700px]:grid-cols-2">
            {data.tiers.flatMap((tier) => {
              const price = formatMinorPrice(tier.priceMinor, tier.currency);
              const disabled = !linkedLoaded || checkout.isPending || (isLinked && !ageConfirmed);
              return tier.items.map(({ cosmetic, owned }) => {
                const pending =
                  checkout.isPending && checkout.variables?.cosmeticId === cosmetic.id;
                return (
                  <li key={cosmetic.id} className="min-w-0">
                    <ItemCard
                      wide
                      item={cosmetic}
                      state={owned ? "owned" : "sponsor"}
                      balance={0}
                      onAct={() => undefined}
                      action={
                        owned ? (
                          <p className="m-0 mt-auto flex min-h-11 items-center justify-center rounded-[14px_22px_12px_20px/20px_12px_22px_14px] border-2 border-dashed border-border px-3 text-center font-bold">
                            Owned
                          </p>
                        ) : (
                          <div className="mt-auto flex flex-col gap-2">
                            <p className="m-0 font-bold text-card-foreground">
                              +{tier.bonusPoints.toLocaleString("en")} bonus points
                            </p>
                            <CrayonButton
                              tone="primary"
                              disabled={disabled || pending}
                              aria-label={`${pending ? "Starting" : "Sponsor"} ${price}: ${cosmetic.name}`}
                              onClick={() => handleStart(tier.tier, cosmetic.id)}
                              className={cn(
                                "min-h-11 w-full px-3 text-xl whitespace-normal",
                                !(disabled || pending) &&
                                  "border-rarity-ink bg-sponsor-gold text-rarity-ink hover:bg-sponsor-gold",
                              )}
                            >
                              {pending ? "Starting..." : `Sponsor ${price}`}
                            </CrayonButton>
                          </div>
                        )
                      }
                    />
                  </li>
                );
              });
            })}
          </ul>
        ) : null}
      </section>

      <p className="m-0 text-sm text-muted-foreground">
        Changed your mind? Refunds are easy, and the gold goes back in the box.
      </p>

      <SponsorLinkDialog open={linkOpen} onClose={() => setLinkOpen(false)} />
    </main>
  );
}
