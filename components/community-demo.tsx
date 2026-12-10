"use client";

import { useMemo, useState } from "react";
import { CommunityWorkspace, downloadDemoPdf, type CommunityClient, type CommunityDivision } from "./community";
import { checkCommunityText, eventKinds, isCommunityPdf, resourceCategories, validCalendarDate,
  type CommunityAccount, type CommunityAudit, type CommunityEvent, type CommunityGroup, type CommunityPost,
  type CommunityResource, type CommunityReport, type CommunityOffer, type ChannelKind, type CommunityPayload } from "@/lib/community";
import { defaultCombinations } from "@/lib/academic";

type Persona = CommunityAccount & { id: string; division?: string; pool?: string; subjects?: string[]; child?: string };
const personas: Persona[] = [
  { id:"asha", name:"Asha Patil", role:"student", division:"a", pool:"12:Science:2026–27", subjects:["Biology","Physics","Chemistry","English","Hindi"] },
  { id:"dev", name:"Dev More", role:"student", division:"b", pool:"12:Science:2026–27", subjects:["Physics","Chemistry","Mathematics","Biology","English"] },
  { id:"rhea", name:"Rhea Shah", role:"student", division:"c", pool:"12:Commerce:2026–27", subjects:["Economics","English"] },
  { id:"teacher", name:"Meera Kulkarni", role:"teacher", division:"a", pool:"12:Science:2026–27", subjects:["Physics","Biology"] },
  { id:"parent", name:"Neha Patil", role:"parent", child:"asha" },
  { id:"admin", name:"Anjali Deshmukh", role:"admin" },
];
const divisions: CommunityDivision[] = [
  { id:"a", grade:12, label:"Division A · Science" }, { id:"b", grade:12, label:"Division B · Science" },
  { id:"c", grade:12, label:"Division C · Commerce" }, { id:"middle-a", grade:8, label:"Division A · General" },
];
const offers: CommunityOffer[] = defaultCombinations.map(row => ({ grade:row.grade,stream:row.stream,year:row.year,subjects:row.subjects }));
type Channel = Pick<CommunityGroup,"id"|"kind"|"name"|"subject"|"staffOnly"> & { division?: string; pool?: string };
type Post = Omit<CommunityPost,"author"> & { channel: string; authorId: string };
type Report = Pick<CommunityReport,"id"|"postId"|"reason"> & { who: string };
type Resource = CommunityResource & { channel: string; data: string };
type State = {
  channels: Channel[]; posts: Post[]; reports: Report[]; resources: Resource[]; events: (CommunityEvent & { channelId: string; postId?: string })[];
  receipts: Record<string,string>; acknowledgements: Record<string, string[]>; audit: CommunityAudit[]; counters: Record<string,number>;
};
const original: State = {
  channels: [
    { id:"school",name:"School announcements",kind:"school",staffOnly:true },
    { id:"division-a",name:"Class 12 · Division A",kind:"division",division:"a",staffOnly:false },
    { id:"division-b",name:"Class 12 · Division B",kind:"division",division:"b",staffOnly:false },
    { id:"science",name:"Class 12 · Science community",kind:"stream",pool:"12:Science:2026–27",staffOnly:false },
    { id:"biology",name:"Class 12 · Biology discussions",kind:"subject",subject:"Biology",pool:"12:Science:2026–27",staffOnly:false },
    { id:"commerce",name:"Class 12 · Commerce community",kind:"stream",pool:"12:Commerce:2026–27",staffOnly:false },
  ],
  posts: [
    { id:"notice",channel:"school",authorId:"teacher",kind:"announcement",body:"The library has set aside a quiet revision space this week.",anonymous:false,pinned:true,hidden:false,createdAt:"2026-12-10T08:00:00Z" },
    { id:"division-sample",channel:"division-a",authorId:"asha",kind:"question",body:"Can we compare our observations from the sample quadrat exercise?",anonymous:false,pinned:false,hidden:false,createdAt:"2026-12-10T08:05:00Z" },
    { id:"science-question",channel:"science",authorId:"dev",kind:"question",body:"Why does random quadrat placement reduce sampling bias?",anonymous:true,pinned:true,hidden:false,createdAt:"2026-12-10T08:10:00Z" },
    { id:"science-reply",channel:"science",parentId:"science-question",authorId:"teacher",kind:"reply",body:"Random placement reduces the influence of choosing sites by appearance.",anonymous:false,pinned:false,hidden:false,createdAt:"2026-12-10T08:11:00Z" },
  ],
  events: [
    { id:"exam",channelId:"science",channel:"Class 12 · Science community",kind:"exam",title:"Fictional Physics mini mock",date:"2026-12-18" },
    { id:"holiday",channelId:"school",channel:"School announcements",kind:"holiday",title:"School winter holiday",date:"2026-12-25" },
    { id:"demo-assignment",channelId:"division-a",channel:"Class 12 · Division A",kind:"homework",title:"Submit plant sampling worksheet", date:"2026-12-14" },
  ],
  reports:[],resources:[],receipts:{},acknowledgements:{},audit:[],counters:{},
};

