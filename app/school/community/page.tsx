import Link from "next/link";
import { redirect } from "next/navigation";
import { Brand } from "@/components/ui";
import { CommunityWorkspace } from "@/components/community";
import { getSchoolIdentity } from "@/lib/school-auth";
import type { CommunityOffer } from "@/lib/community";
import type { Classroom } from "../records";

export default async function CommunityPage() {
  const identity = await getSchoolIdentity();
  if (identity.status !== "authenticated") redirect("/sign-in");
  const { profile, client } = identity;
  const [classrooms, offers] = profile.role === "admin" ? await Promise.all([
    client.from("classrooms").select("id,grade,name,division").order("grade").limit(150).returns<Classroom[]>(),
    client.from("academic_combinations").select("grade,stream,year:academic_year,subjects").limit(150).returns<CommunityOffer[]>(),
  ]) : [null,null];
  return <div className="theme-surface"><header className="site-header"><div className="page-width topbar">
    <Brand /><Link className="button secondary" href="/school">School workspace</Link>
  </div></header><main id="main" className="page-width demo-page workspace-stack">
    <header className="workspace-heading"><p className="eyebrow">PRIVATE SCHOOL WORKSPACE</p><h1>School community</h1>
      <p>Academic channels and approved resources for {profile.display_name}.</p><Link className="button primary" href="/school/messenger">School Messenger</Link></header>
    {(classrooms?.error || offers?.error) && <p role="alert">Roster options could not load. Apply the current migrations and try again.</p>}
    <CommunityWorkspace key={profile.id} account={{ role: profile.role, name: profile.display_name }} offers={offers?.data ?? []}
      divisions={(classrooms?.data ?? []).map(row => ({ id:row.id,grade:row.grade,label:row.division || row.name }))}
      initialCalendar={profile.role==="parent"} />
  </main></div>;
}
