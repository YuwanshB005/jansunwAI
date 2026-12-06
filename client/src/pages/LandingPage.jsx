import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowRight, Building2, Check, ChevronRight, Languages, Radar, ShieldCheck, Sparkles, FilePlus2, History, KeyRound } from "lucide-react";
import { DEPARTMENTS, fileLink } from "../ui/departments";
import StatusTag from "../ui/StatusTag";
import { CLOSED_STATUSES } from "../ui/statuses";
import { useSession } from "../app/session";
import DemoButton from "../ui/DemoButton";

const STEPS = ["Filed", "Under review", "Investigation", "Resolved"];
const STEP_OF = { "Complaint Filed": 0, "Under Review": 1, "Investigation": 2, "Resolution Provided": 3, "Resolved": 3 };

const EXAMPLE = {
  grievanceCode: "GRV-1796491709257-947A4810",
  department: "Posts", category: "Delivery", subcategory: "Not delivered", currentStatus: "Under Review",
};
const EXAMPLE_COUNTS = { filed: 3, open: 2, closed: 1 };

const floating = { boxShadow: "var(--shadow-float)" };

function ExampleTag({ dark }) {
  return (
    <span className={`rounded-full px-2 py-0.5 font-semibold ${dark ? "bg-white/10 text-mute-on-night" : "bg-idle-wash text-idle"}`}
      style={{ fontSize: "0.7rem" }}>Example</span>
  );
}

// The citizen's own grievances when logged in; null while loading or logged out.
function useMyGrievances(user) {
  const [state, setState] = useState(null);
  useEffect(() => {
    if (!user) { setState(null); return undefined; }
    let active = true;
    Promise.all([
      fetch("/api/local/grievance", { credentials: "include" }).then((r) => (r.ok ? r.json() : [])),
      // Unread counts only: opening the conversation itself would mark messages as read.
      fetch("/api/local/grievance/conversation/citizen/unread", { credentials: "include" }).then((r) => (r.ok ? r.json() : {})).catch(() => ({})),
    ]).then(([grievances, unread]) => { if (active) setState({ grievances, unread }); })
      .catch(() => { if (active) setState({ grievances: [], unread: {} }); });
    return () => { active = false; };
  }, [user]);
  return state;
}