function visible(channel: Channel, person: Persona, calendar=false): boolean {
  if (person.role==="admin" || channel.kind==="school") return true;
  if (person.role==="parent") {
    const child = personas.find(item => item.id===person.child);
    return calendar && !!child && visible(channel,child);
  }
  if (channel.kind==="division") return person.division===channel.division;
  return channel.pool===person.pool && (!channel.subject || Boolean(person.subjects?.includes(channel.subject)));
}
function mod(channel: Channel, person: Persona) {
  return person.role==="admin" || person.role==="teacher" && visible(channel,person);
}
function deny(): never { throw new Error("This community action is unavailable to this fictional role."); }
function safe(value: string,max: number) {
  const error=checkCommunityText(value);
  if (!value.trim() || value.length>max || error) throw new Error(error ?? "Check the required fields.");
  return value.trim();
}

function simulate(state: State, person: Persona, action: string, payload: CommunityPayload): State {
  const value = (key: string) => String(payload[key] ?? "");
  const current = state.channels.find(item => item.id===value("channel"));
  const now = new Date().toISOString();
  const counter = `${person.id}:${now.slice(0,13)}`;
  if (action!=="seen" && (state.counters[counter]??0)>=20) throw new Error("The hourly community limit has been reached.");
  const next: State = action==="seen" ? { ...state } : { ...state,counters:{...state.counters,[counter]:(state.counters[counter]??0)+1} };
  const audit = (channel: Channel, kind: string) => { next.audit=[{ id:state.audit.length+1,action:kind,date:now,channel:channel.name },...state.audit]; };
  if (action==="create") {
    if (person.role!=="admin") deny();
    const kind=value("kind") as ChannelKind;
    const division=kind==="division" ? value("classroom") : undefined;
    const pool=kind==="stream" || kind==="subject" ? `${value("grade")}:${value("stream")}:${value("year")}` : undefined;
    const subject=kind==="subject" ? value("subject") : undefined;
    const channel={ id:crypto.randomUUID(),kind,name:safe(value("name"),80),division,pool,subject,staffOnly:kind==="school"||payload.staffOnly===true };
    if (state.channels.some(item => item.kind===kind&&item.division===division&&item.pool===pool&&item.subject===subject)) throw new Error("This roster already has a channel.");
    next.channels=[...state.channels,channel]; audit(channel,"create"); return next;
  }
  if (!current || !visible(current,person)) return deny();
  const staff=mod(current,person);
  const posts=state.posts.filter(item => item.channel===current.id);
  const post=posts.find(item => item.id===value("post"));
  const postVisible=post && !post.hidden && (!post.parentId || !posts.find(item => item.id===post.parentId)?.hidden);
  if (action==="seen") {
    if (postVisible) {
      const key=`${person.id}:${current.id}`;
      next.receipts={...state.receipts,[key]:[state.receipts[key]??"",post.createdAt].sort().at(-1)!};
    }
    return next;
  }
  function event(postId?: string) {
    if (!validCalendarDate(value("date")) || !eventKinds.includes(value("eventKind") as CommunityEvent["kind"])) throw new Error("Choose an event type and valid date.");
    return { id:crypto.randomUUID(),channelId:current!.id,channel:current!.name,postId,title:safe(value("title"),100),kind:value("eventKind") as CommunityEvent["kind"],date:value("date") };
  }
  if (action==="post") {
    const kind=value("kind") as Post["kind"];
    if (!staff && (person.role!=="student" || current.staffOnly)) deny();
    if ((kind==="announcement" && !staff) || (current.kind==="school" && kind!=="announcement") ||
        (kind==="reply" && (!postVisible || post.parentId)) || (payload.anonymous && (kind!=="question" || person.role!=="student"))) deny();
    const item: Post={ id:crypto.randomUUID(),channel:current.id,authorId:person.id,body:safe(value("body"),2000),kind,
      parentId:kind==="reply" ? post?.id : null,anonymous:payload.anonymous===true,pinned:false,hidden:false,createdAt:now };
    next.posts=[...state.posts,item];
    if (kind==="announcement") {
      if (payload.date) next.events=[...state.events,event(item.id)];
      audit(current,"announce");
    }
    return next;
  }
  if (action==="ack" || action==="report") {
    if (!postVisible) return deny();
    if (action==="ack" && post.kind==="announcement") next.acknowledgements={...state.acknowledgements,
      [post.id]:[...new Set([...(state.acknowledgements[post.id]??[]),person.id])]};
    if (action==="report" && !state.reports.some(item => item.postId===post.id&&item.who===person.id))
      next.reports=[...state.reports,{ id:crypto.randomUUID(),postId:post.id,reason:value("reason"),who:person.id }];
    return next;
  }
  if (!staff) return deny();
  if (action==="pin" || action==="hide") {
    if (!post || (action==="pin" && post.parentId)) return deny();
    next.posts=state.posts.map(item => item.id===post.id ? {...item,[action==="pin"?"pinned":"hidden"]:payload.value===true} : item);
  } else if (action==="resolve") next.reports=state.reports.filter(item => item.id!==value("report") || !posts.some(message => message.id===item.postId));
  else if (action==="restrict") next.channels=state.channels.map(item => item.id===current.id ? {...item,staffOnly:item.kind==="school"||payload.value===true} : item);
  else if (action==="event") next.events=[...state.events,event()];
  else if (action==="resource") {
    const body=value("data");
    const bytes=Uint8Array.from(atob(body),item => item.charCodeAt(0));
    if (!isCommunityPdf(bytes) || !resourceCategories.includes(value("category") as typeof resourceCategories[number])) throw new Error("Choose a valid PDF under the size limit.");
    if (state.resources.length>=20) throw new Error("The in-memory demo library is full.");
    next.resources=[...state.resources,{ id:crypto.randomUUID(),channel:current.id,title:safe(value("title"),80),chapter:safe(value("chapter"),80),
      category:value("category"),size:bytes.length,data:body }];
  } else if (action==="remove-resource") next.resources=state.resources.filter(item => item.id!==value("resource")||item.channel!==current.id);
  else deny();
  audit(current,action);
  return next;
}

