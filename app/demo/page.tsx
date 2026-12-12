"use client";

import Link from "next/link";
import { ArrowLeft, ArrowRight, GraduationCap, Presentation, HeartHandshake, Users } from "lucide-react";
import { ThemeSwitch, useTheme } from "@/components/preferences";
import { useDemoStore } from "@/components/use-demo-store";
import { messages, type Locale } from "@/lib/i18n";
import { Brand, LanguagePicker } from "@/components/ui";
import { profiles } from "@/lib/demo";

const choices = [
  { role: "student", icon: GraduationCap, description: "Explore sample chapters, take quizzes, and plan your study time." },
  { role: "teacher", icon: Presentation, description: "See fictional class activity, explore lessons, and preview quiz content." },
  { role: "parent", icon: HeartHandshake, description: "Follow a fictional learner’s progress and see their study goals." },
  { role: "admin", icon: Users, description: "Manage the fictional school directory, classes and subjects." },
] as const;

export default function Demo() {
  const [theme, setTheme] = useTheme();
  const [locale, setLocale] = useDemoStore<Locale>("locale", "en");
  return <div className="theme-surface" data-theme={theme}><header className="site-header"><div className="page-width topbar"><Brand /><div className="header-actions" lang={locale}><LanguagePicker locale={locale} onChange={setLocale} /><ThemeSwitch theme={theme} onChange={setTheme} locale={locale} /><Link className="text-link" href="/"><ArrowLeft size={17} /> {messages[locale].home}</Link></div></div></header>
    <main id="main" className="page-width demo-page">
      <p className="eyebrow">JAI HIND LEARNING DEMO</p><h1>Choose a demo profile</h1><p>Explore with fictional data. No email or password required.</p>
      <Link href="/sign-in" className="text-link">Sign in to a school account <ArrowRight size={16} /></Link>
      <div className="demo-grid">{choices.map(({ role, icon: Icon, description }, index) => <article className="panel demo-card" key={role}>
        <span className={`subject-icon tone-${index}`}><Icon size={25} /></span>
        <h2 className="capitalize">{role === "admin" ? "Administrator" : role}</h2><strong>{profiles[role].name}</strong><p>{description}</p>
        <Link className="button primary" href={`/dashboard/${role}`}>Continue as {role} <ArrowRight size={16} /></Link>
      </article>)}</div>
    <div className="tab-row"><Link className="button primary" href="/demo/messenger">School Messenger</Link><Link className="button secondary" href="/demo/community">Open school community demo</Link><Link className="button secondary" href="/demo/secretary">Open Classroom Secretary demo</Link></div>
    </main></div>;
}
