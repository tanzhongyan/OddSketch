import { isValidElement, type ReactElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { STARTER_SET } from "~/features/cosmetics";
import { FIXTURE_CATALOGUE } from "~/features/shop";
import { slotsOf } from "../view-model";
import { InventoryGrid } from "./inventory-grid";

type ElementProps = {
  children?: ReactNode;
  onClick?: (event: { currentTarget: unknown }) => void;
  "aria-haspopup"?: string;
};

/** Depth-first search over the element tree the component returns, without rendering it. */
function findElement(
  node: ReactNode,
  match: (el: ReactElement<ElementProps>) => boolean,
): ReactElement<ElementProps> | undefined {
  if (Array.isArray(node)) {
    for (const child of node) {
      const hit = findElement(child, match);
      if (hit) return hit;
    }
    return undefined;
  }
  if (!isValidElement<ElementProps>(node)) return undefined;
  if (match(node)) return node;
  return findElement(node.props.children, match);
}

function textOf(node: ReactNode): string {
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(textOf).join("");
  if (isValidElement<ElementProps>(node)) return textOf(node.props.children);
  return "";
}

const starterSlots = slotsOf(FIXTURE_CATALOGUE, [], STARTER_SET);

describe("InventoryGrid", () => {
  it("shows 4 slots in the order Tools, Characters, Pens, Frames", () => {
    const out = renderToStaticMarkup(<InventoryGrid slots={starterSlots} onOpen={() => {}} />);
    const at = ["Tools", "Characters", "Pens", "Frames"].map((label) => out.indexOf(label));
    for (const index of at) expect(index).toBeGreaterThan(-1);
    expect([...at].sort((a, b) => a - b)).toEqual(at);
  });

  it("labels each slot button with its kind", () => {
    const out = renderToStaticMarkup(<InventoryGrid slots={starterSlots} onOpen={() => {}} />);
    for (const label of ["Change tool", "Change character", "Change pen", "Change frame"]) {
      expect(out).toContain(label);
    }
  });

  it("shows the starter item for a kind with nothing equipped", () => {
    const out = renderToStaticMarkup(<InventoryGrid slots={starterSlots} onOpen={() => {}} />);
    for (const id of Object.values(STARTER_SET)) {
      const name = FIXTURE_CATALOGUE.find((item) => item.id === id)?.name;
      expect(name, id).toBeTruthy();
      expect(out).toContain(name ?? "");
    }
  });

  it("opens the picker for a kind when its slot card is tapped, passing the tapped element back", () => {
    const onOpen = vi.fn();
    const tree = InventoryGrid({ slots: starterSlots, onOpen });
    const button = findElement(
      tree,
      (el) => el.props["aria-haspopup"] === "dialog" && textOf(el.props.children) === "Change pen",
    );
    expect(button).toBeDefined();
    const opener = { id: "pen-slot" };
    button?.props.onClick?.({ currentTarget: opener });
    expect(onOpen).toHaveBeenCalledTimes(1);
    expect(onOpen).toHaveBeenCalledWith("pen", opener);
  });
});
