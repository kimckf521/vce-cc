import type { Metadata } from "next";
import Link from "next/link";
import { Check, Sparkles, Tag } from "lucide-react";
import MarketingNav from "@/components/MarketingNav";
import MarketingFooter from "@/components/MarketingFooter";
import CheckoutButton from "@/components/CheckoutButton";
import { createClient } from "@/lib/supabase/server";
import { prisma } from "@/lib/prisma";
import { SITE_URL } from "@/lib/site";
import { socialMeta } from "@/lib/social-meta";

export const metadata: Metadata = {
  title: "Pricing — Free & VCE Maths Plans",
  description:
    "Free includes one preview topic per subject and every VCAA past paper. VCE Maths ($9.99/month AUD) unlocks all four VCE maths subjects — Methods, Specialist, Foundation and General — with Exam 2 simulations and full progress tracking.",
  alternates: { canonical: "/pricing" },
  ...socialMeta({
    title: "ATAR Hero Pricing — Free & VCE Maths Plans",
    description:
      "Free: preview topics + every VCAA past paper. VCE Maths ($9.99/mo AUD): all 4 VCE maths subjects + Exam 2 simulations + progress tracking.",
    url: "/pricing",
    type: "website",
  }),
};

type Plan = {
  name: string;
  price: string;
  period: string;
  description: string;
  cta: string;
  href?: string;
  checkout?: boolean;
  highlighted: boolean;
  features: string[];
};

const plans: Plan[] = [
  {
    name: "Free",
    price: "$0",
    period: "forever",
    description: "Preview a topic in every maths subject + every VCAA past paper — no credit card needed.",
    cta: "Get started",
    href: "/signup",
    highlighted: false,
    features: [
      "One free preview topic in each of the 4 maths subjects",
      "Mark and bookmark questions in your free preview topic",
      "Every VCAA past paper from 2016 — Methods, Specialist, Foundation, General",
      "Timed Exam 1 practice — unlimited",
      "Works on phone, tablet and laptop",
      "Dark mode",
    ],
  },
  {
    name: "VCE Maths",
    price: "$9.99",
    period: "/month",
    description: "Full access to all 4 VCE maths subjects — Methods, Specialist, Foundation and General. One subscription unlocks the lot.",
    cta: "Unlock VCE Maths",
    checkout: true,
    highlighted: true,
    features: [
      "Everything in Free, plus:",
      "All 4 maths subjects: Methods, Specialist, Foundation and General",
      "Every topic, every subject — worked solutions for the lot",
      "Exam 2A, Exam 2B and full Exam 2 simulations under VCAA timing",
      "Mark questions correct or incorrect in every topic",
      "Bookmark questions from any topic to revisit later",
      "Performance history across all your subjects",
      "Cancel anytime from your profile",
      "7-day money-back guarantee",
    ],
  },
];

const faqs = [
  {
    q: "What's included in the free plan?",
    a: "Free gets you one preview topic in each of the 4 VCE maths subjects, every VCAA past paper from 2016 onwards with worked solutions, and unlimited timed Exam 1 practice. You can also mark and bookmark questions in your free preview topic. VCE Maths unlocks every topic in all 4 subjects, Exam 2 practice modes, marking and bookmarking on every topic, and your performance history.",
  },
  {
    q: "Which subjects does VCE Maths cover?",
    a: "All 4 VCE maths studies: Mathematical Methods, Specialist Mathematics, Foundation Mathematics and General Mathematics. One $9.99/month subscription unlocks the lot.",
  },
  {
    q: "Can I cancel at any time?",
    a: "Yes — cancel any time from Profile → Billing. You'll keep access until the end of your current billing period.",
  },
  {
    q: "Do you offer refunds?",
    a: "New subscribers get a 7-day money-back guarantee: if VCE Maths isn't right for you, email us within 7 days of your first payment for a full refund (first subscription only). After that we don't generally refund partial months, since you can cancel anytime — but contact us if you were charged in error.",
  },
  {
    q: "What about VCE Sciences, English and other subjects?",
    a: "We're focused on maths first. Sciences, English and other VCE subjects are on the roadmap and will be added as separate subject groups when their content is ready.",
  },
  {
    q: "Will other Australian curricula be supported?",
    a: "Yes — HSC, QCE, WACE and other state curricula are coming. The platform is built to scale across every Australian curriculum.",
  },
  {
    q: "Is this affiliated with VCAA?",
    a: "No. ATAR Hero is an independent revision platform. Past exam content is sourced from publicly available VCAA materials.",
  },
];

