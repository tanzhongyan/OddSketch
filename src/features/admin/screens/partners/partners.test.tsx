import { partnerApplicationFixture } from "@repo/shared/contract";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { prefilledRequestFormValues, requestPrefillFrom } from "../requests/request-helpers";
import {
  buildPartnersListInput,
  PartnersView,
  type PartnersViewProps,
  partnerRequestHref,
} from "./partners-view";

const approved = {
  ...partnerApplicationFixture,
  id: crypto.randomUUID(),
  status: "approved" as const,
};

const base: PartnersViewProps = {
  statusFilter: "all",
  onStatusFilterChange: () => {},
  search: "",
  onSearchChange: () => {},
  newCount: 1,
  rows: [partnerApplicationFixture, approved],
  onStatusChange: () => {},
  onNoteSave: () => {},
};

const text = (html: string) => html.replace(/<[^>]+>/g, "");

describe("admin partners helpers", () => {
  it("builds list input omitting unset filters", () => {
    expect(buildPartnersListInput({ status: "all", search: "  " })).toEqual({});
    expect(buildPartnersListInput({ status: "new", search: " cocoa ", cursor: "abc" })).toEqual({
      status: "new",
      q: "cocoa",
      cursor: "abc",
    });
  });

  it("links an application to the Request form, which reads it back into the fields", () => {
    const href = partnerRequestHref({ ...approved, idea: "Draw our mug\nat the beach" });
    const url = new URL(href, "https://oddsketch.test");
    expect(url.pathname).toBe("/admin/requests/new");
    const prefill = requestPrefillFrom(Object.fromEntries(url.searchParams));
    const values = prefilledRequestFormValues(prefill, new Date("2026-11-20T12:00:00.000Z"));
    expect(values).toMatchObject({
      requesterName: approved.brand,
      link: approved.website,
      description: "Draw our mug at the beach",
    });
  });

  it("leaves the link empty for an application with no website", () => {
    const href = partnerRequestHref({ ...approved, website: null });
    expect(new URL(href, "https://oddsketch.test").searchParams.has("website")).toBe(false);
    expect(requestPrefillFrom({ brand: ["Cocoa", "Other"], website: " " })).toEqual({
      brand: "Cocoa",
    });
  });
});

describe("PartnersView", () => {
  it("shows the new count, each application, and Create a Request only when approved", () => {
    const html = renderToStaticMarkup(<PartnersView {...base} />);
    const body = text(html);
    expect(body).toContain("1 new");
    expect(body).toContain(partnerApplicationFixture.brand);
    expect(body).toContain(partnerApplicationFixture.idea);
    expect(html).toContain(`href="mailto:${partnerApplicationFixture.email}"`);
    const newOnly = renderToStaticMarkup(
      <PartnersView {...base} rows={[partnerApplicationFixture]} />,
    );
    expect(newOnly).not.toContain("Create a Request");
    expect(html).toContain("Create a Request");
    expect(html).toContain(partnerRequestHref(approved).replaceAll("&", "&amp;"));
    expect(html).toContain(`aria-label="Status of ${approved.brand}"`);
  });

  it("shows a save error as an alert", () => {
    const html = renderToStaticMarkup(<PartnersView {...base} saveError="Could not save" />);
    expect(html).toContain('role="alert"');
    expect(text(html)).toContain("Could not save");
  });
});
