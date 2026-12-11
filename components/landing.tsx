"use client";

import Link from "next/link";
import Image from "next/image";
import { ArrowRight, ArrowUpRight, BookOpen, CalendarDays, ChartNoAxesCombined, Check, GraduationCap, Play, Sparkles, Users } from "lucide-react";
import { BoardBadge, Brand, LanguagePicker, SubjectCards } from "./ui";
import { ThemeSwitch, useTheme } from "./preferences";
import { useDemoStore } from "./use-demo-store";
import { messages, type Locale } from "@/lib/i18n";
import { grades } from "@/lib/catalog";

const landingCopy = {
  en: { intro: "Build confidence, one chapter at a time. A friendly learning space for Maharashtra State Board students in Classes 5–12.", start: "Start learning", demo: "Explore demo", install: "Install the app" },
  mr: { intro: "एका वेळी एक धडा शिकत आत्मविश्वास वाढवा. महाराष्ट्र राज्य मंडळाच्या इयत्ता ५ ते १२ च्या विद्यार्थ्यांसाठी अभ्यासाची जागा.", start: "अभ्यास सुरू करा", demo: "डेमो पाहा", install: "अॅप स्थापित करा" },
  hi: { intro: "एक-एक अध्याय के साथ आत्मविश्वास बढ़ाएँ। महाराष्ट्र राज्य बोर्ड की कक्षा ५ से १२ के विद्यार्थियों के लिए अध्ययन मंच।", start: "पढ़ाई शुरू करें", demo: "डेमो देखें", install: "ऐप इंस्टॉल करें" },
} satisfies Record<Locale, Record<string, string>>;

export function Landing() {
  const [locale, setLocale] = useDemoStore<Locale>("locale", "en");
  const [theme, setTheme] = useTheme();
  const copy = messages[locale];
  return <div className="theme-surface" data-theme={theme}>
    <header className="site-header">
      <div className="page-width topbar landing-topbar">
        <Brand />
        <nav aria-label="Main navigation" lang={locale}>
          <Link href="/" aria-current="page">{copy.home}</Link><a href="#subjects">{copy.subjects}</a><a href="#why">{copy.why}</a>
        </nav>
        <div className="header-actions" lang={locale}><LanguagePicker locale={locale} onChange={setLocale} /><ThemeSwitch theme={theme} onChange={setTheme} locale={locale} /><Link className="button primary header-login" href="/demo">{copy.login}<ArrowUpRight size={16} /></Link></div>
      </div>
    </header>
    <main id="main" className="page-width">
      <section className="hero" aria-labelledby="hero-title">
        <div className="hero-copy">
          <BoardBadge />
          <h1 id="hero-title">Learn at your<br className="hero-break" /> own <em>pace.</em></h1>
          <p className="developer-credit">Built by <Link href="/about">Pratham Patil</Link></p>
          <p lang={locale}>{landingCopy[locale].intro}</p>
          <div className="hero-actions">
            <Link className="button primary" href="/dashboard/student">{landingCopy[locale].start} <ArrowRight size={18} /></Link>
            <Link className="button secondary" href="/demo"><Play size={16} /> {landingCopy[locale].demo}</Link>
          </div>
          <span className="hero-note"><Check size={16} aria-hidden="true" /> Free demo · No account needed</span>
        </div>
        <div className="hero-art">
          <Image src="/school-study.webp" alt="A student reads at a desk surrounded by books, a lamp and a plant" fill sizes="(max-width: 760px) 100vw, 560px" preload />
          <div className="hero-tag"><span><GraduationCap size={23} /></span><div><strong>Classes 5–12</strong><small>Lessons, quizzes and study goals</small></div></div>
        </div>
      </section>
      <section className="classes" aria-labelledby="classes-title">
        <div className="classes-heading"><GraduationCap size={23} aria-hidden="true" /><h2 id="classes-title">Pick your class</h2></div>
        <div className="grade-list">{grades.map(grade => <Link key={grade} href={`/dashboard/student?grade=${grade}&view=subjects`}>Class {grade}</Link>)}</div>
      </section>
      <section id="subjects" className="section">
        <p className="eyebrow">FIND YOUR NEXT LESSON</p>
        <div className="section-heading"><div><h2>Explore subjects</h2><p>Start with a subject you love or try something new.</p></div><Link className="text-link" href="/dashboard/student?view=subjects">View subjects <ArrowRight size={17} /></Link></div>
        <SubjectCards urls={subject => `/dashboard/student?view=subjects&subject=${encodeURIComponent(subject)}`} />
      </section>
      <section id="why" className="section">
        <p className="eyebrow">YOUR LEARNING SPACE</p><div className="section-heading"><div><h2>Make every study session count</h2></div></div>
        <div className="feature-grid">
          {[
            { icon: BookOpen, title: "Short lessons and quizzes", text: "Read an example, check your understanding, and try again with feedback." },
            { icon: Sparkles, title: "AI tutor demo", text: "Ask a question or request a hint when you get stuck." },
            { icon: CalendarDays, title: "Study planner", text: "Give each study goal a date, then check it off when you finish." },
            { icon: ChartNoAxesCombined, title: "Learning progress", text: "See which chapters you’ve read and where you’ve answered correctly." },
          ].map(({ icon: Icon, title, text }) => <article className="panel feature" key={title}><Icon size={23} /><h3>{title}</h3><p>{text}</p></article>)}
        </div>
      </section>
      <section className="community"><Users size={30} aria-hidden="true" /><div><h2>One school, four perspectives</h2><p>Explore the student, teacher, parent and administrator workspaces with fictional data.</p></div><Link href="/demo" className="button primary">Try a demo role <ArrowRight size={17} /></Link></section>
    </main>
    <footer className="site-footer"><div className="page-width"><Brand /><p>Learning platform demo · Fictional profiles and sample lessons</p><p className="footer-credit">Built by <Link href="/about">Pratham Patil</Link></p><Link className="text-link" href="/about">About the developer</Link><Link className="text-link" href="/install" lang={locale}>{landingCopy[locale].install}</Link></div></footer>
  </div>;
}
