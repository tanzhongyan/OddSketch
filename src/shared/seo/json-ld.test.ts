import { describe, expect, it } from "vitest";
import { site } from "~/shared/config/site";
import { faqItems } from "./faq";
import { faqLd, organizationLd, serializeJsonLd, videoGameLd } from "./json-ld";

describe("videoGameLd", () => {
  it("describes a free browser game with the required fields", () => {
    const ld = videoGameLd();
    expect(ld).toMatchObject({
      "@context": "https://schema.org",
      "@type": "VideoGame",
      name: site.name,
      url: site.url,
      applicationCategory: "Game",
      offers: { "@type": "Offer", price: "0" },
    });
    expect(ld.description.length).toBeGreaterThan(0);
    expect(ld.genre.length).toBeGreaterThan(0);
    expect(ld.playMode).toEqual(expect.arrayContaining(["SinglePlayer", "MultiPlayer"]));
  });
});

describe("organizationLd", () => {
  it("names the organization with its URL and logo", () => {
    expect(organizationLd()).toMatchObject({
      "@context": "https://schema.org",
      "@type": "Organization",
      name: site.name,
      url: site.url,
      logo: expect.stringMatching(/^https?:\/\//),
    });
  });
});

describe("faqLd", () => {
  it("turns each item into a Question with its accepted Answer, word for word", () => {
    const ld = faqLd(faqItems);
    expect(ld["@type"]).toBe("FAQPage");
    expect(ld.mainEntity).toEqual(
      faqItems.map((item) => ({
        "@type": "Question",
        name: item.question,
        acceptedAnswer: { "@type": "Answer", text: item.answer },
      })),
    );
  });
});

describe("serializeJsonLd", () => {
  it("escapes < so text cannot close the script tag", () => {
    const json = serializeJsonLd(faqLd([{ question: "</script><b>", answer: "a < b" }]));
    expect(json).not.toContain("<");
    expect(JSON.parse(json).mainEntity[0].name).toBe("</script><b>");
  });
});
