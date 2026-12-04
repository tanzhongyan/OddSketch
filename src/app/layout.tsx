import "~/styles/globals.css";

import { AccountMenu } from "~/features/account";
import { FeedbackDock } from "~/features/feedback";
import { PointsPill } from "~/features/shop";
import { AnalyticsProvider } from "~/shared/components/analytics-provider";
import { TabBar } from "~/shared/components/nav-links";
import { SiteHeader } from "~/shared/components/site-header";
import { ThemeProvider } from "~/shared/components/theme-provider";
import { Toaster } from "~/shared/components/ui/sonner";
import { site } from "~/shared/config/site";
import { rootMetadata } from "~/shared/seo/metadata";
import { fontVariables } from "~/styles/fonts";
import { TRPCReactProvider } from "~/trpc/react";

export const metadata = rootMetadata();

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={fontVariables} suppressHydrationWarning>
      <body className="flex min-h-screen flex-col">
        <ThemeProvider>
          <TRPCReactProvider>
            <AnalyticsProvider>
              <SiteHeader points={<PointsPill />} account={<AccountMenu />} />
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
