"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Bell, BellOff, BookOpen, Check, ChevronLeft, Download, Flag, GraduationCap,
  Megaphone, MoreHorizontal, Paperclip, Pin, Reply, Search, Send, ShieldCheck, Users, X } from "lucide-react";
import { Brand, LanguagePicker } from "./ui";
import type { Role } from "@/lib/catalog";
import type { Locale } from "@/lib/i18n";
import { copy } from "@/lib/messenger-copy";
import { checkCommunityText } from "@/lib/community";
import { messenger, type Format, type Message, type Reaction, type Room } from "@/lib/messenger";
import s from "./messenger.module.css";

type Labels = typeof copy.en;
const icons = { division: Users, school: Megaphone, stream: GraduationCap, subject: BookOpen, family: ShieldCheck, staff: Users };
const reactions = { thanks: "🙏", agree: "👍", question: "❓" } as const;
const choices = Object.keys(reactions) as Reaction[];

function sample(t: Labels) {
  const rooms: Room[] = (["division","school","subject","stream"] as const).map((kind,i) => ({
    id: kind, kind, name: [t.className,t.school,t.math,t.science][i], moderator: false, writable: i !== 1,
    unread: i === 1 || i === 2 ? 1 : 0, notify: true, push: false, notification: i === 1 || i === 2 ? t.alerts : null,
  }));
  const history: Record<string,Message[]> = {};
  rooms.forEach((room,i) => {
    history[room.id] = [[t.first,t.second,t.third,t.fourth],[t.notice],[t.sum],[t.lab]][i].map((body,j): Message => ({
      id: room.id + j, body, author: j === 3 ? t.learner : t.teacher, mine: j === 1,
      sent: "2030-07-12T09:" + (10+j*3) + ":00+05:30", edited: null, format: null, reported: false,
      reply: j === 2 ? room.id + "1" : null, pinned: !i && !j,
      reaction: null, reactions: !i && !j ? {agree: 3} : {},
    })).reverse();
  });
  return { rooms, history };
}

type FamilyOption = {parent:string;student:string;staff:string;label:string};

function Provision({options,t,done}:{options:FamilyOption[];t:Labels;done:()=>void}){
  const [choice,choose]=useState("");
  const [status,setStatus]=useState("");
  const [reports,setReports]=useState<Awaited<ReturnType<typeof messenger<"reports">>>>([]);
  async function review(){
    try {
      const queue=await messenger("reports",{});
      setReports(queue);
      setStatus(queue.length?"":t.empty);
    } catch { setStatus(t.error); }
  }
  return <details className={s.admin}>
    <summary>{t.manage}</summary>
    <form onSubmit={async e=>{
      e.preventDefault();
      setStatus(t.loading);
      try {
        if(choice==="staff") await messenger("staff",{});
        else {
          const {parent,student,staff}=options[Number(choice)];
          await messenger("family",{parent,student,staff});
        }
        choose(""); setStatus(t.created); done();
      } catch { setStatus(t.error); }
    }}>
      <select required aria-label={t.pick} value={choice} onChange={e=>choose(e.target.value)}>
        <option value="">{t.pick}</option>
        <option value="staff">{t.staff}</option>
        {options.map((o,i)=><option key={i} value={i}>{o.label}</option>)}
      </select>
      <button>{t.create}</button>
    </form>
    <button onClick={review}>{t.review}</button>
    <p role="status">{status}</p>
    {reports.map(item=><div key={item.id}>
      <p>{item.body}</p>
      {(["resolve","remove"] as const).map(op=><button key={op} onClick={async()=>{
        if(!confirm(t[op]+"?")) return;
        try {
          await messenger(op,{id:item.id,room:item.room});
          await review(); done();
        } catch { setStatus(t.error); }
      }}>{t[op]}</button>)}
    </div>)}
  </details>;
}

