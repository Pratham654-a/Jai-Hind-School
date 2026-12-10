import Link from "next/link";
import { Brand } from "@/components/ui";
import { SecretaryWorkspace } from "@/components/secretary-workspace";
import { emptyWorkspace, indiaDate } from "@/lib/secretary-workspace";

export default function SecretaryDemoPage() {
  const date = indiaDate();
  return <div className="theme-surface"><header className="site-header"><div className="page-width topbar">
    <Brand /><Link className="button secondary" href="/demo">Demo roles</Link>
  </div></header><main id="main" className="page-width demo-page">
    <SecretaryWorkspace role="teacher" demo workspace={{ ...emptyWorkspace, gaps: [
      { grade: 8, stream: "General", subject: "Mathematics", lesson_id: "8:General:Mathematics:0", attempts: 3, missed: 2 },
    ] }} contexts={[{ id: "demo-room", name: "Division A", grade: 8, scopes: [
      { id: "", label: "General", stream: "General", subjects: ["Mathematics", "Science", "English", "Social Studies"] },
    ] }]} learners={[{ id: "learner-demo", name: "Mira Demo", room: "demo-room" }]}
    channels={[{ id: "demo-group", name: "Division A", kind: "division", staffOnly: false, moderator: true, canPost: true, unread: 0 }]}
    calendar={[{ id: "demo-event", date, title: "Fictional revision session", kind: "reminder", channel: "Division A" }]} />
  </main></div>;
}
