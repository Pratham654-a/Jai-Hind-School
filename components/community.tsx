"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Bell, BookOpen, CalendarDays, FileDown, Flag, MessageSquare, Pin, Search, ShieldCheck } from "lucide-react";
import { grades, type Grade } from "@/lib/catalog";
import { academicYears, availableStreams, streamSubjects, type Stream } from "@/lib/academic";
import { channelKinds, checkCommunityText, eventKinds, isCommunityPdf, maxCommunityRequest, pdfLimit, proposeClassroomEvents, reportReasons, resourceCategories, validCalendarDate,
 type CommunityAccount, type CommunityAction, type CommunityAudit, type CommunityEvent, type CommunityFeed, type CommunityGroup, type CommunityOffer,
 type CommunityPayload, type CommunityPost, type ChannelKind, type SecretaryDraft } from "@/lib/community";
import { Card } from "./school-workspace";

export type CommunityDivision = { id: string; grade: Grade; label: string };
export type CommunityClient = {
  groups: () => Promise<CommunityGroup[]>; feed: (channel: string, query: string, before?: string) => Promise<CommunityFeed>;
  calendar: () => Promise<CommunityEvent[]>; audit: () => Promise<CommunityAudit[]>;
  mutate: (action: CommunityAction, payload: CommunityPayload) => Promise<void>;
  download: (id: string) => Promise<void>;
};
const empty: CommunityFeed = { posts: [], resources: [], reports: [] };
const field = (data: FormData, key: string) => String(data.get(key) ?? "").trim();

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, { ...init, cache: "no-store" });
  if (!response.ok) {
    const error = await response.json().catch(() => null) as { error?: string } | null;
    throw new Error(error?.error ?? "School communication could not be loaded.");
  }
  return response.json() as Promise<T>;
}

function savePdf(blob: Blob) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url; link.download = "school-resource.pdf"; link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const schoolCommunityClient: CommunityClient = {
  groups: () => request("/api/community"),
  feed: (channel, q, before) => request(`/api/community?${new URLSearchParams({ channel, q, ...(before && { before }) })}`),
  calendar: () => request("/api/community?section=calendar"),
  audit: () => request("/api/community?section=audit"),
  mutate: (action, payload) => request("/api/community", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action, payload }),
  }),
  async download(id) {
    const response = await fetch(`/api/community/resource/${encodeURIComponent(id)}`, { cache: "no-store" });
    if (!response.ok) throw new Error("This resource is unavailable to your account.");
    savePdf(await response.blob());
  },
};

export function downloadDemoPdf(data: string) {
  savePdf(new Blob([Uint8Array.from(atob(data), character => character.charCodeAt(0))], { type: "application/pdf" }));
}