export function Messenger({ demo = false, role, options }: { demo?: boolean; role: Role; options?:FamilyOption[] }) {
  const [locale, language] = useState<Locale>("en");
  const t = copy[locale];
  return <div className={s.surface} lang={locale}>
    <header className={s.top}><Brand /><LanguagePicker locale={locale} onChange={language} />
      <Link href={demo ? "/demo" : "/school"}><ArrowLeft size={16}/>{t.back}</Link></header>
    <Inbox key={demo ? locale : "live"} demo={demo} options={options} role={role} t={t} locale={locale}/>
  </div>;
}

function Inbox({ demo, role, t, locale, options }: { options?:FamilyOption[]; demo: boolean; role: Role; t: Labels; locale: Locale }) {
  const [fixtures, setFixtures] = useState(() => sample(t));
  const [live, setLive] = useState<Room[]>();
  const rooms = demo ? fixtures.rooms : live;
  const [active, select] = useState(demo ? "division" : "");
  const room = rooms?.find(r => r.id === active);
  const [filter, find] = useState("");
  const [alerts, toggle] = useState(false);
  const [offline, disconnect] = useState(false);
  const [failed, fail] = useState(false);
  const [revision, refresh] = useState(0);
  const [snapshot, update] = useState(0);

  useEffect(() => {
    if (demo) return;
    let closed = false, busy = false, pending = false;
    async function sync() {
      if (closed || !navigator.onLine) return;
      if (busy) { pending = true; return; }
      busy = true;
      try {
        const items = await messenger("rooms",{});
        if (closed) return;
        setLive(items);
        update(n => n + 1);
        fail(false);
      } catch {
        if (!closed) { setLive(undefined); fail(true); }
      } finally {
        busy = false;
        if (pending) { pending = false; void sync(); }
      }
    }
    function network() { disconnect(!navigator.onLine); void sync(); }
    network();
    window.addEventListener("online",network);
    window.addEventListener("offline",network);
    document.addEventListener("visibilitychange",network);
    const timer = setInterval(sync,15000);
    const events = typeof EventSource === "undefined" ? null : new EventSource("/api/messenger/events");
    if (events) events.onmessage = sync;
    return () => {
      closed = true;
      events?.close();
      clearInterval(timer);
      window.removeEventListener("online",network);
      window.removeEventListener("offline",network);
      document.removeEventListener("visibilitychange",network);
    };
  }, [demo,revision]);

  const visible = rooms?.filter(r => (!alerts || r.notification) && r.name.toLowerCase().includes(filter.trim().toLowerCase()));
  const count = rooms?.filter(r=>r.notification).length;
  function seen(id: string) {
    if (demo) setFixtures(f=>({...f,rooms:f.rooms.map(r=>r.id===id ? {...r,unread:0,notification:null}:r)}));
    else setLive(list=>list?.map(r=>r.id===id ? {...r,unread:0,notification:null}:r));
  }
  return <main id="main" className={s.shell} data-open={!!room}>
    {offline && <p className={s.banner} role="status">{t.offline}</p>}
    {failed && <p className={s.banner} role="alert">{t.error} <button onClick={()=>refresh(n=>n+1)}>{t.retry}</button></p>}
    <section className={s.list}>
      <div className={s.heading}><div><small>{demo ? t.demo : t.private}</small><h1>{t.title}</h1></div>
        <button aria-label={t.alerts+(count?" "+count:"")} aria-pressed={alerts} onClick={()=>toggle(!alerts)}><Bell size={19}/>{!!count && <b>{count}</b>}</button>
      </div>
      <label className={s.field}><Search size={17}/><input type="search" aria-label={t.find} placeholder={t.find} value={filter} onChange={e=>find(e.target.value)}/></label>
      {role==="admin" && options && <Provision options={options} t={t} done={()=>refresh(n=>n+1)}/>}
      <div className={s.rows}>
        {visible?.map(r=>{
          const Icon = icons[r.kind];
          return <button key={r.id} aria-current={r.id===active} onClick={()=>{ select(r.id); if(demo) seen(r.id); }}>
            <span className={s.avatar} data-kind={r.kind}><Icon size={21}/></span>
            <span><strong>{r.name}</strong><small>{r.name===t[r.kind]?t.locked:t[r.kind]}</small></span>
            {!!r.unread && <b aria-label={t.unread+" "+r.unread}>{r.unread}</b>}
          </button>;
        })}
        {!visible?.length && !failed && <p className={s.empty}>{rooms ? t.none : t.loading}</p>}
      </div>
      <small className={s.guard}><ShieldCheck size={17}/>{t.safe}</small>
    </section>
    {room ? <Chat key={room.id} {...{room,t,locale,role,demo,offline,snapshot,seen}}
      messages={fixtures.history[room.id]} back={()=>select("")}
      change={messages=>setFixtures(f=>({...f,history:{...f.history,[room.id]:messages}}))}
      mute={()=>setFixtures(f=>({...f,rooms:f.rooms.map(r=>r.id===room.id ? {...r,notify:!r.notify}:r)}))}
      reload={()=>refresh(n=>n+1)}/> : <div className={s.placeholder}><Send size={36}/>{t.pick}</div>}
  </main>;
}

