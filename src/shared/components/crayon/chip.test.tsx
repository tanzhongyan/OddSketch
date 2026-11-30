import { isValidElement, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { Chip } from "./chip";

describe("Chip", () => {
  it.each([true, false])("sets aria-pressed to %s when selected is %s", (selected) => {
    const html = renderToStaticMarkup(
      <Chip selected={selected} onSelectedChange={() => {}}>
        Vote
      </Chip>,
    );
    expect(html).toContain(`aria-pressed="${selected}"`);
    expect(html).toContain(">Vote<");
  });

  it.each([true, false])("asks for the opposite state on click when selected is %s", (selected) => {
    const onSelectedChange = vi.fn();
    const element = Chip({ selected, onSelectedChange, children: "Vote" });
    expect(isValidElement(element)).toBe(true);
    const { onClick } = (element as ReactElement<{ onClick: () => void }>).props;
    onClick();
    expect(onSelectedChange).toHaveBeenCalledExactlyOnceWith(!selected);
  });
});