export function CommunityWorkspace({ account, client = schoolCommunityClient, divisions, offers, initialCalendar = false }: {
  account: CommunityAccount; client?: CommunityClient; divisions: CommunityDivision[]; offers: CommunityOffer[]; initialCalendar?: boolean;
}) {
  const [groups, setGroups] = useState<CommunityGroup[]>([]);
  const [channel, setChannel] = useState("");
  const [page, setPage] = useState<"discussion" | "calendar" | "admin">(initialCalendar ? "calendar" : "discussion");
  const [feed, setFeed] = useState<CommunityFeed>(empty);
  const [events, setEvents] = useState<CommunityEvent[]>([]);
  const [audit, setAudit] = useState<CommunityAudit[]>([]);
  const [filter, setFilter] = useState("");
  const [query, setQuery] = useState("");
  const [before, setBefore] = useState<string>();
  const [reply, setReply] = useState<CommunityPost>();
  const [report, setReport] = useState<CommunityPost>();
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const [revision, refresh] = useState(0);
  const [busy, setBusy] = useState(false);
  const [avatars, setAvatars] = useState(false);
  const group = groups.find(item => item.id === channel) ?? groups[0];
  const active = group?.id;

  useEffect(() => {
    let stale = false;
    client.groups().then(result => { if (!stale) setGroups(result); })
      .catch((failure: Error) => { if (!stale) setError(failure.message); });
    return () => { stale = true; };
  }, [client, revision]);

  useEffect(() => {
    let stale = false;
    if (page === "discussion" && active) client.feed(active, query, before)
      .then(result => { if (!stale) setFeed(result); })
      .catch((failure: Error) => { if (!stale) { setFeed(empty); setError(failure.message); } });
    if (page === "calendar") client.calendar().then(result => { if (!stale) setEvents(result); })
      .catch((failure: Error) => { if (!stale) setError(failure.message); });
    if (page === "admin") client.audit().then(result => { if (!stale) setAudit(result); })
      .catch((failure: Error) => { if (!stale) setError(failure.message); });
    return () => { stale = true; };
  }, [client, revision, active, page, query, before]);

  function select(id: string) { setChannel(id); setFeed(empty); setReply(undefined); setReport(undefined); setBefore(undefined); setFilter(""); setQuery(""); setError(""); setStatus(""); refresh(value => value + 1); }
  async function save(action: CommunityAction, payload: CommunityPayload, message: string) {
    setBusy(true); setError(""); setStatus("");
    try {
      await client.mutate(action, { ...(active && { channel: active }), ...payload });
      refresh(value => value + 1); setStatus(message); return true;
    } catch (failure) { setError(failure instanceof Error ? failure.message : "The change could not be saved."); return false; }
    finally { setBusy(false); }
  }
  const posts = feed.posts;
  const roots = posts.filter(item => !item.parentId || !posts.some(parent => parent.id === item.parentId))
    .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.createdAt.localeCompare(a.createdAt));
  return <div className="workspace-stack community-workspace">
    <nav className="tab-row" aria-label="Community workspace">
      {([["discussion","Discussions",MessageSquare],["calendar","Academic calendar",CalendarDays],...(account.role === "admin" ? [["admin","Manage channels",ShieldCheck] as const] : [])] as const)
        .map(([id,label,Icon]) => <button type="button" key={id} className="button secondary" aria-pressed={page === id}
          onClick={() => { setPage(id); setError(""); setStatus(""); }}><Icon size={17} />{label}</button>)}
    </nav>
    {error && <p role="alert" className="onboarding">{error}</p>}
    {status && <p role="status" className="feedback">{status}</p>}
    {page === "calendar" && <Calendar events={events} />}
    {page === "admin" && account.role === "admin" && <>
      <ConfigureChannel divisions={divisions} offers={offers} busy={busy} save={payload => save("create", payload, "Channel created from the school roster.")} />
      <Card title="Administrative audit log"><p>Recent actions only. The log omits messages, files and contact details.</p>
        {audit.length ? <ul className="record-list">{audit.map(entry => <li key={entry.id}><strong>{entry.action} · {entry.channel}</strong>
          <time dateTime={entry.date}>{entry.date.slice(0,10)}</time></li>)}</ul> : <p>No administrative activity yet.</p>}
      </Card>
    </>}
    {page === "discussion" && <div className="community-layout">
      <nav className="panel workspace-card community-channels" aria-label="Academic channels">
        <h2>Academic channels</h2>
        {groups.length ? groups.map(item => <button key={item.id} className="button secondary" type="button" aria-pressed={active === item.id} onClick={() => select(item.id)}>
          <span>{item.name}</span> {item.unread > 0 && <small className="status-chip">{item.unread} unread</small>}</button>) :
          <p>No channels are available for this account.</p>}
      </nav>
      {group && <div className="workspace-stack">
        <Card title={group.name} icon={group.kind === "school" ? <Bell size={20} /> : <MessageSquare size={20} />}>
          <p>Use academic language. Keep phone numbers, email addresses, addresses, links and other contact details out of posts. Direct student messaging is unavailable.</p>
          <form className="editor-form" onSubmit={event => { event.preventDefault(); setQuery(filter.trim()); setBefore(undefined); }}>
            <label>Search this channel<input value={filter} onChange={event => setFilter(event.target.value)} maxLength={80} /></label>
            <div className="tab-row"><button className="button secondary"><Search size={17} />Search posts</button>
              {query && <button type="button" className="button secondary" onClick={() => { setQuery(""); setFilter(""); setBefore(undefined); }}>Clear search</button>}</div>
          </form>
          <div className="tab-row">
            {posts.some(item => !item.hidden) && <button type="button" className="button secondary" disabled={busy || Boolean(query) || Boolean(before)}
              onClick={() => void save("seen", { post: posts.find(item => !item.hidden)!.id }, "Visible messages marked as read.")}>Mark visible messages as read</button>}
            {group.moderator && group.kind !== "school" && <button type="button" className="button secondary" disabled={busy}
              onClick={() => void save("restrict", { value: !group.staffOnly }, "Posting permissions updated.")}>{group.staffOnly ? "Allow student questions" : "Limit posting to staff"}</button>}
          </div>
          <label className="check-label"><input type="checkbox" checked={avatars} onChange={event => setAvatars(event.target.checked)} />Show initials avatars</label>
          {group.staffOnly && <p><strong>Staff posting only.</strong></p>}
        </Card>
        {group.canPost && <Composer key={`${group.id}:${reply?.id ?? ""}`} group={group} account={account} reply={reply}
          cancel={() => setReply(undefined)} busy={busy} save={async payload => {
            const success = await save("post", payload, "Published to this channel.");
            if (success) { setReply(undefined); setBefore(undefined); setQuery(""); setFilter(""); }
            return success;
          }} />}
        <Card title="Threaded discussion">
          {!roots.length && <p>No matching posts.</p>}
          {roots.map(root => <div className="community-thread" key={root.id}>
            {root.parentId && <small>Reply to an earlier thread</small>}
            <Post post={root} group={group} busy={busy} avatars={avatars} reply={root.parentId ? undefined : () => { setReply(root); document.getElementById("community-composer")?.scrollIntoView(); }}
              report={() => setReport(root)} save={save} />
            {posts.filter(item => item.parentId === root.id).sort((a, b) => a.createdAt.localeCompare(b.createdAt)).map(item =>
              <div className="community-reply" key={item.id}><Post post={item} group={group} busy={busy} avatars={avatars} report={() => setReport(item)} save={save} /></div>)}
          </div>)}
          {report && <form className="editor-form" onSubmit={async event => {
            event.preventDefault();
            const data = new FormData(event.currentTarget);
            if (await save("report", { post: report.id, reason: field(data,"reason") }, "Report sent to authorized moderators.")) setReport(undefined);
          }}>
            <label>Report reason<select name="reason">{reportReasons.map(reason => <option key={reason}>{reason}</option>)}</select></label>
            <div className="tab-row"><button className="button primary" disabled={busy}>Send report</button>
              <button type="button" className="button secondary" onClick={() => setReport(undefined)}>Cancel report</button></div>
          </form>}
          <div className="tab-row">
            {before && <button type="button" className="button secondary" onClick={() => setBefore(undefined)}>Newest messages</button>}
            {posts.length >= 50 && <button type="button" className="button secondary" onClick={() => setBefore(posts.at(-1)?.createdAt)}>Older messages</button>}
          </div>
        </Card>
        {group.moderator && <Card title="Moderation queue" icon={<ShieldCheck size={20} />}>
          {feed.reports.length ? <ul className="assignment-list">{feed.reports.map(item => <li key={item.id}>
            <strong>{item.reason} · {item.author}</strong><p>{item.body}</p>
            <div className="tab-row"><button type="button" className="button secondary" disabled={busy}
              onClick={() => void save("hide", { post: item.postId, value: true }, "Reported post hidden.")}>Hide reported post</button>
              <button type="button" className="button secondary" disabled={busy}
              onClick={() => void save("resolve", { report: item.id }, "Report resolved.")}>Resolve report</button></div>
          </li>)}</ul> : <p>No open reports in this channel.</p>}
        </Card>}
        <Card title="Resource library" icon={<BookOpen size={20} />}>
          <p>Private PDFs in this channel. Class, stream, division and subject scope follow its roster.</p>
          {group.moderator && <ResourceForm busy={busy} save={payload => save("resource", payload, "Private resource published.")} />}
          {feed.resources.length ? <ul className="record-list">{feed.resources.map(item => <li key={item.id}>
            <div><strong>{item.title}</strong><small>{item.chapter} · {item.category} · {Math.max(1, Math.ceil(item.size / 1024))} KiB</small></div>
            <div className="tab-row"><button type="button" className="button secondary" aria-label={`Download PDF: ${item.title}`} onClick={() => {
              setError(""); client.download(item.id).catch((failure: Error) => setError(failure.message));
            }}><FileDown size={17} />Download PDF</button>
            {group.moderator && <button type="button" className="button secondary" disabled={busy}
              onClick={() => void save("remove-resource", { resource:item.id }, "Resource removed.")}>Remove resource</button>}</div>
          </li>)}</ul> : <p>No shared materials yet.</p>}
        </Card>
        {group.moderator && <><EventForm busy={busy} save={payload => save("event", payload, "Calendar event published.")} />
          <Secretary key={group.id} busy={busy} publish={draft => save("event", { title: draft.title, date: draft.date, eventKind: draft.kind }, "Reviewed calendar item published.")} /></>}
      </div>}
    </div>}
  </div>;
}

