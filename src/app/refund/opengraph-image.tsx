import { ogAlt, ogImageFor } from "~/shared/seo/og-template";

export { contentType, size } from "~/shared/seo/og-template";
export const alt = ogAlt("/refund");

export default function Image() {
  return ogImageFor("/refund");
}
