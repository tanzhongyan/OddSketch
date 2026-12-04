import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { SAMPLE_DATE, sampleRun } from "../run/fixtures";
import { DailySummary, isBigDay } from "./daily-summary";

// The server-rendered test needs no data: the components below only fetch on the client.
vi.mock("~/features/feedback", () => ({ RatingAsk: () => null }));
vi.mock("~/shared/components/ad-slot", () => ({ AdSlot: () => null }));
vi.mock("./share-button", () => ({ ShareButton: () => null }));
vi.mock("./next-dig-countdown", () => ({ NextDigCountdown: () => null }));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: () => {}, replace: () => {}, refresh: () => {} }),
  usePathname: () => "/",
  useSearchParams: () => new URLSearchParams(),
  useParams: () => ({}),
}));

function render(tiers: Parameters<typeof sampleRun>[0]) {
  const { summary } = sampleRun(tiers);
  return renderToStaticMarkup(
    createElement(DailySummary, {
      summary,
      status: "success",
      nextPromptAt: new Date(`${SAMPLE_DATE}T23:59:00Z`),
      onRetry: () => {},
      onPractise: () => {},
      drawHref: "/board",
      reduceMotion: true,
    }),
  );
}

function renderSummary(
  tiers: Parameters<typeof sampleRun>[0],
  options: { beatPercent?: number | null; reduceMotion: boolean },
) {
  const { summary } = sampleRun(tiers);
  return renderToStaticMarkup(
    createElement(DailySummary, {
      summary: {
        ...summary,
        ...(options.beatPercent === undefined ? {} : { beatPercent: options.beatPercent }),
      },
      status: "success",
      nextPromptAt: new Date(`${SAMPLE_DATE}T23:59:00Z`),
      onRetry: () => {},
      onPractise: () => {},
      drawHref: "/board",
      reduceMotion: options.reduceMotion,
    }),
  );
}

describe("DailySummary total and percentile", () => {
  it("hides 'Reached' while the counter is still rolling up from 0 m", () => {
    const html = renderSummary(["relic", "moonstone"], { reduceMotion: false });
    expect(html).toMatch(/>0 m</);
    expect(html).toMatch(/<p class="[^"]*invisible[^"]*">Reached /);
  });

  it("shows 'Reached' once the counter has landed on the total", () => {
    const html = renderSummary(["relic", "moonstone"], { reduceMotion: true });
    expect(html).toMatch(/>115 m</);
    expect(html).not.toMatch(/<p class="[^"]*invisible[^"]*">Reached /);
    expect(html).toContain("Reached ");
  });

  it("never says 'Deeper than 0%', and hides the line until the percentile is known", () => {
    expect(renderSummary(["crumb"], { beatPercent: 0, reduceMotion: true })).not.toContain(
      "Deeper than",
    );
    expect(renderSummary(["crumb"], { beatPercent: null, reduceMotion: true })).not.toContain(
      "Deeper than",
    );
    expect(renderSummary(["crumb"], { beatPercent: 42, reduceMotion: true })).toContain(
      "Deeper than 42% of diggers",
    );
  });
});

describe("isBigDay (confetti cannons)", () => {
  it("is big when a round reached moonstone", () => {
    const { summary } = sampleRun(["crumb", "moonstone", null]);
    expect(isBigDay({ ...summary, beatPercent: 10 })).toBe(true);
  });

  it("is big when the day beat 90% of diggers, and not below", () => {
    const { summary } = sampleRun(["crumb", null]);
    expect(isBigDay({ ...summary, beatPercent: 90 })).toBe(true);
    expect(isBigDay({ ...summary, beatPercent: 89 })).toBe(false);
    expect(isBigDay({ ...summary, beatPercent: null })).toBe(false);
  });
});

describe("DailySummary drawing cards", () => {
  it("names each card as a button with its round, guess, metres and 'open drawing'", () => {
    const html = render(["nugget", null, "crumb"]);
    const names = [...html.matchAll(/<button[^>]*aria-label="([^"]+)"/g)].map((m) => m[1]);
    const cards = names.filter((n) => n?.includes("open drawing"));
    expect(cards).toHaveLength(3);
    expect(cards[0]).toMatch(/^Round 1: .+, \d+ metres, open drawing$/);
    expect(cards[1]).toMatch(/^Round 2: nothing dug up, \d+ metres, open drawing$/);
    expect(cards[2]).toMatch(/^Round 3: .+, \d+ metres, open drawing$/);
  });
});