type Save = (action: CommunityAction, payload: CommunityPayload, message: string) => Promise<boolean>;

function Post({ post, group, busy, avatars, reply, report, save }: { post: CommunityPost; group: CommunityGroup; busy: boolean; avatars: boolean;
  reply?: () => void; report: () => void; save: Save }) {
  return <article className="community-post">
    <header className="list-heading"><strong>{avatars && <span className="community-avatar" aria-hidden="true">{post.anonymous ? "?" : post.author.split(/\s+/).slice(0,2).map(word => word[0]).join("")}</span>}{post.author}{post.anonymous && group.moderator ? " · Anonymous to classmates" : ""}</strong>
      <time dateTime={post.createdAt}>{post.createdAt.slice(0,10)}</time></header>
    <div className="tab-row">{post.kind === "announcement" && <span className="status-chip">Announcement</span>}
      {post.pinned && <span className="status-chip"><Pin size={13} aria-hidden="true" /> Pinned</span>}{post.hidden && <span className="status-chip">Hidden by staff</span>}</div>
    <p className="community-text">{post.body}</p>
    <div className="tab-row">
      {group.canPost && group.kind !== "school" && reply && !post.hidden && <button className="button secondary" type="button" onClick={reply}>Reply</button>}
      {!post.hidden && <button className="button secondary" type="button" onClick={report}><Flag size={15} />Report</button>}
      {post.kind === "announcement" && !post.hidden && <button type="button" className="button secondary" disabled={busy || post.acknowledged}
        onClick={() => void save("ack", { post: post.id }, "Announcement acknowledged.")}>{post.acknowledged ? "Acknowledged" : "Acknowledge"}</button>}
      {group.moderator && <>{!post.parentId && <button type="button" className="button secondary" disabled={busy}
        onClick={() => void save("pin", { post: post.id, value: !post.pinned }, "Thread pin updated.")}>{post.pinned ? "Unpin" : "Pin thread"}</button>}
        <button type="button" className="button secondary" disabled={busy}
          onClick={() => void save("hide", { post: post.id, value: !post.hidden }, "Post visibility updated.")}>{post.hidden ? "Restore post" : "Hide post"}</button></>}
      {group.moderator && group.kind === "school" && post.kind === "announcement" && !post.hidden && !checkCommunityText(post.body) &&
        <a className="button secondary" href={`https://wa.me/?text=${encodeURIComponent(post.body)}`} target="_blank" rel="noopener noreferrer">Share via WhatsApp</a>}
      {post.acknowledgements !== null && post.acknowledgements !== undefined && <small>{post.acknowledgements} acknowledged</small>}
    </div>
  </article>;
}

