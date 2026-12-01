import { isValidElement, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { Dialog } from "~/shared/components/ui/dialog";
import { type RedeemCost, RedeemPanel, type RedeemPanelProps, redeemTitle } from "./redeem-dialog";

const base: RedeemPanelProps = {
  reward: "Peek",
  detail: "See how real people drew the deepest answer.",
  cost: { kind: "points", price: 150 },
  balance: 520,
  status: "idle",
  onRedeem: () => {},
  onCancel: () => {},
};

const render = (over: Partial<RedeemPanelProps> = {}) =>
  renderToStaticMarkup(
    <Dialog open>
      <RedeemPanel {...base} {...over} />
    </Dialog>,
  );

const disabledCount = (html: string) => html.match(/<button[^>]*\sdisabled=""/g)?.length ?? 0;

describe("redeemTitle", () => {
  it.each([
    [{ kind: "points", price: 150 }, "Redeem 150 points for Peek?"],
    [{ kind: "points", price: 1500 }, "Redeem 1,500 points for Peek?"],
    [{ kind: "free" }, "Redeem today's free Peek?"],
    [{ kind: "held", held: 3 }, "Redeem 1 of your 3 held Peek?"],
  ] satisfies [RedeemCost, string][])("asks %o as %s", (cost, title) => {
    expect(redeemTitle("Peek", cost)).toBe(title);
  });
});

describe("RedeemPanel", () => {
  it("shows the title, the detail, the balance after and exactly two buttons", () => {
    const html = render();
    expect(html).toContain("Redeem 150 points for Peek?");
    expect(html).toContain("See how real people drew the deepest answer.");
    expect(html).toContain("Balance after:");
    expect(html).toContain(">370<");
    expect(html.match(/<button/g)).toHaveLength(2);
    expect(html).toContain(">Cancel<");
    expect(html).toContain(">Redeem<");
    expect(disabledCount(html)).toBe(0);
  });

  it.each([{ kind: "free" }, { kind: "held", held: 3 }] satisfies RedeemCost[])(
    "shows no balance line for a %o cost",
    (cost) => {
      const html = render({ cost, balance: 0 });
      expect(html).not.toContain("Balance after");
      expect(html).not.toContain("more points");
      expect(disabledCount(html)).toBe(0);
    },
  );

  it("disables Redeem and names the shortfall while the balance is too low", () => {
    const html = render({ balance: 40 });
    expect(html).toContain("Need 110 more points");
    expect(html).not.toContain("Balance after");
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>Redeem</);
    expect(disabledCount(html)).toBe(1);
  });

  it("disables both buttons and reads Redeeming... while pending", () => {
    const html = render({ status: "pending" });
    expect(html).toContain("Redeeming...");
    expect(disabledCount(html)).toBe(2);
  });

  it("shows the error as an alert and keeps Redeem enabled for a retry", () => {
    const html = render({ status: "error", error: "Could not reach the server. Try again." });
    expect(html).toMatch(/role="alert"[^>]*>Could not reach the server. Try again.</);
    expect(disabledCount(html)).toBe(0);
  });

  it("hides the error while idle", () => {
    expect(render({ error: "old" })).not.toContain('role="alert"');
  });

  it("calls onRedeem and onCancel from its buttons", () => {
    const onRedeem = vi.fn();
    const onCancel = vi.fn();
    const element = RedeemPanel({ ...base, onRedeem, onCancel });
    expect(isValidElement(element)).toBe(true);
    const html = renderToStaticMarkup(<Dialog open>{element}</Dialog>);
    expect(html).toContain(">Redeem<");
    const buttons = findButtons(element as ReactElement);
    for (const button of buttons) button.props.onClick();
    expect(onRedeem).toHaveBeenCalledOnce();
    expect(onCancel).toHaveBeenCalledOnce();
  });
});

type Clickable = ReactElement<{ onClick: () => void; children?: unknown }>;

/** The elements in a tree that carry an onClick handler. */
function findButtons(node: unknown): Clickable[] {
  if (Array.isArray(node)) return node.flatMap(findButtons);
  if (!isValidElement(node)) return [];
  const element = node as Clickable;
  const own = typeof element.props.onClick === "function" ? [element] : [];
  return [...own, ...findButtons(element.props.children)];
}
