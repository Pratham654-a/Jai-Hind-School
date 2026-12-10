import Link from "next/link";
import { redirect } from "next/navigation";
import { Brand } from "@/components/ui";
import { SecretaryWorkspace } from "@/components/secretary-workspace";
import { getSchoolIdentity } from "@/lib/school-auth";
import type { AcademicSubject, Stream } from "@/lib/academic";
import { subjects, type Grade } from "@/lib/catalog";
import type { CommunityGroup } from "@/lib/community";
import { emptyWorkspace } from "@/lib/secretary-workspace";

type Offering = { id: string; label: string; grade: Grade; stream: Stream; academic_year: string };
type Membership = { classroom_id: string; profile_id: string; role: string };

export default async function SecretaryPage() {
  const identity = await getSchoolIdentity();
  if (identity.status !== "authenticated") redirect("/sign-in");
  const { client, profile } = identity;
  if (profile.role === "admin") redirect("/school");
  const teacher = profile.role === "teacher";
  const [workspace, rooms, members, people, offerings, teaching, groups, calendar] = await Promise.all([
    client.rpc("secretary_workspace"),
    teacher ? client.from("classrooms").select("id,name,grade").limit(100).returns<{ id: string; name: string; grade: Grade }[]>() : null,
    teacher ? client.from("classroom_members").select("classroom_id,profile_id,role").limit(500).returns<Membership[]>() : null,
    teacher ? client.from("school_profiles").select("id,display_name").eq("role","student").limit(500) : null,
    teacher ? client.from("academic_combinations").select("id,label,grade,stream,academic_year").limit(200).returns<Offering[]>() : null,
    teacher ? client.from("academic_teaching").select("combination_id,subject").eq("teacher_id",profile.id).limit(400).returns<{ combination_id: string; subject: AcademicSubject }[]>() : null,
    teacher ? client.rpc("community_groups") : null,
    teacher ? client.rpc("community_calendar") : null,
  ]);
  const roster = members?.data ?? [];
  const contexts = (rooms?.data ?? []).filter(room => roster.some(m => m.classroom_id === room.id && m.profile_id === profile.id)).map(room => {
    const scopes = (offerings?.data ?? []).filter(o => o.grade === room.grade).flatMap(o => {
      const assigned = (teaching?.data ?? []).filter(t => t.combination_id === o.id).map(t => t.subject);
      return assigned.length ? [{ id: o.id, stream: o.stream, label: o.academic_year + " · " + o.label, subjects: assigned }] : [];
    });
    return { ...room, scopes: scopes.length ? scopes : room.grade <= 10 ? [{ id: "", stream: "General" as const, label: "General classroom", subjects: [...subjects] }] : [] };
  });
  const learners = roster.filter(m => m.role === "student" && contexts.some(room => room.id === m.classroom_id)).flatMap(m => {
    const person = people?.data?.find(p => p.id === m.profile_id);
    return person ? [{ id: person.id, name: person.display_name, room: m.classroom_id }] : [];
  });
  return <div className="theme-surface"><header className="site-header"><div className="page-width topbar">
    <Brand /><Link className="button secondary" href="/school">School workspace</Link>
  </div></header><main id="main" className="page-width demo-page">
    {workspace.error ? <div className="workspace-heading"><h1>Academic workspace unavailable</h1><p>Check access or the school migration, then reload.</p></div>
      : <SecretaryWorkspace role={profile.role} voiceEnabled={false} workspace={workspace.data ?? emptyWorkspace} contexts={contexts} learners={learners}
        channels={((groups?.data ?? []) as CommunityGroup[]).filter(group => group.moderator)} calendar={calendar?.data ?? []} />}
  </main></div>;
}