function Composer({ group, account, reply, cancel, busy, save }: {
  group: CommunityGroup; account: CommunityAccount; reply?: CommunityPost; cancel: () => void; busy: boolean; save: (payload: CommunityPayload) => Promise<boolean>;
}) {
  const [kind, setKind] = useState<"question" | "announcement">(group.kind === "school" ? "announcement" : "question");
  const [addDate, setAddDate] = useState(false);
  const [error, setError] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const body = field(data,"body");
    const feedback = checkCommunityText(body) || (addDate ? checkCommunityText(field(data,"title")) : undefined);
    if (!body || feedback) { setError(feedback ?? "Enter an academic message."); return; }
    setError("");
    const published = await save({ kind: reply ? "reply" : kind, body, ...(reply && { post: reply.id }),
      anonymous: account.role === "student" && !reply && data.get("anonymous") === "on",
      ...(kind === "announcement" && addDate && !reply && { title: field(data,"title"), date: field(data,"date"), eventKind: field(data,"eventKind") }) });
    if (published) { form.reset(); setAddDate(false); }
  }
  return <section id="community-composer" className="panel workspace-card"><h2>{reply ? `Reply to ${reply.author}` : "Write an academic post"}</h2>
    <form className="editor-form" onSubmit={submit}>
      {group.moderator && group.kind !== "school" && !reply && <label>Post format<select value={kind} onChange={event => setKind(event.target.value as typeof kind)}>
        <option value="question">Discussion question</option><option value="announcement">Announcement</option></select></label>}
      <label className="wide">{reply ? "Reply text" : "Message"}<textarea name="body" rows={3} maxLength={2000} required placeholder="Enter academic content without personal details." /></label>
      {account.role === "student" && !reply && <label className="check-label wide"><input type="checkbox" name="anonymous" />Hide my name from classmates. Moderators can still see it.</label>}
      {kind === "announcement" && !reply && <label className="check-label wide"><input type="checkbox" checked={addDate} onChange={event => setAddDate(event.target.checked)} />Add an approved calendar date</label>}
      {kind === "announcement" && addDate && !reply && <EventFields />}
      <div className="wide tab-row"><button className="button primary" disabled={busy}>{reply ? "Post reply" : kind === "announcement" ? "Publish announcement" : "Post question"}</button>
        {reply && <button type="button" className="button secondary" onClick={cancel}>Cancel reply</button>}</div>
      {error && <p role="alert" className="wide">{error}</p>}
    </form>
  </section>;
}

