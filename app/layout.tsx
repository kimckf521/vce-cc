import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import dynamic from "next/dynamic";
import { Analytics } from "@vercel/analytics/react";
import { SpeedInsights } from "@vercel/speed-insights/next";
import GoogleAnalyticsGate from "@/components/GoogleAnalyticsGate";
import OpenAIPixelGate from "@/components/OpenAIPixelGate";
import ThemeProvider from "@/components/ThemeProvider";
import { SITE_URL, SITE_NAME } from "@/lib/site";
import "./globals.css";

const ErrorReporter = dynamic(() => import("@/components/ErrorReporter"), { ssr: false });
const PageViewTracker = dynamic(() => import("@/components/PageViewTracker"), { ssr: false });
const ActivityTracker = dynamic(() => import("@/components/ActivityTracker"), { ssr: false });

const inter = Inter({ subsets: ["latin"], display: "swap" });


// GA4 Measurement ID. Public by design (it renders into page HTML), so a default
// is fine here; set NEXT_PUBLIC_GA_ID to override per environment if ever needed.
const GA_ID = process.env.NEXT_PUBLIC_GA_ID ?? "G-E2WQVXBF6S";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "ATAR Hero — From Zero to Hero in VCE",
    template: "%s | ATAR Hero",
  },
  description:
    "Practise real VCAA Maths exam questions by topic — step-by-step worked solutions and timed Exam 1 & 2 — across Methods, Specialist, General and Foundation. From zero to hero in VCE.",
  applicationName: SITE_NAME,
  keywords: [
    "ATAR Hero",
    "ATAR",
    "VCE",
    "VCE Maths",
    "VCE Mathematical Methods",
    "VCE Specialist Mathematics",
    "VCE General Mathematics",
    "VCE Foundation Mathematics",
    "VCAA past exams",
    "VCE practice",
    "VCE worked solutions",
    "Year 12 Maths",
    "VCE revision",
    "Methods Exam 1",
    "Methods Exam 2",
    "Specialist Exam 1",
    "Specialist Exam 2",
    "Victorian Certificate of Education",
    "ATAR score",
  ],
  authors: [{ name: SITE_NAME }],
  creator: SITE_NAME,
  publisher: SITE_NAME,
  formatDetection: { email: false, address: false, telephone: false },
  // No site-wide canonical: a root `alternates.canonical: "/"` is inherited
  // by every page that doesn't set its own, declaring it a duplicate of the
  // homepage (that's how /try ended up canonicalised to "/"). The homepage
  // sets "/" itself in app/page.tsx.
  manifest: "/site.webmanifest",
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "any" },
      { url: "/favicon-16x16.png", type: "image/png", sizes: "16x16" },
      { url: "/favicon-32x32.png", type: "image/png", sizes: "32x32" },
    ],
    apple: [
      { url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" },
    ],
  },
  openGraph: {
    type: "website",
    locale: "en_AU",
    url: SITE_URL,
    siteName: SITE_NAME,
    title: "ATAR Hero — From Zero to Hero in VCE",
    description:
      "Master all 4 VCE maths subjects — Methods, Specialist, Foundation and General — with VCAA past exam questions, worked solutions and practice exams. Built for Year 12 students in Victoria.",
    images: [
      {
        url: "/og-image.png",
        width: 1200,
        height: 630,
        alt: "ATAR Hero — From zero to hero in VCE",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "ATAR Hero — VCAA Past Exams & Worked Solutions",
    description:
      "All 4 VCE maths subjects. VCAA past exams, worked solutions and timed practice for Year 12. From zero to hero.",
    images: ["/og-image.png"],
  },
  // Preview directives only. index/follow are the default, and stating them
  // here leaked into the 404 page next to Next's own `noindex` (two
  // conflicting robots tags). Pages that must not be indexed set their own.
  robots: {
    "max-image-preview": "large",
    "max-snippet": -1,
    "max-video-preview": -1,
  },
  category: "education",
};

const jsonLd = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "EducationalOrganization",
      "@id": `${SITE_URL}/#organization`,
      name: SITE_NAME,
      url: SITE_URL,
      // The square brand mark, not the 1200x630 social card.
      logo: `${SITE_URL}/logo-light.png`,
      description:
        "ATAR Hero — go from zero to hero in VCE. VCE Maths revision platform covering Methods, Specialist, Foundation and General, with VCAA past exam questions, worked solutions and practice exams for Year 12 students in Victoria, Australia.",
      areaServed: { "@type": "Country", name: "Australia" },
      audience: {
        "@type": "EducationalAudience",
        educationalRole: "student",
      },
      contactPoint: {
        "@type": "ContactPoint",
        contactType: "customer support",
        email: "support@atarhero.com.au",
        areaServed: "AU",
        availableLanguage: "en-AU",
      },
    },
    {
      "@type": "WebSite",
      "@id": `${SITE_URL}/#website`,
      url: SITE_URL,
      name: SITE_NAME,
      description:
        "ATAR Hero — past VCAA exams across all 4 VCE maths subjects, worked solutions and timed practice for Year 12 students in Victoria. From zero to hero.",
      publisher: { "@id": `${SITE_URL}/#organization` },
      inLanguage: "en-AU",
    },
  ],
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en-AU" suppressHydrationWarning>
      <head>
        {/* Preconnect to Supabase for faster auth + API calls */}
        <link rel="preconnect" href="https://seouzwjvrptwpvhubxui.supabase.co" />
        <link rel="dns-prefetch" href="https://seouzwjvrptwpvhubxui.supabase.co" />
        {/* Inline script to prevent flash of wrong theme */}
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var t=localStorage.getItem("theme");if(t==="dark"||(t!=="light"&&matchMedia("(prefers-color-scheme:dark)").matches))document.documentElement.classList.add("dark")}catch(e){}})()`,
          }}
        />
        {/* Structured data: EducationalOrganization + WebSite. The Course graph
            lives on the homepage only (lib/structured-data.ts): a worked
            solution or question page is not a course. */}
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
      </head>
      <body className={inter.className}>
        <ThemeProvider>
          <ErrorReporter />
          <PageViewTracker />
          <ActivityTracker />
          {children}
        </ThemeProvider>
        <Analytics />
        <SpeedInsights />
        {/* Google Analytics 4 — production only, so localhost + preview deploys stay out of the data. */}
        {process.env.VERCEL_ENV === "production" && <GoogleAnalyticsGate gaId={GA_ID} />}
        {/* OpenAI Ads pixel — production only, same token-page rule as GA. */}
        {process.env.VERCEL_ENV === "production" && <OpenAIPixelGate />}
      </body>
    </html>
  );
}
