import { useEffect,useState } from "react";
import { Link } from "react-router-dom";
export default function SimilarCases({code}){
  const [rows,setRows]=useState(null),[error,setError]=useState("");
  useEffect(()=>{let active=true;setRows(null);setError("");
    fetch("/api/local/grievance/conversation/staff/"+encodeURIComponent(code)+"/similar",{credentials:"include"})
      .then(async r=>{if(!r.ok)throw Error();return r.json();}).then(data=>{if(active)setRows(data);})
      .catch(()=>{if(active)setError("Similar cases are unavailable.");});return()=>{active=false;};
  },[code]);
  return <section className="card p-5"><h2 className="text-lg font-bold">Similar cases</h2>
    {error || (rows===null ? "Loading…" : !rows.length && "No comparable cases available.")}
    {rows?.map(row=><article className="border-t border-line py-3" key={row.grievanceCode}>
      <Link to={"/grievance/"+row.grievanceCode}>{row.grievanceCode}</Link> · {row.currentStatus}
      <p>{row.description}</p>{row.steps?.length>0 && <div><strong>Resolution checklist</strong>
        <ul className="list-disc pl-5">{row.steps.map((s,i)=><li key={i}>{s}</li>)}</ul></div>}
    </article>)}</section>;
}