export function CommunityDemo() {
  const [person,setPerson] = useState(personas[0]);
  const [state,setState] = useState(original);
  const client = useMemo<CommunityClient>(() => ({
    async groups() {
      return state.channels.filter(channel => visible(channel,person)).map(channel => ({
        ...channel, moderator:mod(channel,person),canPost:mod(channel,person)||person.role==="student"&&!channel.staffOnly,
        unread:state.posts.filter(post => post.channel===channel.id&&!post.hidden&&post.authorId!==person.id&&
          (!post.parentId||!state.posts.find(root => root.id===post.parentId)?.hidden)&&post.createdAt>(state.receipts[`${person.id}:${channel.id}`]??"")).length,
      }));
    },
    async feed(id,query,before) {
      const channel=state.channels.find(item => item.id===id);
      if (!channel || !visible(channel,person)) return deny();
      const staff=mod(channel,person);
      function authorName(post: Post) { return post.anonymous&&!staff ? "Anonymous learner" : personas.find(item => item.id===post.authorId)?.name ?? "School member"; }
      const posts=state.posts.filter(item => item.channel===id);
      return {
        posts: posts.filter(item => (staff||!item.hidden&&(!item.parentId||!posts.find(root => root.id===item.parentId)?.hidden))&&
          (!before||item.createdAt<before)&&item.body.toLowerCase().includes(query.toLowerCase()))
          .sort((a,b) => b.createdAt.localeCompare(a.createdAt)).slice(0,50).map(post => ({
            id:post.id,parentId:post.parentId,author:authorName(post),body:post.body,kind:post.kind,anonymous:post.anonymous,
            pinned:post.pinned,hidden:post.hidden,createdAt:post.createdAt,
            acknowledged:state.acknowledgements[post.id]?.includes(person.id)??false,
            acknowledgements:staff&&post.kind==="announcement"?state.acknowledgements[post.id]?.length??0:null,
          })),
        resources:state.resources.filter(item => item.channel===id).map(item => ({ id:item.id,title:item.title,chapter:item.chapter,category:item.category,size:item.size })),
        reports:staff ? state.reports.flatMap(item => {
          const post=posts.find(entry => entry.id===item.postId);
          return post ? [{ id:item.id,postId:post.id,reason:item.reason,body:post.body,author:authorName(post) }] : [];
        }) : [],
      };
    },
    async calendar() { return state.events.filter(item => state.channels.some(channel => channel.id===item.channelId&&visible(channel,person,true))&&
      (!item.postId||!state.posts.find(post => post.id===item.postId)?.hidden)); },
    async audit() { return person.role==="admin" ? state.audit : deny(); },
    async mutate(action,payload) { setState(simulate(state,person,action,payload)); },
    async download(id) {
      const file=state.resources.find(item => item.id===id);
      if (!file || !state.channels.some(channel => channel.id===file.channel&&visible(channel,person))) return deny();
      downloadDemoPdf(file.data);
    },
  }),[person,state]);
  return <>
    <label className="field-label">Fictional community profile<select value={person.id} onChange={event => {
      const next=personas.find(item => item.id===event.target.value);
      if (next) setPerson(next);
    }}>{personas.map(item => <option key={item.id} value={item.id}>{item.name} · {item.role}{item.division ? ` · Division ${item.division.toUpperCase()}` : ""}</option>)}</select></label>
    <CommunityWorkspace key={person.id} account={person} client={client} divisions={divisions} offers={offers} initialCalendar={person.role==="parent"} />
  </>;
}
