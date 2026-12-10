"use client";

import { useState } from "react";
import { Award, BarChart3, Flame, Sparkles, Target } from "lucide-react";
import { type Role } from "@/lib/catalog";
import { workspaceMessages, type Locale } from "@/lib/i18n";
import { learningMetrics, recommendPractice, subjectPerformance, type Activity, type PracticeRecommendation, type Person, sampleLearnerActivity } from "@/lib/school";
import type { Progress } from "@/lib/demo";
import { Card } from "./school-workspace";
import { useDemoStore } from "./use-demo-store";

const onboarding = {
  en: {
    student: ["Open Subjects to explore a chapter and try its quiz.", "Use your daily goal, study planner and targeted practice to decide what to study next."],
    teacher: ["Open Classroom to manage fictional class rosters.", "Publish an assignment or quiz, then switch to the student demo to see what learners receive."],
    parent: ["Open Progress for Aarav’s weekly report and subject performance.", "Check assignment status and use the practice suggestions to discuss next steps."],
    admin: ["Open School directory to manage fictional students, teachers, active classes and subjects.", "Use School life to publish announcements and calendar events."],
  },
  mr: {
    student: ["धडा आणि प्रश्नमंजुषा पाहण्यासाठी विषय उघडा.", "दैनंदिन उद्दिष्ट, अभ्यास नियोजक आणि सुचवलेला सराव वापरा."],
    teacher: ["काल्पनिक वर्गयादीसाठी वर्ग व्यवस्थापन उघडा.", "गृहपाठ किंवा प्रश्नमंजुषा प्रकाशित करून विद्यार्थी डेमोमध्ये ती पहा."],
    parent: ["आरवचा साप्ताहिक अहवाल पाहण्यासाठी प्रगती उघडा.", "गृहपाठाची स्थिती आणि सरावाच्या सूचना पहा."],
    admin: ["काल्पनिक विद्यार्थी, शिक्षक, वर्ग व विषयांसाठी शाळेची निर्देशिका उघडा.", "शालेय उपक्रमातून घोषणा आणि कार्यक्रम प्रकाशित करा."],
  },
  hi: {
    student: ["अध्याय और प्रश्नोत्तरी देखने के लिए विषय खोलें।", "दैनिक लक्ष्य, अध्ययन योजना और सुझाए गए अभ्यास का इस्तेमाल करें।"],
    teacher: ["काल्पनिक कक्षा सूची के लिए कक्षा प्रबंधन खोलें।", "गृहकार्य या प्रश्नोत्तरी प्रकाशित करें और छात्र डेमो में देखें।"],
    parent: ["आरव की साप्ताहिक रिपोर्ट देखने के लिए प्रगति खोलें।", "गृहकार्य की स्थिति और अभ्यास के सुझाव देखें।"],
    admin: ["काल्पनिक छात्र, शिक्षक, कक्षाएँ और विषय प्रबंधित करने के लिए विद्यालय निर्देशिका खोलें।", "विद्यालय गतिविधियों में घोषणाएँ और कार्यक्रम प्रकाशित करें।"],
  },
} satisfies Record<Locale, Record<Role, string[]>>;

export function Onboarding({ role, locale }: { role: Role; locale: Locale }) {
  const [dismissed, setDismissed] = useDemoStore(`onboarding:${role}`, false);
  const [step, setStep] = useState(0);
  const copy = workspaceMessages[locale];
  const steps = onboarding[locale][role];
  if (dismissed) return null;
  return <section className="onboarding" aria-label={copy.onboarding}>
    <div lang={locale}><h2>{copy.onboarding}</h2><p aria-live="polite">{steps[step]}</p></div>
    <div className="onboarding-actions"><button className="button secondary" onClick={() => setDismissed(true)}>Skip tour</button>
      <button className="button primary" lang={locale} onClick={() => step + 1 === steps.length ? setDismissed(true) : setStep(step + 1)}>
        {step + 1 === steps.length ? copy.done : copy.next}
      </button></div>
  </section>;
}

