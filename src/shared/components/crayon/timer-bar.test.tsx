import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { TimerBar } from "./timer-bar";

describe("TimerBar", () => {
  it("exposes the seconds left as a progressbar", () => {
    const html = renderToStaticMarkup(<TimerBar secondsLeft={12} totalSeconds={20} />);
    expect(html).toContain('role="progressbar"');
    expect(html).toContain('aria-valuenow="12"');
    expect(html).toContain("width:60%");
    expect(html).toContain('data-low="false"');
  });

  it.each([
    [-3, 0],
    [99, 20],
  ])("clamps %s seconds to %s", (given, shown) => {
    const html = renderToStaticMarkup(<TimerBar secondsLeft={given} totalSeconds={20} />);
    expect(html).toContain(`aria-valuenow="${shown}"`);
  });

  it("marks the last five seconds", () => {
    expect(renderToStaticMarkup(<TimerBar secondsLeft={5} totalSeconds={20} />)).toContain(
      'data-low="true"',
    );
  });
});
