import type { ReactNode } from "react";
import { pageMetadata } from "~/shared/seo/metadata";
import { routeOf } from "~/shared/seo/routes";

export const metadata = pageMetadata(routeOf("/account"));

export default function AccountLayout({ children }: { children: ReactNode }) {
  return children;
}
