import "~/styles/globals.css";

import type { Metadata } from "next";
import { AccountMenu } from "~/features/account";
import { FeedbackDock } from "~/features/feedback";
import { PointsPill } from "~/features/shop";
import { AnalyticsProvider } from "~/shared/components/analytics-provider";
import { TabBar } from "~/shared/components/nav-links";
import { SiteHeader } from "~/shared/components/site-header";
import { ThemeProvider } from "~/shared/components/theme-provider";
import { Toaster } from "~/shared/components/ui/sonner";
import { env } from "~/shared/config/env";
import { site } from "~/shared/config/site";
import { fontVariables } from "~/styles/fonts";
import { TRPCReactProvider } from "~/trpc/react";

export const metadata: Metadata = {
  metadataBase: new URL(site.url),
  title: { default: site.name, template: site.titleTemplate },
  description: site.description,
  openGraph: {
    title: site.name,
    description: site.description,
    url: site.url,
    siteName: site.name,
    locale: site.locale,
    type: "website",
  },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={fontVariables} suppressHydrationWarning>
      <body className="flex min-h-screen flex-col">
        <ThemeProvider>
          <TRPCReactProvider>
            <AnalyticsProvider>
              {/* The balance reads fixture ports until the real shop port lands, so production hides it. */}
              <SiteHeader
                points={env.NODE_ENV === "production" ? null : <PointsPill />}
                account={<AccountMenu fixtures={env.NODE_ENV !== "production"} />}
              />
              <div className="flex flex-1 flex-col">{children}</div>
              <TabBar items={site.nav.primary} />
              <FeedbackDock />
              <Toaster />
            </AnalyticsProvider>
          </TRPCReactProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
