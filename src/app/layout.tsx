import "~/styles/globals.css";

import type { Metadata } from "next";
import { FeedbackDialog } from "~/features/feedback";
import { AnalyticsProvider } from "~/shared/components/analytics-provider";
import { SiteFooter } from "~/shared/components/site-footer";
import { SiteHeader } from "~/shared/components/site-header";
import { ThemeProvider } from "~/shared/components/theme-provider";
import { Toaster } from "~/shared/components/ui/sonner";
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
              <SiteHeader />
              <div className="flex-1">{children}</div>
              <SiteFooter action={<FeedbackDialog />} />
              <Toaster />
            </AnalyticsProvider>
          </TRPCReactProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