const faqJsonLd = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "FAQPage",
      mainEntity: faqs.map((f) => ({
        "@type": "Question",
        name: f.q,
        acceptedAnswer: {
          "@type": "Answer",
          text: f.a,
        },
      })),
    },
    {
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Home", item: `${SITE_URL}/` },
        { "@type": "ListItem", position: 2, name: "Pricing", item: `${SITE_URL}/pricing` },
      ],
    },
  ],
};

export default async function PricingPage() {
  // Check if the logged-in user was referred — show discount banner if so
  let isReferred = false;
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (user) {
      const dbUser = await prisma.user.findUnique({
        where: { id: user.id },
        select: { referredByCode: true },
      });
      isReferred = Boolean(dbUser?.referredByCode);
    }
  } catch {
    // Not logged in or DB error — no banner
  }

  return (
    <div className="min-h-screen bg-white dark:bg-gray-900">
      {/* FAQPage structured data — surfaces FAQs as rich results in Google */}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd) }}
      />
      <MarketingNav active="pricing" />

      {/* Hero */}
      <section className="py-20 lg:py-28 px-5 sm:px-8 lg:px-12 text-center bg-gradient-to-b from-brand-50 to-white dark:from-gray-950 dark:to-gray-900">
        <div className="max-w-3xl mx-auto">
          <span className="inline-block rounded-full bg-brand-100 dark:bg-brand-900 px-4 py-1.5 text-sm lg:text-base font-medium text-brand-700 dark:text-brand-400 mb-6">
            Simple, transparent pricing
          </span>
          <h1 className="text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight text-gray-900 dark:text-gray-100 leading-tight">
            Choose the plan that fits you
          </h1>
          <p className="mt-5 lg:mt-6 text-lg lg:text-xl text-gray-500 dark:text-gray-400 leading-relaxed max-w-2xl mx-auto">
            Start free with a preview topic in each of the 4 VCE maths subjects and every VCAA past paper. Upgrade when you&apos;re ready to unlock the lot.
          </p>
          <p className="mt-3 text-sm text-gray-400 dark:text-gray-500">
            All prices in AUD · Cancel anytime · 7-day money-back guarantee.
          </p>
        </div>
      </section>

      {/* Pricing cards */}
      <section className="py-12 lg:py-16 px-5 sm:px-8 lg:px-12">
        <div className="max-w-5xl mx-auto">
          {isReferred && (
            <div className="mb-6 lg:mb-8 rounded-2xl bg-emerald-50 dark:bg-emerald-950 border border-emerald-200 dark:border-emerald-800 px-5 py-4 flex items-center gap-3">
              <Tag className="h-5 w-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <p className="text-sm lg:text-base text-emerald-700 dark:text-emerald-400">
                <strong>Referral discount applied!</strong> You&apos;ll get 50% off your first month — pay just <strong>$4.99</strong> instead of $9.99.
              </p>
            </div>
          )}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 lg:gap-8">
            {plans.map((plan) => (
              <div
                key={plan.name}
                className={`relative rounded-2xl border p-6 lg:p-8 transition-all ${
                  plan.highlighted
                    ? "border-brand-300 dark:border-brand-600 bg-white dark:bg-gray-900 shadow-xl ring-1 ring-brand-200 dark:ring-brand-800"
                    : "border-gray-100 dark:border-gray-800 bg-white dark:bg-gray-900 shadow-sm"
                }`}
              >
                {plan.highlighted && (
                  <div className="absolute -top-3 left-1/2 -translate-x-1/2">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-600 px-3 py-1 text-xs font-semibold text-white shadow-sm">
                      <Sparkles className="h-3 w-3" />
                      Most popular
                    </span>
                  </div>
                )}

                <div className="mb-5">
                  <h3 className="text-xl lg:text-2xl font-bold text-gray-900 dark:text-gray-100">
                    {plan.name}
                  </h3>
                  <p className="mt-2 text-sm lg:text-base text-gray-500 dark:text-gray-400 leading-relaxed">
                    {plan.description}
                  </p>
                </div>

                <div className="mb-6 flex items-baseline gap-1">
                  {isReferred && plan.name === "VCE Maths" ? (
                    <>
                      <span className="text-2xl lg:text-3xl font-bold text-gray-400 dark:text-gray-500 line-through mr-2">
                        $9.99
                      </span>
                      <span className="text-4xl lg:text-5xl font-extrabold text-emerald-600 dark:text-emerald-400">
                        $4.99
                      </span>
                      <span className="text-sm lg:text-base text-gray-500 dark:text-gray-400">
                        /1st month
                      </span>
                      <span className="text-xs text-gray-400 dark:text-gray-500 ml-1">AUD</span>
                    </>
                  ) : (
                    <>
                      <span className="text-4xl lg:text-5xl font-extrabold text-gray-900 dark:text-gray-100">
                        {plan.price}
                      </span>
                      <span className="text-sm lg:text-base text-gray-500 dark:text-gray-400">
                        {plan.period}
                      </span>
                      {plan.name === "VCE Maths" && (
                        <span className="text-xs text-gray-400 dark:text-gray-500 ml-1">AUD</span>
                      )}
                    </>
                  )}
                </div>

                {plan.checkout ? (
                  <CheckoutButton
                    className={`block w-full rounded-xl px-5 py-3 text-center text-sm lg:text-base font-semibold transition-colors ${
                      plan.highlighted
                        ? "bg-brand-600 text-white hover:bg-brand-700"
                        : "border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-300 hover:border-brand-300 hover:text-brand-600 dark:hover:text-brand-400"
                    }`}
                  >
                    {plan.cta}
                  </CheckoutButton>
                ) : (
                  <Link
                    href={plan.href ?? "#"}
                    className={`block w-full rounded-xl px-5 py-3 text-center text-sm lg:text-base font-semibold transition-colors ${
                      plan.highlighted
                        ? "bg-brand-600 text-white hover:bg-brand-700"
                        : "border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-300 hover:border-brand-300 hover:text-brand-600 dark:hover:text-brand-400"
                    }`}
                  >
                    {plan.cta}
                  </Link>
                )}

                <ul className="mt-6 space-y-3">
                  {plan.features.map((feature) => (
                    <li key={feature} className="flex items-start gap-3">
                      <span className={`flex-shrink-0 mt-0.5 rounded-full p-0.5 ${
                        plan.highlighted
                          ? "bg-brand-100 dark:bg-brand-900"
                          : "bg-gray-100 dark:bg-gray-800"
                      }`}>
                        <Check className={`h-3.5 w-3.5 ${
                          plan.highlighted
                            ? "text-brand-600 dark:text-brand-400"
                            : "text-gray-500 dark:text-gray-400"
                        }`} />
                      </span>
                      <span className="text-sm lg:text-base text-gray-600 dark:text-gray-300 leading-relaxed">
                        {feature}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>

          {/* Premium teaser */}
          <div className="mt-8 lg:mt-10 rounded-2xl border border-dashed border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800/50 p-6 lg:p-8 text-center">
            <p className="text-sm lg:text-base font-semibold text-gray-700 dark:text-gray-300">
              More plans coming soon
            </p>
            <p className="mt-1.5 text-sm text-gray-500 dark:text-gray-400">
              We&apos;re working on a Premium tier with video solutions and more subjects. Stay tuned.
            </p>
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section className="py-16 lg:py-24 px-5 sm:px-8 lg:px-12 bg-gray-50 dark:bg-gray-800">
        <div className="max-w-3xl mx-auto">
          <h2 className="text-2xl lg:text-3xl font-bold text-gray-900 dark:text-gray-100 mb-10 lg:mb-12 text-center">
            Frequently asked questions
          </h2>
          <div className="space-y-6 lg:space-y-8">
            {faqs.map((faq) => (
              <div key={faq.q}>
                <h3 className="font-semibold lg:text-lg text-gray-900 dark:text-gray-100">
                  {faq.q}
                </h3>
                <p className="mt-2 text-sm lg:text-base text-gray-500 dark:text-gray-400 leading-relaxed">
                  {faq.a}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="py-20 lg:py-28 px-5 sm:px-8 text-center">
        <div className="max-w-2xl mx-auto">
          <h2 className="text-3xl lg:text-4xl font-bold text-gray-900 dark:text-gray-100">
            Ready to start practising?
          </h2>
          <p className="mt-4 lg:mt-6 text-base lg:text-xl text-gray-500 dark:text-gray-400">
            Create a free account in seconds. No credit card required.
          </p>
          <Link
            href="/signup"
            className="mt-8 lg:mt-10 inline-block rounded-2xl bg-brand-600 px-8 lg:px-12 py-4 lg:py-5 text-base lg:text-lg font-semibold text-white hover:bg-brand-700 transition-colors"
          >
            Create free account
          </Link>
        </div>
      </section>

      <MarketingFooter />
    </div>
  );
}