function Progress({ status }) {
  const rejected = status === "Rejected";
  const reached = rejected ? 0 : STEP_OF[status] ?? 0;
  const finished = reached === 3;
  return (
    <ol className="mt-5 grid grid-cols-4 gap-1.5" aria-label="Progress">
      {STEPS.map((step, index) => {
        const done = index < reached || (finished && index === reached);
        const current = index === reached && !finished && !rejected;
        return (
          <li key={step}>
            <span aria-hidden className={`block h-1.5 rounded-full ${done ? "bg-peacock" : current ? "bg-marigold" : "bg-line"}`} />
            <span className={`mt-2 block leading-tight ${done || current ? "font-semibold text-text" : "text-sub"}`} style={{ fontSize: "0.75rem" }}>
              {done && <Check size={11} className="mr-0.5 inline text-peacock" aria-hidden />}{step}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

// The hero's product preview: your real grievances when logged in, a labelled
// example otherwise.
function ProductPreview() {
  const { user } = useSession();
  const mine = useMyGrievances(user);
  const real = Boolean(user && mine);
  const latest = real ? mine.grievances[0] : EXAMPLE;
  const counts = real ? {
    filed: mine.grievances.length,
    open: mine.grievances.filter((g) => !CLOSED_STATUSES.includes(g.currentStatus)).length,
    closed: mine.grievances.filter((g) => CLOSED_STATUSES.includes(g.currentStatus)).length,
  } : EXAMPLE_COUNTS;
  const dept = latest && (DEPARTMENTS.find((d) => d.name === latest.department) || DEPARTMENTS[0]);
  const unread = real && latest ? mine.unread[latest.grievanceCode] || 0 : 0;

  // Still checking the session or loading your grievances: no example flash.
  if (user === undefined || (user && !mine)) {
    return (
      <div className="relative mx-auto w-full max-w-[520px] lg:pb-28" aria-busy="true" aria-label="Loading your grievances">
        <div className="relative z-10 space-y-4 rounded-2xl bg-white p-6 lg:mt-12" style={floating}>
          {[60, 85, 40].map((width) => <div key={width} className="h-3 animate-pulse rounded-full bg-line" style={{ width: `${width}%` }} />)}
          <div className="h-20 animate-pulse rounded-xl bg-canvas" />
        </div>
      </div>
    );
  }

  return (
    <div className={`relative mx-auto w-full max-w-[520px] ${real ? "lg:pb-44" : "lg:pb-28"}`}>
      {latest ? (
        <div className="rise relative z-10 rounded-2xl bg-white p-5 text-text sm:p-6 lg:mt-12" style={{ "--delay": "120ms", ...floating }}>
          <p className="flex items-center gap-2 lg:pr-28">
            {real ? <span className="text-sub" style={{ fontSize: "0.8rem" }}>Your latest grievance</span> : <ExampleTag />}
          </p>
          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
            {real ? (
              <Link to={`/account/grievances/${encodeURIComponent(latest.grievanceCode)}`} className="nums font-semibold tracking-tight text-text">
                {latest.grievanceCode}
              </Link>
            ) : <p className="nums font-semibold tracking-tight">{latest.grievanceCode}</p>}
            <StatusTag status={latest.currentStatus} />
          </div>
          <p className="mt-2 flex items-center gap-2 text-sub" style={{ fontSize: "0.9rem" }}>
            <span className="flex h-6 w-6 flex-none items-center justify-center rounded-md" style={{ background: dept.tint, color: dept.ink }}><dept.icon size={14} aria-hidden /></span>
            <span className="truncate">{[latest.department, latest.category, latest.subcategory].filter(Boolean).join(" › ")}</span>
          </p>

          <Progress status={latest.currentStatus} />

          {real ? (
            <Link to={`/account/grievances/${encodeURIComponent(latest.grievanceCode)}`}
              className="mt-5 flex items-center justify-between gap-3 rounded-xl bg-canvas p-4 text-text no-underline hover:bg-peacock-wash hover:text-text">
              <span style={{ fontSize: "0.9rem" }}>
                {unread ? <><b>{unread} new {unread === 1 ? "message" : "messages"}</b> from the officer</> : "No new messages from the officer"}
              </span>
              <ChevronRight size={17} className="flex-none text-sub" aria-hidden />
            </Link>
          ) : (
            <div className="mt-5 rounded-xl bg-canvas p-4">
              <p className="flex items-center gap-1.5 font-semibold text-peacock-dark" style={{ fontSize: "0.8rem" }}>
                <Sparkles size={14} aria-hidden /> AI summary for the officer
              </p>
              <p className="mt-1.5 text-sub" style={{ fontSize: "0.88rem" }}>
                Speed Post article EM482913765IN with original certificates has been stuck since 5 November. The citizen asks for it to be traced within 7 days.
              </p>
            </div>
          )}
        </div>
      ) : (
        <div className="rise relative z-10 rounded-2xl bg-white p-6 text-text lg:mt-12" style={{ "--delay": "120ms", ...floating }}>
          <p className="text-lg font-bold">No grievances yet</p>
          <p className="mt-1 text-sub">When you file one, it appears here with its progress and any messages from the officer.</p>
          <Link to="/file" className="btn btn-primary mt-5">File your first grievance</Link>
        </div>
      )}

      <div className="rise absolute -top-2 right-0 z-20 hidden w-52 rounded-xl border border-white/10 bg-night-2/95 p-4 text-white backdrop-blur sm:block lg:-right-4"
        style={{ "--delay": "320ms", ...floating }}>
        <p className="flex items-center justify-between gap-2 text-mute-on-night" style={{ fontSize: "0.75rem" }}>
          {real ? "Your grievances" : "Example account"}{!real && <ExampleTag dark />}
        </p>
        <div className="mt-2 grid grid-cols-3 gap-2">
          {[[counts.filed, "filed"], [counts.open, "open"], [counts.closed, "closed"]].map(([value, label]) => (
            <div key={label}>
              <p className="nums text-2xl leading-none font-bold">{value}</p>
              <p className="mt-1 text-mute-on-night" style={{ fontSize: "0.72rem" }}>{label}</p>
            </div>
          ))}
        </div>
      </div>

      <div className="rise relative z-20 mt-4 rounded-xl border border-white/10 bg-night-2/95 p-4 text-white backdrop-blur lg:absolute lg:bottom-0 lg:-left-10 lg:mt-0 lg:w-72"
        style={{ "--delay": "520ms", ...floating }}>
        <p className="flex items-center justify-between gap-2 text-peacock-bright" style={{ fontSize: "0.75rem" }}>
          <span className="flex items-center gap-1.5"><Sparkles size={13} aria-hidden /> Assistant</span>
          <ExampleTag dark />
        </p>
        <p className="mt-2 ml-auto w-fit max-w-[90%] rounded-lg rounded-br-sm bg-peacock px-3 py-1.5" style={{ fontSize: "0.85rem" }} lang="hi">
          पार्सल नहीं मिला, कौन सा विभाग?
        </p>
        <p className="mt-2 max-w-[92%] rounded-lg rounded-bl-sm bg-night-3 px-3 py-1.5" style={{ fontSize: "0.85rem" }}>
          Choose <b>Posts</b>, then <b>Delivery</b> and <b>Not delivered</b>.
        </p>
        {real && <Link to="/assistant" className="mt-3 inline-flex items-center gap-1 font-semibold text-peacock-bright" style={{ fontSize: "0.85rem" }}>Ask your own question <ChevronRight size={14} aria-hidden /></Link>}
      </div>
    </div>
  );
}

function TrackInline() {
  const [code, setCode] = useState("");
  const navigate = useNavigate();
  return (
    <form className="mt-5 flex gap-2" onSubmit={(event) => {
      event.preventDefault();
      if (code.trim()) navigate(`/track?code=${encodeURIComponent(code.trim())}`);
    }}>
      <label htmlFor="home-track" className="sr-only">Registration number</label>
      <input id="home-track" className="field nums" placeholder="GRV-…" value={code} onChange={(e) => setCode(e.target.value)} spellCheck={false} autoComplete="off" />
      <button type="submit" className="btn btn-primary">Track</button>
    </form>
  );
}

const JOURNEY = [
  { icon: FilePlus2, title: "File it", text: "Pick the department, describe what happened, attach a PDF." },
  { icon: KeyRound, title: "Get your number", text: "A registration number appears the moment you submit." },
  { icon: History, title: "Watch it move", text: "Officers record every step, with their name and the time." },
  { icon: Check, title: "Get an answer", text: "It closes with a resolution, and you see the outcome." },
];

// Logged-out visitors can look around with the shared demo account.
function DemoInvite() {
  const { user } = useSession();
  if (user !== null) return null;
  return (
    <div className="mt-4 text-mute-on-night" style={{ fontSize: "0.92rem" }}>
      Just looking?{" "}
      <DemoButton className="cursor-pointer font-semibold text-peacock-bright underline decoration-2 underline-offset-4 hover:text-white">
        Explore the demo account
      </DemoButton>
    </div>
  );
}

const LandingPage = () => (
  <div className="space-y-16">
    <section className="on-night relative overflow-hidden rounded-[28px] bg-night px-6 py-12 text-white sm:px-10 lg:px-14 lg:py-16">
      <div aria-hidden className="pointer-events-none absolute inset-0"
        style={{
          backgroundImage: "linear-gradient(rgba(255,255,255,.05) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,.05) 1px, transparent 1px)",
          backgroundSize: "44px 44px",
          maskImage: "radial-gradient(ellipse at 75% 45%, black 20%, transparent 70%)",
          WebkitMaskImage: "radial-gradient(ellipse at 75% 45%, black 20%, transparent 70%)",
        }} />
      <div aria-hidden className="pointer-events-none absolute -top-40 right-[-10%] h-[520px] w-[520px] rounded-full opacity-60 blur-3xl"
        style={{ background: "radial-gradient(circle, rgba(43,198,198,.35), transparent 65%)" }} />

      <div className="relative grid items-center gap-14 lg:grid-cols-[1fr_1.05fr]">
        <div>
          <p className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3 py-1 text-mute-on-night" style={{ fontSize: "0.82rem" }}>
            <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-peacock-bright" /> Open to every citizen, in English and Hindi
          </p>
          <h1 className="mt-6 text-[2.7rem] leading-[1.02] font-bold tracking-[-0.035em] sm:text-[3.6rem]">
            Every grievance, answered in the open.
          </h1>
          <p className="mt-5 max-w-lg text-[1.1rem] text-mute-on-night">
            File with eight government departments, attach your documents, and watch officers move it to a resolution, one recorded step at a time.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link to="/file" className="btn btn-primary px-5 py-3 text-[1rem]">File a grievance <ArrowRight size={17} aria-hidden /></Link>
            <Link to="/track" className="btn btn-ghost-night px-5 py-3 text-[1rem]"><Radar size={17} aria-hidden /> Track one</Link>
          </div>
          <DemoInvite />
          <ul className="mt-10 grid gap-4 text-mute-on-night sm:grid-cols-3" style={{ fontSize: "0.88rem" }}>
            <li className="flex items-center gap-2"><Building2 size={17} className="text-peacock-bright" aria-hidden /> 8 departments</li>
            <li className="flex items-center gap-2"><Languages size={17} className="text-peacock-bright" aria-hidden /> English and Hindi</li>
            <li className="flex items-center gap-2"><ShieldCheck size={17} className="text-peacock-bright" aria-hidden /> Private to the department</li>
          </ul>
        </div>
        <ProductPreview />
      </div>
    </section>

    <section aria-labelledby="actions">
      <h2 id="actions" className="text-[1.6rem] font-bold">What do you need to do?</h2>
      <div className="mt-5 grid gap-4 lg:grid-cols-[1.3fr_1fr_1fr]">
        <Link to="/file" className="card group relative overflow-hidden p-6 no-underline transition-shadow hover:shadow-lg">
          <span className="eyebrow-icon bg-peacock text-white"><FilePlus2 size={20} aria-hidden /></span>
          <h3 className="mt-4 text-xl font-bold text-text">File a grievance</h3>
          <p className="mt-1 text-sub">Choose the department, describe the problem, and attach a PDF of up to 4 MB.</p>
          <div className="mt-5 flex flex-wrap gap-1.5" aria-hidden>
            {DEPARTMENTS.map(({ name, icon: Icon, tint, ink }) => (
              <span key={name} className="flex h-8 w-8 items-center justify-center rounded-lg" style={{ background: tint, color: ink }}><Icon size={16} /></span>
            ))}
          </div>
          <p className="mt-5 flex items-center gap-1 font-semibold text-peacock-dark">Choose a department <ChevronRight size={17} className="transition-transform group-hover:translate-x-0.5" aria-hidden /></p>
        </Link>

        <div className="card p-6">
          <span className="eyebrow-icon bg-marigold-wash text-warn"><Radar size={20} aria-hidden /></span>
          <h3 className="mt-4 text-xl font-bold">Track a grievance</h3>
          <p className="mt-1 text-sub">Enter the registration number. No login needed.</p>
          <TrackInline />
        </div>

        <div className="card p-6">
          <span className="eyebrow-icon bg-[#efe9ff] text-[#6a46d1]"><Sparkles size={20} aria-hidden /></span>
          <h3 className="mt-4 text-xl font-bold">Ask the assistant</h3>
          <p className="mt-1 text-sub">Not sure where it belongs? Ask by typing, or speak in Hindi.</p>
          <ul className="mt-4 space-y-2">
            {["Which department handles a wrong income tax demand?", "मेरी पेंशन खाते में नहीं आई"].map((example) => (
              <li key={example}>
                <Link to={`/assistant?q=${encodeURIComponent(example)}`}
                  className="block rounded-lg border border-line px-3 py-2 text-text no-underline hover:border-peacock hover:bg-peacock-wash hover:text-text"
                  style={{ fontSize: "0.88rem" }}>{example}</Link>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>

    <section aria-labelledby="departments">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="departments" className="text-[1.6rem] font-bold">Departments</h2>
          <p className="mt-1 text-sub">Your grievance goes straight to that department&apos;s officers. No one else can see your details.</p>
        </div>
        <Link to="/file" className="font-semibold">View all</Link>
      </div>
      <ul className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {DEPARTMENTS.map(({ name, icon: Icon, about, tint, ink }) => (
          <li key={name}>
            <Link to={fileLink(name)} className="card group flex h-full flex-col p-5 no-underline transition-[border-color,box-shadow] hover:border-line-strong hover:shadow-md">
              <span className="eyebrow-icon" style={{ background: tint, color: ink }}><Icon size={20} aria-hidden /></span>
              <span className="mt-4 font-bold text-text">{name}</span>
              <span className="mt-1 flex-1 text-sub" style={{ fontSize: "0.88rem" }}>{about}</span>
              <span className="mt-4 flex items-center gap-1 font-semibold text-peacock-dark opacity-80 group-hover:opacity-100" style={{ fontSize: "0.88rem" }}>
                File here <ChevronRight size={15} aria-hidden />
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>

    <section aria-labelledby="journey" className="card overflow-hidden">
      <div className="grid lg:grid-cols-[300px_1fr]">
        <div className="border-b border-line bg-canvas/60 p-7 lg:border-r lg:border-b-0">
          <h2 id="journey" className="text-[1.6rem] font-bold">From filing to answer</h2>
          <p className="mt-2 text-sub">Four steps, all visible in your account. Nothing happens to your grievance without being recorded.</p>
          <Link to="/how-it-works" className="mt-5 inline-flex items-center gap-1 font-semibold">How it works <ChevronRight size={16} aria-hidden /></Link>
        </div>
        <ol className="grid gap-px bg-line sm:grid-cols-2 xl:grid-cols-4">
          {JOURNEY.map(({ icon: Icon, title, text }, index) => (
            <li key={title} className="bg-white p-6">
              <div className="flex items-center gap-3">
                <span className="nums flex h-7 w-7 items-center justify-center rounded-full bg-night font-semibold text-white" style={{ fontSize: "0.8rem" }}>{index + 1}</span>
                <Icon size={18} className="text-peacock-dark" aria-hidden />
              </div>
              <h3 className="mt-4 font-bold">{title}</h3>
              <p className="mt-1 text-sub" style={{ fontSize: "0.9rem" }}>{text}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  </div>
);

export default LandingPage;
