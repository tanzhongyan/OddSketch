import { ogAlt, ogImageFor } from "~/shared/seo/og-template";

export { contentType, size } from "~/shared/seo/og-template";
export const alt = ogAlt("/how-to-play");

export default function Image() {
  return ogImageFor("/how-to-play");
}