type ChatProps = {
  room:Room; t:Labels; locale:Locale; role:Role; demo:boolean; offline:boolean; snapshot:number;
  messages:Message[]; change:(items:Message[])=>void; mute:()=>void; reload:()=>void; back:()=>void; seen:(id:string)=>void;
};

async function attachment(file:File) {
  const format = file.name.split(".").pop()?.toLowerCase().replace(/^jpeg$/,"jpg") as Format;
  if (!["jpg","png","pdf","txt"].includes(format) || !file.size || file.size>1048576) throw Error();
  const data = await new Promise<string>((resolve,reject)=>{
    const reader = new FileReader();
    reader.onload = ()=>resolve(String(reader.result).split(",")[1]);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
  return {format,data};
}

function Chat({room,t,locale,role,demo,offline,snapshot,messages,change,mute,back,seen,reload}:ChatProps) {
  const [query, search] = useState("");
  const [pinned, pins] = useState(false);
  const [body, write] = useState("");
  const [context, target] = useState<{message:Message;edit:boolean}>();
  const [menu, open] = useState("");
  const [file, attach] = useState<File>();
  const [items, setItems] = useState<Message[]>();
  const [error, warn] = useState<keyof Labels>();
  const [busy, block] = useState(false);
  const [revision, refresh] = useState(0);
  const [pages, paginate] = useState(1);
  const [failed, fail] = useState(false);
  const nonce = useRef("");
  const input = useRef<HTMLInputElement>(null);
  const log = useRef<HTMLDivElement>(null);
  const id = room.id;
  const readable = !query && !pinned;
  const view = demo ? messages.filter(m=>(!pinned || m.pinned) && m.body.toLowerCase().includes(query.toLowerCase())) : items;
  const newest = view?.[0]?.id;

  useEffect(()=>{
    if (demo || offline) return;
    let stale = false;
    const timer = setTimeout(async ()=>{
      try {
        const list:Message[] = [];
        for(let page=0;page<pages;page++){
          const batch = await messenger("history",{room:id,q:query,pinned,before:list.at(-1)?.id});
          if(stale) return;
          list.push(...batch);
          if(batch.length<40) break;
        }
        setItems(list);
        fail(false);
      } catch {
        if(!stale){ setItems(undefined); fail(true); }
      }
    },query ? 300 : 0);
    return ()=>{stale=true;clearTimeout(timer);};
  },[demo,id,snapshot,revision,query,pinned,offline,pages]);

  useEffect(()=>{
    if(log.current && newest) log.current.scrollTop=log.current.scrollHeight;
  },[newest]);

  const mark = useRef("");
  useEffect(()=>{
    if(demo || offline || !newest || !readable || !room.unread || document.hidden || mark.current===newest) return;
    mark.current=newest;
    void messenger("seen",{room:id,id:newest}).then(()=>seen(id)).catch(()=>{mark.current="";});
  },[demo,offline,newest,readable,room.unread,id,seen]);

  async function run(action:()=>Promise<void>){
    if(busy || offline) return;
    warn(undefined); block(true); open("");
    try { await action(); refresh(n=>n+1); }
    catch { warn("error"); }
    finally { block(false); }
  }
  function reset() { target(undefined); write(""); attach(undefined); nonce.current=""; }
  function submit(){
    if(!body.trim() || checkCommunityText(body)){ warn("invalid"); return; }
    void run(async()=>{
      const edit = context?.edit;
      const reply = context && !edit ? context.message.reply ?? context.message.id : undefined;
      if(demo){
        if(edit) change(messages.map(m=>m.id===context.message.id?{...m,body,edited:new Date().toISOString()}:m));
        else change([{id:crypto.randomUUID(),body,author:null,mine:true,sent:new Date().toISOString(),reply:reply??null,
          format:null,edited:null,reaction:null,reactions:{},reported:false,pinned:false},...messages]);
      } else if(edit) await messenger("edit",{room:id,id:context.message.id,body});
      else {
        nonce.current ||= crypto.randomUUID();
        const payload={room:id,nonce:nonce.current,body,reply};
        await messenger("send",file ? {...payload,...await attachment(file)} : payload);
      }
      reset(); search(""); pins(false); paginate(1);
    });
  }

  function act(m:Message, op:"remove"|"report"|"resolve"|"pin"|"download"|Reaction){
    const args={room:id,id:m.id};
    if(op==="remove" && !confirm(t.remove+"?")) return;
    void run(async()=>{
      if(op==="download"){
        const url=URL.createObjectURL(await messenger("download",args));
        const link=document.createElement("a");
        link.href=url; link.download="school-file."+m.format; link.click();
        setTimeout(()=>URL.revokeObjectURL(url),30000);
        return;
      }
      if(op==="remove" || op==="resolve" || op==="report"){
        if(!demo) await messenger(op,args);
        else change(op==="remove" ? messages.filter(x=>x.id!==m.id) :
          messages.map(x=>x.id===m.id?{...x,reported:op==="report"}:x));
        if(op==="report") warn("reported");
      } else if(op==="pin") await messenger("pin",{...args,value:!m.pinned});
      else {
        const reaction=m.reaction===op?null:op;
        if(!demo) await messenger("react",{...args,reaction});
        else {
          const counts={...m.reactions};
          if(m.reaction) counts[m.reaction]=(counts[m.reaction]??1)-1;
          if(reaction) counts[reaction]=(counts[reaction]??0)+1;
          change(messages.map(x=>x.id===m.id?{...x,reaction,reactions:counts}:x));
        }
      }
    });
  }
  const Icon=icons[room.kind];
  const time=new Intl.DateTimeFormat(locale+"-IN",{timeZone:"Asia/Kolkata",hour:"numeric",minute:"2-digit"});
  const date=new Intl.DateTimeFormat(locale+"-IN",{timeZone:"Asia/Kolkata",day:"numeric",month:"long",year:"numeric"});
  const rows=view?.slice().reverse();
  const locked=busy||offline;
  return <section className={s.chat} aria-label={room.name}>
    <div className={s.bar}>
      <button className={s.return} onClick={back} aria-label={t.back}><ChevronLeft/></button>
      <span className={s.avatar}><Icon size={20}/></span>
      <div><h2>{room.name}</h2><small>{demo?t.demo:t[room.kind]}</small></div>
      <button aria-label={t.pinned} aria-pressed={pinned} onClick={()=>{pins(!pinned);paginate(1);setItems(undefined);}}><Pin size={19}/></button>
      <button disabled={locked} aria-label={room.notify?t.mute:t.unmute} onClick={()=>run(async()=>{
        if(demo) mute();
        else { await messenger("preferences",{room:id,notify:!room.notify,push:room.push}); reload(); }
      })}>{room.notify?<Bell size={19}/>:<BellOff size={19}/>}</button>
    </div>
    <label className={s.field}><Search size={17}/><input type="search" maxLength={80} value={query} placeholder={t.search} aria-label={t.search}
      onChange={e=>{search(e.target.value);paginate(1);setItems(undefined);}}/></label>
    <div ref={log} className={s.log} role="log" tabIndex={0} aria-label={room.name}>
      {failed && <p role="alert">{t.error} <button onClick={()=>refresh(n=>n+1)}>{t.retry}</button></p>}
      {!failed && !rows?.length && <p className={s.empty}>{rows?t.empty:t.loading}</p>}
      {!demo && rows?.length===40*pages && <button onClick={()=>paginate(n=>n+1)}>{t.older}</button>}
      {rows?.map((m,i)=>{
        const sent=new Date(m.sent);
        const root=m.reply && rows.find(x=>x.id===m.reply);
        return <div key={m.id}>
          {(!i || date.format(sent)!==date.format(new Date(rows[i-1].sent))) && <p className={s.date}>{date.format(sent)}</p>}
          <article className={s.bubble} data-mine={m.mine}>
            <div className={s.meta}><strong>{m.mine?t.you:m.author}</strong>
              {m.pinned && <Pin size={14} aria-label={t.pinned}/>}
              {m.reported && <Flag size={15} aria-label={t.reported}/>}
              <button aria-label={t.more} aria-expanded={menu===m.id} onClick={()=>open(menu===m.id?"":m.id)}><MoreHorizontal size={18}/></button>
            </div>
            {m.reply && <blockquote>{root?root.body:t.reply}</blockquote>}
            <p>{m.body}</p>
            {m.format && <button onClick={()=>act(m,"download")}><Download size={16}/>{t.save} · {m.format.toUpperCase()}</button>}
            <div className={s.meta}>
              {choices.map(k=>!!m.reactions[k] && <button key={k} aria-label={t[k]+" "+m.reactions[k]} aria-pressed={m.reaction===k} onClick={()=>act(m,k)}>{reactions[k]} {m.reactions[k]}</button>)}
              {room.writable && <button aria-label={t.reply} onClick={()=>{reset();target({message:m,edit:false});input.current?.focus();}}><Reply size={15}/></button>}
              <time dateTime={m.sent}>{m.edited && t.edited+" "}{time.format(sent)}{m.mine && <Check size={15} aria-label={t.sent}/>}</time>
            </div>
            {menu===m.id && <div className={s.actions}>
              {choices.map(k=><button key={k} aria-pressed={m.reaction===k} onClick={()=>act(m,k)}>{reactions[k]} {t[k]}</button>)}
              {!m.mine && <button onClick={()=>act(m,"report")}>{t.report}</button>}
              {room.moderator && <button onClick={()=>act(m,"pin")}>{m.pinned?t.unpin:t.pin}</button>}
              {room.moderator && m.reported && <button onClick={()=>act(m,"resolve")}>{t.resolve}</button>}
              {m.mine && room.writable && <button onClick={()=>{reset();target({message:m,edit:true});write(m.body);open("");input.current?.focus();}}>{t.edit}</button>}
              {(room.moderator || m.mine) && <button onClick={()=>act(m,"remove")}>{t.remove}</button>}
            </div>}
          </article>
        </div>;
      })}
    </div>
    {error && <p className={s.note} role="status">{t[error]}</p>}
    {(context || file) && <div className={s.note}><span>{context && (context.edit?t.edit:t.reply)+" · "+context.message.body} {file?.name}</span>
      <button aria-label={t.cancel} onClick={reset}><X size={16}/></button></div>}
    {room.writable ? <form className={s.compose} onSubmit={e=>{e.preventDefault();submit();}}>
      {!demo && !context?.edit && (role==="admin"||role==="teacher") && <label title={t.file}><Paperclip size={20}/>
        <input type="file" aria-label={t.file} disabled={locked} accept=".jpg,.jpeg,.png,.pdf,.txt" className="sr-only"
          onChange={e=>{nonce.current="";attach(e.target.files?.[0]);e.target.value="";}}/></label>}
      <input ref={input} type="text" autoComplete="off" disabled={locked} aria-label={t.write} placeholder={t.write} maxLength={2000} value={body}
        onChange={e=>{nonce.current="";write(e.target.value);warn(undefined);}}/>
      <button aria-label={t.send} disabled={locked||!body.trim()}><Send size={19}/></button>
    </form> : <p className={s.note}>{t.locked}</p>}
  </section>;
}