function EventFields() {
  return <>
    <label>Calendar title<input name="title" maxLength={100} required /></label>
    <label>Event type<select name="eventKind">{eventKinds.map(kind => <option key={kind}>{kind}</option>)}</select></label>
    <label>Calendar date<input name="date" type="date" required /></label>
  </>;
}

function Calendar({ events }: { events: CommunityEvent[] }) {
  const [kind, setKind] = useState("");
  const visible = events.filter(item => !kind || item.kind === kind).sort((a, b) => a.date.localeCompare(b.date));
  return <Card title="Academic calendar" icon={<CalendarDays size={20} />}>
    <p>Approved calendar items and relevant assignment deadlines. The calendar shows no student names or submissions.</p>
    <label className="field-label">Filter calendar<select value={kind} onChange={event => setKind(event.target.value)}>
      <option value="">All types</option>{eventKinds.map(item => <option key={item}>{item}</option>)}</select></label>
    {visible.length ? <ul className="record-list">{visible.map(item => <li key={item.id}><div><strong>{item.title}</strong>
      <small>{item.kind} · {item.channel}</small></div><time dateTime={item.date}>{item.date}</time></li>)}</ul> : <p>No matching dates.</p>}
  </Card>;
}

function EventForm({ busy, save }: { busy: boolean; save: (payload: CommunityPayload) => Promise<boolean> }) {
  return <Card title="Add an approved calendar item" icon={<CalendarDays size={20} />}>
    <form className="editor-form" onSubmit={async event => {
      event.preventDefault();
      const form = event.currentTarget;
      const data = new FormData(form);
      if (await save({ title: field(data,"title"), date: field(data,"date"), eventKind: field(data,"eventKind") })) form.reset();
    }}><EventFields /><div className="wide"><button className="button primary" disabled={busy}>Publish calendar item</button></div></form>
  </Card>;
}

function Secretary({ busy, publish }: { busy: boolean; publish: (draft: SecretaryDraft) => Promise<boolean> }) {
  const [text, setText] = useState("");
  const [drafts, setDrafts] = useState<SecretaryDraft[]>([]);
  const [checked, setChecked] = useState(false);
  return <Card title="Classroom Secretary draft review">
    <p>Paste teacher-written academic announcements, using YYYY-MM-DD for unambiguous dates. The built-in parser runs on this page. It publishes only a draft you explicitly approve.</p>
    <form className="editor-form" onSubmit={event => { event.preventDefault(); setDrafts(proposeClassroomEvents(text)); setChecked(true); }}>
      <label className="wide">Announcement draft<textarea value={text} rows={3} maxLength={2000}
        placeholder="Chemistry practical on 2030-01-16" onChange={event => setText(event.target.value)} required /></label>
      <div className="wide"><button className="button secondary">Extract proposed dates</button></div>
    </form>
    {checked && !drafts.length && <p role="status">No safe academic proposals found. Try a homework, exam, practical or reminder line.</p>}
    {drafts.map((draft,index) => <form className="editor-form" key={`${draft.kind}:${index}`} onSubmit={async event => {
      event.preventDefault();
      const data = new FormData(event.currentTarget);
      const corrected = { title: field(data,"title"), kind: field(data,"kind") as SecretaryDraft["kind"], date: field(data,"date") };
      if (!validCalendarDate(corrected.date) || checkCommunityText(corrected.title)) return;
      if (await publish(corrected)) setDrafts(current => current.filter((_,i) => i !== index));
    }}>
      <label>Review title<input name="title" defaultValue={draft.title} required maxLength={100} /></label>
      <label>Review event type<select name="kind" defaultValue={draft.kind}>{eventKinds.map(kind => <option key={kind}>{kind}</option>)}</select></label>
      <label>Review date<input name="date" type="date" defaultValue={draft.date} required /></label>
      <div className="wide"><button className="button primary" disabled={busy}>Approve and publish</button></div>
    </form>)}
  </Card>;
}

