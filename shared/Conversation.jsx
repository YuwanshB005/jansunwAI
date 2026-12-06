import React, { useCallback, useEffect, useRef, useState } from "react";

async function request(url, body) {
  const r=await fetch(url,{credentials:"include",method:body?"POST":"GET",headers:body?{"Content-Type":"application/json"}:{},
    body:body?JSON.stringify(body):undefined});
  const data=await r.json();
  if(!r.ok) throw new Error(data.message || "Conversation unavailable.");
  return data;
}

export function useUnread(role, enabled=true) {
  const [counts,setCounts]=useState({});
  useEffect(()=>{
    if(!enabled)return;
    let active=true;
    const load=()=>request("/api/local/grievance/conversation/"+role+"/unread").then(data=>{if(active)setCounts(data);}).catch(()=>{});
    load();const timer=setInterval(load,30000);
    window.addEventListener("conversation-read",load);
    return ()=>{active=false;clearInterval(timer);window.removeEventListener("conversation-read",load);};
  },[role,enabled]);
  return enabled?counts:{};
}

export default function Conversation({code,officer=false,onUpdate,Tracker,Sources}) {
  const url="/api/local/grievance/conversation/"+(officer?"staff":"citizen")+"/"+encodeURIComponent(code);
  const [thread,setThread]=useState(null),[body,setBody]=useState(""),[error,setError]=useState(""),[busy,setBusy]=useState(false);
  const [sources,setSources]=useState([]), [resolving,setResolving]=useState(false);
  const sequence=useRef(0);
  const refresh=useCallback(async()=>{
    const id=++sequence.current;
    try {const result=await request(url);if(id===sequence.current){setThread(result);setError("");window.dispatchEvent(new Event("conversation-read"));}}
    catch(e){if(id===sequence.current)setError(e.message);}
  },[url]);
  useEffect(()=>{refresh();const t=setInterval(refresh,8000);return()=>{sequence.current++;clearInterval(t);};},[refresh]);
  async function act(action) {
    setError("");setBusy(true);
    try {
      if(action==="suggest"){const r=await request(url+"/suggest",{});setBody(r.answer);setSources(r.sources);}
      else {await request(url,{body,action,sources});setBody("");setSources([]);setResolving(false);await refresh();onUpdate?.(action);}
    } catch(e){setError(e.message);}finally{setBusy(false);}
  }
  return <section className="card space-y-4 p-5" aria-label="Citizen conversation">
    {!officer && thread && <><p className="font-bold">{thread.department} · {thread.currentStatus}</p><p>{thread.description}</p>
      {Tracker && <Tracker grievance={thread}/>}</>}
    <h2 className="text-lg font-bold">Conversation</h2>
    {error && <p role="alert" className="alert alert-error">{error}</p>}
    {thread?.messages?.length===0 && <p className="text-sub">No messages yet.</p>}
    {thread?.messages?.map(m=><article key={m._id} className="rounded-lg border border-line bg-canvas p-3">
      <p className="font-semibold">{m.authorName} · {m.sender}</p>
      {m.kind==="guidance"?<ul className="space-y-1">{m.steps.map((s,i)=><li key={i}><label><input type="checkbox"/> {s}</label></li>)}</ul>:
        <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">{m.body}</p>}
      <Sources sources={m.sources}/></article>)}
    <label className="label">Message<textarea className="field" rows={4} maxLength={2000} value={body} onChange={e=>setBody(e.target.value)}/></label>
    <Sources sources={sources}/>
    <div className="flex flex-wrap gap-2"><button className="btn btn-primary" disabled={busy||!body.trim()} onClick={()=>act("message")}>Send</button>
    {officer && <><button className="btn btn-outline" disabled={busy} onClick={()=>act("suggest")}>Suggest steps</button>
      <button className="btn btn-outline" disabled={busy} onClick={()=>setResolving(true)}>Resolve with guidance</button></>}
    {!officer && thread?.awaitingFeedback && <><button className="btn btn-outline" disabled={busy} onClick={()=>act("solved")}>This solved it</button>
      <button className="btn btn-outline" disabled={busy} onClick={()=>act("reopen")}>Still not solved</button></>}</div>
    {resolving && <div role="dialog" aria-label="Resolve with guidance" className="rounded-xl border border-line space-y-3 p-4">
      <label className="label">Resolution checklist, one step per line<textarea className="field" rows={4} maxLength={2000} value={body} onChange={e=>setBody(e.target.value)}/></label>
      <button className="btn btn-primary" disabled={busy||!body.trim()} onClick={()=>act("guidance")}>Send guidance and close</button>{" "}
      <button className="btn btn-outline" onClick={()=>setResolving(false)}>Cancel</button></div>}
  </section>;
}