export function DailyLearning({ activity, locale }: { activity: Activity[]; locale: Locale }) {
  const [goal, setGoal] = useDemoStore("daily-goal", 3);
  const { today, streak } = learningMetrics(activity);
  return <div className="insight-grid">
    <Card title={workspaceMessages[locale].daily} icon={<Target size={20} />}>
      <label className="field-label">Activities per day<select value={goal} onChange={event => setGoal(Number(event.target.value))}>
        {[1, 2, 3, 4, 5].map(target => <option key={target}>{target}</option>)}
      </select></label>
      <progress max={goal} value={Math.min(today, goal)} aria-label="Daily learning goal progress" /><p>{today} of {goal} activities today.</p>
    </Card>
    <Card title="Streak and achievements" icon={<Flame size={20} />}>
      <p><strong>{streak} {streak === 1 ? "day" : "days"}</strong> in your learning streak</p>
      <ul className="achievement-list">
        <li><Award size={18} /> {activity.some(event => event.kind === "read") ? "Earned" : "Locked"} · First lesson</li>
        <li><Award size={18} /> {activity.some(event => event.correct) ? "Earned" : "Locked"} · First correct answer</li>
        <li><Award size={18} /> {new Set(activity.map(event => event.date)).size >= 3 ? "Earned" : "Locked"} · Three study days</li>
      </ul>
    </Card>
  </div>;
}

export function Reports({ activity, progress, role, locale, openPractice, learners = [] }: {
  activity: Activity[]; progress: Progress; role: Role; locale: Locale; openPractice: (practice: PracticeRecommendation) => void; learners?: Person[];
}) {
  const [selected, setSelected] = useState("aarav");
  const learner = learners.find(person => person.id === selected);
  const liveDemo = role !== "teacher" || selected === "aarav";
  const reportActivity = liveDemo ? activity : (sampleLearnerActivity[selected] ?? []);
  const { week } = learningMetrics(reportActivity);
  const performance = subjectPerformance(reportActivity);
  const recommendations = recommendPractice(reportActivity, liveDemo ? progress : {});
  const copy = workspaceMessages[locale];
  return <div className="workspace-stack">
    {role !== "student" && <Card title={role === "teacher" ? `Learner performance · ${learner?.name ?? "Aarav Patil"}` : copy.weekly} icon={<BarChart3 size={20} />}>
      {role === "teacher" && <label className="field-label">Learner<select value={selected} onChange={event => setSelected(event.target.value)}>{learners.map(person =>
        <option key={person.id} value={person.id}>{person.name} · Class {person.grade}</option>
      )}</select></label>}
      <p>Last 7 days · {week.filter(event => event.kind === "read").length} lessons read · {week.filter(event => event.kind === "quiz").length} quiz attempts · {week.filter(event => event.correct).length} correct answers.</p>
      {role === "teacher" && <p>{liveDemo ? "Activity from the interactive fictional learner in this browser." : "Fictional sample activity. Newly added profiles begin with no activity."}</p>}
    </Card>}
    <Card title="Subject performance" icon={<BarChart3 size={20} />}>
      <ul className="performance-list">{performance.map(({ subject, attempts, correct }) => {
        const rate = attempts ? Math.round(correct / attempts * 100) : 0;
        return <li key={subject}><div className="list-heading"><strong>{subject}</strong><span>{attempts ? `${correct}/${attempts} correct · ${rate}%` : "No tracked attempts"}</span></div>
          <meter min={0} max={100} value={rate} aria-label={`${subject} quiz accuracy`} /></li>;
      })}</ul>
    </Card>
    <Card title={role === "teacher" ? "Weak-topic report" : copy.recommended} icon={<Sparkles size={20} />}>
      {recommendations.length ? <ul className="record-list">{recommendations.map(item => <li key={`${item.grade}:${item.subject}:${item.topic}`}>
        <div><strong>{item.title}</strong><small>Class {item.grade} · {item.subject} · {item.misses} recent {item.misses === 1 ? "miss" : "misses"}</small></div>
        {role !== "parent" && <button className="button secondary" onClick={() => openPractice(item)}>{role === "student" ? "Start targeted practice" : "Preview targeted practice"}</button>}
      </li>)}</ul> : <p>{role === "parent" ? "Encourage Aarav to try a short quiz. Suggestions appear when an answer shows a topic needs review." : "Try a sample quiz to get a recommendation based on your answers."}</p>}
    </Card>
  </div>;
}
