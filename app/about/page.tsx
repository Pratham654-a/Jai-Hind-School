import type { Metadata } from "next";
import Link from "next/link";
import { Brand } from "@/components/ui";

export const metadata: Metadata = {
  title: "About the Developer",
  description: "Meet Pratham Patil, the creator and developer of Jai Hind Learning, a student-led educational initiative.",
  alternates: { canonical: "/about" },
};

export default function AboutPage() {
  return <div className="theme-surface">
    <header className="site-header"><div className="page-width topbar"><Brand /><Link className="button secondary" href="/">Home</Link></div></header>
    <main id="main" className="page-width demo-page about-page">
      <p className="eyebrow">JAI HIND LEARNING</p>
      <h1>About the developer</h1>
      <section className="panel workspace-card about-card">
        <p className="developer-credit">Created and developed by <strong>Pratham Patil</strong></p>
        <h2>A student-led educational initiative</h2>
        <p>Jai Hind Learning is a student-led educational initiative built to make independent study more approachable for Maharashtra State Board learners in Classes 5–12.</p>
        <p>Its objectives are to offer original sample lessons, worked examples, practice activities, and study tools that learners can explore at their own pace, with selected English, Hindi, and Marathi support.</p>
        <p>The curriculum samples are representative, incomplete, and not verified against the official syllabus. This independent project is not presented as endorsed or approved by Jai Hind School or any education board.</p>
        <h2>Development acknowledgement</h2>
        <p>AI tools assisted with parts of the development. The project documentation records that assistance and the related verification; the built-in study and drafting features do not require a paid AI service.</p>
      </section>
    </main>
  </div>;
}
