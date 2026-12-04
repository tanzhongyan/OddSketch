import { defaultSettings } from "@repo/shared/contract";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { roomCategories } from "../lib/categories";
import { RoomSettingsForm } from "./room-settings-form";

const categories = roomCategories();
const settings = defaultSettings(categories.map((c) => c.id));

const html = (editable: boolean) =>
  renderToStaticMarkup(
    <RoomSettingsForm
      settings={settings}
      editable={editable}
      categories={categories}
      onChange={() => {}}
    />,
  );

describe("RoomSettingsForm categories", () => {
  it("shows a player who is not the host a one-line count with a View button, not every category", () => {
    const out = html(false);
    expect(out).toContain(`${categories.length} categories`);
    expect(out).toMatch(/<button[^>]*aria-expanded="false"[^>]*>View/);
    expect(out).not.toContain(categories[0]?.prompt ?? "-");
  });

  it("keeps the View button outside the disabled settings", () => {
    const out = html(false);
    const view = out.indexOf(">View");
    expect(out.lastIndexOf("</fieldset>")).toBeLessThan(view);
  });

  it("gives the host every category to pick", () => {
    const out = html(true);
    const chips = out.split('aria-pressed="true"').length - 1;
    expect(chips).toBeGreaterThanOrEqual(categories.length);
    expect(out).not.toContain(">View");
  });
});
