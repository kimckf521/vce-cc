import { SITE_URL } from "@/lib/site";

/**
 * Course graph for the VCE Maths offering. Rendered on the homepage only
 * (app/page.tsx). It used to sit in the root layout and so ship on every exam
 * and question page, where a single worked solution was mislabelled as a
 * course (SEO audit 2026-12-03). Google retired Course rich results in 2025,
 * so this is entity description only.
 */
export const COURSE_JSONLD = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Course",
      "@id": `${SITE_URL}/#course`,
      name: "VCE Maths Revision",
      description:
        "Year 12 VCE maths preparation across Mathematical Methods, Specialist Mathematics, Foundation Mathematics and General Mathematics — with VCAA past exam questions, step-by-step worked solutions and timed practice exams.",
      provider: { "@id": `${SITE_URL}/#organization` },
      educationalLevel: "Senior Secondary School",
      inLanguage: "en-AU",
      audience: {
        "@type": "EducationalAudience",
        educationalRole: "student",
      },
      offers: [
        {
          "@type": "Offer",
          name: "Free",
          category: "Free",
          price: "0",
          priceCurrency: "AUD",
          availability: "https://schema.org/InStock",
        },
        {
          "@type": "Offer",
          name: "VCE Maths",
          category: "Subscription",
          price: "9.99",
          priceCurrency: "AUD",
          availability: "https://schema.org/InStock",
        },
      ],
      hasCourseInstance: {
        "@type": "CourseInstance",
        courseMode: "online",
        inLanguage: "en-AU",
      },
      hasPart: [
        { "@id": `${SITE_URL}/#course-methods` },
        { "@id": `${SITE_URL}/#course-specialist` },
        { "@id": `${SITE_URL}/#course-general` },
        { "@id": `${SITE_URL}/#course-foundation` },
      ],
    },
    {
      "@type": "Course",
      "@id": `${SITE_URL}/#course-methods`,
      name: "VCE Mathematical Methods",
      alternateName: "VCE Methods",
      description:
        "VCE Mathematical Methods revision: functions, calculus, algebra, probability and statistics. Real VCAA past exam questions, step-by-step worked solutions and timed practice exams for Year 12 students.",
      provider: { "@id": `${SITE_URL}/#organization` },
      educationalLevel: "Senior Secondary School",
      inLanguage: "en-AU",
      isPartOf: { "@id": `${SITE_URL}/#course` },
      url: `${SITE_URL}/methods`,
      audience: {
        "@type": "EducationalAudience",
        educationalRole: "student",
      },
      hasCourseInstance: {
        "@type": "CourseInstance",
        courseMode: "online",
        inLanguage: "en-AU",
      },
    },
    {
      "@type": "Course",
      "@id": `${SITE_URL}/#course-specialist`,
      name: "VCE Specialist Mathematics",
      description:
        "VCE Specialist Mathematics revision: complex numbers, vectors, differential equations, mechanics and discrete maths. Real VCAA past exam questions, worked solutions and timed practice for Year 12.",
      provider: { "@id": `${SITE_URL}/#organization` },
      educationalLevel: "Senior Secondary School",
      inLanguage: "en-AU",
      isPartOf: { "@id": `${SITE_URL}/#course` },
      url: `${SITE_URL}/specialist`,
      audience: {
        "@type": "EducationalAudience",
        educationalRole: "student",
      },
      hasCourseInstance: {
        "@type": "CourseInstance",
        courseMode: "online",
        inLanguage: "en-AU",
      },
    },
    {
      "@type": "Course",
      "@id": `${SITE_URL}/#course-general`,
      name: "VCE General Mathematics",
      description:
        "VCE General Mathematics revision: applied maths across financial, statistical, geometric and algebraic contexts. Real VCAA past exam questions, worked solutions and timed practice for Year 12.",
      provider: { "@id": `${SITE_URL}/#organization` },
      educationalLevel: "Senior Secondary School",
      inLanguage: "en-AU",
      isPartOf: { "@id": `${SITE_URL}/#course` },
      url: `${SITE_URL}/general`,
      audience: {
        "@type": "EducationalAudience",
        educationalRole: "student",
      },
      hasCourseInstance: {
        "@type": "CourseInstance",
        courseMode: "online",
        inLanguage: "en-AU",
      },
    },
    {
      "@type": "Course",
      "@id": `${SITE_URL}/#course-foundation`,
      name: "VCE Foundation Mathematics",
      description:
        "VCE Foundation Mathematics revision: real-world maths for everyday life — financial maths, measurement, statistics and algebra. Worked solutions and timed practice for Year 12 students.",
      provider: { "@id": `${SITE_URL}/#organization` },
      educationalLevel: "Senior Secondary School",
      inLanguage: "en-AU",
      isPartOf: { "@id": `${SITE_URL}/#course` },
      url: `${SITE_URL}/foundation`,
      audience: {
        "@type": "EducationalAudience",
        educationalRole: "student",
      },
      hasCourseInstance: {
        "@type": "CourseInstance",
        courseMode: "online",
        inLanguage: "en-AU",
      },
    },
  ],
};
