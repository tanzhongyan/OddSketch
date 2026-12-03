import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { SkyBillboard, useWideSky } from "./sky-billboard";

function WideProbe() {
  return <span>{String(useWideSky())}</span>;
}

describe("SkyBillboard", () => {
  it("is hidden below 1180px and skipped by scribbling", () => {
    const html = renderToStaticMarkup(
      <SkyBillboard postsPx={40} style={{ left: 0, top: 0 }}>
        <span>board</span>
      </SkyBillboard>,
    );
    expect(html).toContain("hidden");
    expect(html).toContain("min-[1180px]:block");
    expect(html).toContain("data-no-scribble");
    expect(html).toContain("board");
  });

  it("reads false on the server, so no sky board mounts there", () => {
    expect(renderToStaticMarkup(<WideProbe />)).toContain("false");
  });
});