function ResourceForm({ busy, save }: { busy: boolean; save: (payload: CommunityPayload) => Promise<boolean> }) {
  const [error,setError] = useState("");
  const [reading,setReading] = useState(false);
  return <form className="editor-form" onSubmit={async event => {
    event.preventDefault();
    if (reading || busy) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    const file = data.get("file");
    setError("");
    if (!(file instanceof File) || file.size > pdfLimit || file.type !== "application/pdf") { setError("Choose a PDF no larger than 1 MiB."); return; }
    setReading(true);
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      if (!isCommunityPdf(bytes)) { setError("The uploaded file does not look like a PDF."); return; }
      let binary = "";
      for (let offset=0; offset<bytes.length; offset+=8192) binary += String.fromCharCode(...bytes.subarray(offset, offset+8192));
      const encoded = btoa(binary);
      if (encoded.length >= maxCommunityRequest) { setError("The upload is too large."); return; }
      if (await save({ title: field(data,"title"), chapter: field(data,"chapter"), category: field(data,"category"), data: encoded })) form.reset();
    } catch { setError("The file could not be read."); }
    finally { setReading(false); }
  }}>
    <label>Resource title<input name="title" maxLength={80} required /></label>
    <label>Chapter<input name="chapter" maxLength={80} required /></label>
    <label>Resource type<select name="category">{resourceCategories.map(kind => <option key={kind}>{kind}</option>)}</select></label>
    <label>Private PDF<input name="file" type="file" accept="application/pdf,.pdf" required /></label>
    <div className="wide"><button className="button primary" disabled={busy || reading}>Publish PDF</button></div>
    {error && <p role="alert" className="wide">{error}</p>}
  </form>;
}

function ConfigureChannel({ divisions, offers, busy, save }: {
  divisions: CommunityDivision[]; offers: CommunityOffer[]; busy: boolean; save: (payload: CommunityPayload) => Promise<boolean>;
}) {
  const [kind,setKind] = useState<ChannelKind>("school");
  const [grade,setGrade] = useState<Grade>(11);
  const [stream,setStream] = useState<Stream>("Science");
  const years = [...new Set([...academicYears,...offers.map(item => item.year)])].sort();
  return <Card title="Create a roster-based channel">
    <p>Membership comes from school, classroom, or academic records. There are no external invitations or manual channel memberships.</p>
    <form className="editor-form" onSubmit={async event => {
      event.preventDefault();
      const form = event.currentTarget;
      const data = new FormData(form);
      if (await save({ kind, name:field(data,"name"), staffOnly: data.get("staffOnly")==="on",
        ...(kind==="division" && { classroom:field(data,"division") }),
        ...((kind==="stream" || kind==="subject") && { grade, stream, year:field(data,"year") }),
        ...(kind==="subject" && { subject:field(data,"subject") }),
      })) form.reset();
    }}>
      <label>Channel name<input name="name" maxLength={80} required /></label>
      <label>Channel kind<select value={kind} onChange={event => {
        const next = event.target.value as ChannelKind;
        setKind(next);
        if (next==="stream" && grade<11) { setGrade(11); setStream("Science"); }
      }}>{channelKinds.map(item => <option key={item}>{item}</option>)}</select></label>
      {kind==="division" && <label>Division roster<select name="division" required><option value="">Select a classroom</option>
        {divisions.map(item => <option value={item.id} key={item.id}>Class {item.grade} · {item.label}</option>)}</select></label>}
      {(kind==="stream" || kind==="subject") && <>
        <label>Channel class<select value={grade} onChange={event => { const next = Number(event.target.value) as Grade; setGrade(next); setStream(availableStreams(next)[0]); }}>
          {grades.filter(item => kind==="subject" || item>=11).map(item => <option key={item}>{item}</option>)}</select></label>
        <label>Channel stream<select value={stream} onChange={event => setStream(event.target.value as Stream)}>
          {availableStreams(grade).map(item => <option key={item}>{item}</option>)}</select></label>
        <label>Academic year<select name="year">{years.map(item => <option key={item}>{item}</option>)}</select></label>
        {kind==="subject" && <label>Channel subject<select name="subject">{streamSubjects[stream].map(item => <option key={item}>{item}</option>)}</select></label>}
      </>}
      {kind!=="school" && <label className="wide check-label"><input type="checkbox" name="staffOnly" />Staff posting only</label>}
      <div className="wide"><button className="button primary" disabled={busy}>Create channel</button></div>
    </form>
  </Card>;
}
