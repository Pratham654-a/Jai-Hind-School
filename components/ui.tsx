import Link from "next/link";
import { ArrowUpRight, Atom, BookOpen, Calculator, Globe2, Landmark, Languages, LibraryBig } from "lucide-react";
import { languages, type Locale } from "@/lib/i18n";
import { subjects } from "@/lib/catalog";

export const subjectIcons = { Mathematics: Calculator, Science: Atom, English: BookOpen, "Social Studies": Landmark };
export const subjectDescriptions = {
  Mathematics: "Numbers, patterns & problem-solving.",
  Science: "Discover how the world works.",
  English: "Read, write & express yourself.",
  "Social Studies": "Explore people, places & history.",
};

export function Brand() {
  return <Link className="brand" href="/" aria-label="Jai Hind Learning home">
    <span className="brand-icon"><LibraryBig size={21} aria-hidden="true" /></span>
    <span>Jai Hind <b>Learning</b></span>
  </Link>;
}

export function LanguagePicker({ locale, onChange }: { locale: Locale; onChange: (value: Locale) => void }) {
  return <label className="language"><Languages size={17} aria-hidden="true" /><span className="sr-only">Interface language</span>
    <select value={locale} onChange={event => onChange(event.target.value as Locale)}>
      {Object.entries(languages).map(([code, label]) => <option key={code} value={code} lang={code}>{label}</option>)}
    </select>
  </label>;
}

export function SubjectCards({ urls }: { urls: (subject: typeof subjects[number]) => string }) {
  return <div className="subject-grid">{subjects.map((subject, index) => {
    const Icon = subjectIcons[subject];
    return <Link href={urls(subject)} className="subject-card" key={subject}>
      <span className={`subject-icon tone-${index}`}><Icon size={24} aria-hidden="true" /></span>
      <ArrowUpRight className="subject-arrow" size={18} aria-hidden="true" />
      <h3>{subject}</h3><p>{subjectDescriptions[subject]}</p>
    </Link>;
  })}</div>;
}

export function BoardBadge() {
  return <span className="board-badge"><Globe2 size={14} aria-hidden="true" /> MAHARASHTRA STATE BOARD</span>;
}
