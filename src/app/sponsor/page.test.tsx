import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { site } from "~/shared/config/site";
import Sponsor from "./page";

vi.mock("next/server", () => ({ connection: async () => {} }));
vi.mock("~/features/shop/server", () => ({
  currentFlags: async () => ({ sponsor_page: false }),
}));

describe("/sponsor with sponsor_page off", () => {
  it("renders the closed notice with no purchase UI and no advertiser section", async () => {
    const html = renderToStaticMarkup(await Sponsor({ searchParams: Promise.resolve({}) }));

    expect(html).toContain("Sponsoring is closed for now");
    expect(html).not.toContain('id="advertise"');
    expect(html).not.toContain("Put your brand on the board");
    expect(html).not.toContain(site.legal.contactEmail);

    expect(html).not.toMatch(/checkbox|I am 18 or older|Sponsor USD|checkout/i);
    expect(html).not.toContain("<button");
    const links = [...html.matchAll(/href="([^"]*)"/g)].map((match) => match[1]);
    expect(links).toEqual(["/"]);
  });
});
