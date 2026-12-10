import Link from "next/link";
import { ArrowLeft, ArrowRight, GraduationCap, Presentation, HeartHandshake } from "lucide-react";
import { Brand } from "@/components/ui";
import { profiles } from "@/lib/demo";

const choices = [
  { role: "student", icon: GraduationCap, description: "Explore sample chapters, take quizzes, and plan your study time." },
  { role: "teacher", icon: Presentation, description: "See fictional class activity, explore lessons, and preview quiz content." },
  { role: "parent", icon: HeartHandshake, description: "Follow a fictional learner’s progress and see their study goals." },
] as const;

export default function Demo() {
  return <><header className="site-header"><div className="page-width topbar"><Brand /><Link className="text-link" href="/"><ArrowLeft size={17} /> Home</Link></div></header>
    <main id="main" className="page-width demo-page">
      <p className="eyebrow">JAI HIND LEARNING DEMO</p><h1>Choose a demo profile</h1><p>Explore with fictional data. No email or password required.</p>
      <div className="demo-grid">{choices.map(({ role, icon: Icon, description }, index) => <article className="panel demo-card" key={role}>
        <span className={`subject-icon tone-${index}`}><Icon size={25} /></span>
        <h2 className="capitalize">{role}</h2><strong>{profiles[role].name}</strong><p>{description}</p>
        <Link className="button primary" href={`/dashboard/${role}`}>Continue as {role} <ArrowRight size={16} /></Link>
      </article>)}</div>
    </main></>;
}
