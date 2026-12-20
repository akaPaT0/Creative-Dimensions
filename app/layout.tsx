import { serializeJsonLd } from "@/app/lib/security/json-ld";
import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { DEFAULT_OG_IMAGE, SITE_URL } from "@/app/lib/site";
import { SupabaseAuthProvider } from "@/app/lib/supabase/auth-client";
import BackToTop from "@/app/components/BackToTop";
import AnalyticsTracker from "@/app/components/AnalyticsTracker";
import IosInstallBanner from "@/app/components/IosInstallBanner";
import AndroidAppBanner from "@/app/components/AndroidAppBanner";
import HolidayDecor from "@/app/components/HolidayDecor";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
  display: "swap",
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "Creative Dimensions",
    template: "%s | Creative Dimensions",
  },
  description:
    "Creative Dimensions Lebanon: custom 3D printed products, keychains, fan items, and custom requests.",
  openGraph: {
    type: "website",
    siteName: "Creative Dimensions",
    title: "Creative Dimensions",
    description:
      "Creative Dimensions Lebanon: custom 3D printed products, keychains, fan items, and custom requests.",
    url: SITE_URL,
    images: [DEFAULT_OG_IMAGE],
  },
  twitter: {
    card: "summary_large_image",
    title: "Creative Dimensions",
    description:
      "Creative Dimensions Lebanon: custom 3D printed products, keychains, fan items, and custom requests.",
    images: [DEFAULT_OG_IMAGE.url],
  },
  icons: {
    icon: "/icon.png",
    // iPhone home screen icon: must be opaque (iPhone turns see-through parts black). See AGENTS.md.
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
  // Opening the shop from an iPhone home screen shows it full screen, like an app.
  appleWebApp: {
    capable: true,
    title: "Creative Dimensions",
    statusBarStyle: "black",
  },
};

export const viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#0D0D0D",
};

export default function RootLayout({
  children,
  modal,
}: Readonly<{
  children: React.ReactNode;
  modal: React.ReactNode;
}>) {
  const organizationJsonLd = {
    "@context": "https://schema.org",
    "@type": "OnlineStore",
    "@id": `${SITE_URL}/#organization`,
    name: "Creative Dimensions",
    url: SITE_URL,
    logo: `${SITE_URL}/icon.png`,
    email: "info@creativedimensionslb.com",
    telephone: "+96170304007",
    areaServed: {
      "@type": "Country",
      name: "Lebanon",
    },
    sameAs: ["https://instagram.com/creativedimensions.lb"],
  };

  return (
    <html lang="en">
      <body className={`${geistSans.className} ${geistSans.variable} ${geistMono.variable} antialiased`}>
        <SupabaseAuthProvider>
          <script
            type="application/ld+json"
            dangerouslySetInnerHTML={{ __html: serializeJsonLd(organizationJsonLd) }}
          />
          {children}
          {modal}
          <BackToTop />
          <AnalyticsTracker />
          {/* iPhone-only "Share > Add to Home Screen" tip; browser-only, see AGENTS.md */}
          <IosInstallBanner />
          {/* Android-only "20% off in the app" card; off until APP_PROMO.enabled, see AGENTS.md */}
          <AndroidAppBanner />
          {/* Christmas snowfall; on/off switch in app/lib/holiday-theme.ts, see AGENTS.md */}
          <HolidayDecor />
        </SupabaseAuthProvider>
      </body>
    </html>
  );
}
