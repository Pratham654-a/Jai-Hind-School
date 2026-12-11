import type { Metadata } from "next";
import { Landing } from "@/components/landing";

const title = "Jai Hind Learning – Built by Pratham Patil";
const description = "Explore original sample lessons, worked examples and study tools for Maharashtra State Board learners in Classes 5–12. Built by Pratham Patil.";

export const metadata: Metadata = {
  title: { absolute: title },
  description,
  alternates: { canonical: "/" },
  openGraph: {
    type: "website",
    url: "/",
    siteName: "Jai Hind Learning",
    title,
    description,
    locale: "en_IN",
  },
  twitter: { card: "summary", title, description },
};

export default function Home() {
  const structuredData = {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: "Jai Hind Learning",
    url: "https://jai-hind-learning.vercel.app/",
    description,
    creator: { "@type": "Person", name: "Pratham Patil" },
  };
  return <>
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData).replace(/</g, "\\u003c") }} />
    <Landing />
  </>;
}
