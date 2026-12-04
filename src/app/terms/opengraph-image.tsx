import { ogAlt, ogImageFor } from "~/shared/seo/og-template";

export { contentType, size } from "~/shared/seo/og-template";
export const alt = ogAlt("/terms");

export default function Image() {
  return ogImageFor("/terms");
}
