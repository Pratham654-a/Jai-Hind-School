import { buildAttendanceCsv } from "@/lib/batch7";
import { collectPages } from "@/lib/paged-query";
import { getSchoolIdentity } from "@/lib/school-auth";

type ExportAttendance = {
  id: string;
  attendance_date: string;
  classroom_id: string;
  student_id: string;
  scope_type: string;
  subject: string;
  period_number: number;
  status: string;
  note: string;
};
type ExportPerson = { id: string; display_name: string };
type ExportRoom = { id: string; grade: number; name: string };

export async function GET() {
  const identity = await getSchoolIdentity();
  if (identity.status === "unavailable" || identity.status === "unconfigured") {
    return Response.json({ error: "School service unavailable." }, { status: 503 });
  }
  if (identity.status !== "authenticated") {
    return Response.json({ error: "Authentication required." }, { status: 401 });
  }
  if (!["teacher", "admin"].includes(identity.profile.role)) {
    return Response.json({ error: "Authorized school staff access required." }, { status: 403 });
  }

  const [recordsRes, peopleRes, roomsRes] = await Promise.all([
    collectPages<ExportAttendance>(
      (after, size) => {
        const query = identity.client
          .from("attendance_records")
          .select("id, attendance_date, classroom_id, student_id, scope_type, subject, period_number, status, note");
        return (after ? query.gt("id", after) : query)
          .order("id", { ascending: true })
          .limit(size)
          .returns<ExportAttendance[]>();
      },
      row => row.id
    ),
    collectPages<ExportPerson>(
      (after, size) => {
        const query = identity.client
          .from("school_profiles")
          .select("id, display_name");
        return (after ? query.gt("id", after) : query)
          .order("id", { ascending: true })
          .limit(size)
          .returns<ExportPerson[]>();
      },
      row => row.id
    ),
    collectPages<ExportRoom>(
      (after, size) => {
        const query = identity.client
          .from("classrooms")
          .select("id, grade, name");
        return (after ? query.gt("id", after) : query)
          .order("id", { ascending: true })
          .limit(size)
          .returns<ExportRoom[]>();
      },
      row => row.id
    ),
  ]);

  if (recordsRes.error || peopleRes.error || roomsRes.error) {
    return Response.json({ error: "Attendance records could not be exported." }, { status: 500 });
  }

  const names = new Map((peopleRes.data ?? []).map(p => [p.id, p.display_name]));
  const rooms = new Map((roomsRes.data ?? []).map(r => [r.id, `Class ${r.grade} · ${r.name}`]));

  const csv = buildAttendanceCsv(
    (recordsRes.data ?? []).map(row => ({
      date: row.attendance_date,
      studentName: names.get(row.student_id) ?? "Student",
      classroom: rooms.get(row.classroom_id) ?? "Classroom",
      scope: row.scope_type,
      subject: row.subject || "Daily",
      period: row.period_number || "-",
      status: row.status,
      note: row.note || "",
    }))
  );

  return new Response(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="jai-hind-attendance.csv"',
      "Cache-Control": "private, no-store",
    },
  });
}
