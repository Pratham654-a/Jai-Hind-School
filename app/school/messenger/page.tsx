import { Messenger } from "@/components/messenger";
import { getSchoolIdentity } from "@/lib/school-auth";
import { redirect } from "next/navigation";

export default async function SchoolMessenger() {
  const identity = await getSchoolIdentity();
  if (identity.status !== "authenticated") redirect("/sign-in");
  const { client, profile } = identity;
  if (profile.role !== "admin") return <Messenger key={profile.id} role={profile.role} />;

  // Offer only linked families and assigned teachers. The RPC rechecks every selection.
  const [people, links, members] = await Promise.all([
    client.from("school_profiles").select("id,display_name,role").eq("school_id",profile.school_id),
    client.from("parent_students").select("parent_id,student_id").eq("school_id",profile.school_id),
    client.from("classroom_members").select("classroom_id,profile_id,role").eq("school_id",profile.school_id),
  ]);
  const profiles = people.data ?? [];
  const roster = members.data ?? [];
  const options = (links.data ?? []).flatMap(link=>{
    const parent=profiles.find(p=>p.id===link.parent_id && p.role==="parent");
    const student=profiles.find(p=>p.id===link.student_id && p.role==="student");
    if (!parent || !student) return [];
    const classes=new Set(roster.filter(m=>m.role==="student" && m.profile_id===student.id).map(m=>m.classroom_id));
    const teachers=new Set(roster.filter(m=>m.role==="teacher" && classes.has(m.classroom_id)).map(m=>m.profile_id));
    return profiles.filter(p=>p.role==="admin" || (p.role==="teacher" && teachers.has(p.id))).map(p=>({
      parent:parent.id,student:student.id,staff:p.id,
      label:[student.display_name,parent.display_name,p.display_name].join(" / "),
    }));
  });
  return <Messenger key={profile.id} role={profile.role} options={options} />;
}