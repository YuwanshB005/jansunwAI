import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { clearChat } from "../utilities/chat-storage";
import { AlertCircle, CheckCircle2, ChevronLeft, FileText, Info, UploadCloud } from "lucide-react";
import { DEPARTMENTS } from "../ui/departments";

const MAX_DESCRIPTION = 5000;

const GrievanceForm = () => {
  const { department } = useParams();
  const [category, setCategory] = useState("");
  const [subcategory, setSubcategory] = useState("");
  const [description, setDescription] = useState("");
  const [remarks, setRemarks] = useState("");
  const [file, setFile] = useState(null);
  const [categories, setCategories] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);
  const [filed, setFiled] = useState(null);
  // null while checking the session; then the logged-in citizen.
  const [account, setAccount] = useState(null);
  const navigate = useNavigate();
  const known = DEPARTMENTS.find((item) => item.name === department);
  const Icon = known?.icon;

  // Filing needs an account: send visitors to the login page first, and show
  // logged-in citizens which account the grievance will be filed under.
  useEffect(() => {
    let active = true;
    fetch("/api/local/user/username", { credentials: "include" })
      .then(async (response) => {
        if (!active) return;
        // 401: no session; 404: the session belongs to an account that no longer exists.
        if (response.status === 401 || response.status === 404) return navigate("/login");
        setAccount(response.ok ? await response.json() : {});
      })
      // The server still refuses unauthenticated submissions.
      .catch(() => { if (active) setAccount({}); });
    return () => { active = false; };
  }, [navigate]);

  async function logOut() {
    await fetch("/api/local/user/logout", { credentials: "include" }).catch(() => {});
    clearChat();
    navigate("/login");
  }

  // Each department has its own categories and subcategories.
  useEffect(() => {
    let active = true;
    fetch("/api/local/departments")
      .then((response) => (response.ok ? response.json() : []))
      .then((departments) => {
        if (active) setCategories(departments.find((d) => d.name === department)?.categories || {});
      })
      .catch(() => { if (active) setCategories({}); });
    return () => { active = false; };
  }, [department]);

  async function handleSubmit(e) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      // Step 1: upload the supporting PDF, if one was chosen.
      let fileName;
      if (file) {
        const upload = new FormData();
        upload.append("file", file);
        const uploadResponse = await fetch("/api/local/upload", { method: "POST", body: upload, credentials: "include" });
        const uploadResult = await uploadResponse.json().catch(() => ({}));
        if (uploadResponse.status === 401) {
          navigate("/login");
          return;
        }
        if (uploadResponse.status !== 201) {
          setError(uploadResult.error || "The PDF could not be uploaded. Choose a PDF of up to 4 MB.");
          return;
        }
        fileName = uploadResult.filename;
      }

      // Step 2: file the grievance (the server flags possible spam for review).
      const response = await fetch("/api/local/grievance", {
        method: "POST",
        body: JSON.stringify({ department, category, subcategory, description, remarks, fileName }),
        headers: { "Content-Type": "application/json" },
        credentials: "include",
      });
      if (response.status === 201) {
        const result = await response.json().catch(() => ({}));
        setFiled(result.grievanceCode || "");
        window.scrollTo?.({ top: 0 });
      } else if (response.status === 401) {
        navigate("/login");
      } else {
        const result = await response.json().catch(() => ({}));
        setError(result.error || "The grievance could not be filed. Check the details and try again.");
      }
    } catch {
      setError("Could not reach the server. Try again in a moment.");
    } finally {
      setSubmitting(false);
    }
  }

  const mainCategories = Object.keys(categories);

  if (filed !== null) {
    return (
      <div className="mx-auto max-w-2xl">
        <div className="card overflow-hidden text-center">
          <div className="on-night relative bg-night px-8 py-10 text-white">
            <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-ok text-white"><CheckCircle2 size={30} aria-hidden /></span>
            <h1 className="mt-5 text-[2rem] font-bold">Grievance filed</h1>
            {filed && (
              <>
                <p className="mt-3 text-mute-on-night">Your registration number</p>
                <p className="nums mt-1 inline-block rounded-xl border border-white/15 bg-white/5 px-4 py-2 text-[1.5rem] font-bold tracking-tight" role="status">{filed}</p>
              </>
            )}
          </div>
          <div className="p-8 text-left">
            <h2 className="text-lg font-bold">What happens next</h2>
            <p className="mt-2 text-sub">
              Officers of <strong className="text-text">{department}</strong> will review it. Each status change appears in your account.
              Keep the registration number to track it without logging in.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link to="/account" className="btn btn-primary">Go to your account</Link>
              {filed && <Link to={`/track?code=${encodeURIComponent(filed)}`} className="btn btn-outline">Track this grievance</Link>}
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div>
      <Link to="/file" className="inline-flex items-center gap-1 font-semibold no-underline"><ChevronLeft size={17} aria-hidden /> All departments</Link>

      <div className="mt-5 mb-8 flex items-center gap-4">
        {known && <span className="eyebrow-icon h-14 w-14" style={{ background: known.tint, color: known.ink }}><Icon size={26} aria-hidden /></span>}
        <div>
          <h1 className="text-[1.9rem] font-bold sm:text-[2.2rem]">{department}</h1>
          <p className="mt-1 text-sub">Tell the department what went wrong. Officers read every grievance.</p>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <form onSubmit={handleSubmit} className="card space-y-6 p-6 sm:p-8">
          {account?.email && (
            <p className="alert alert-info">
              <Info size={18} className="mt-0.5 flex-none text-peacock-dark" aria-hidden />
              <span>Filing as <strong>{account.name}</strong> ({account.email}).{" "}
                <button type="button" onClick={logOut} className="cursor-pointer font-semibold text-peacock-dark underline">Not you? Log out</button>
              </span>
            </p>
          )}
          {error && <p role="alert" className="alert alert-error"><AlertCircle size={18} className="mt-0.5 flex-none text-bad" aria-hidden />{error}</p>}

          <div className="grid gap-5 sm:grid-cols-2">
            <div>
              <label htmlFor="grievance-category" className="label">What is it about?</label>
              <select id="grievance-category" value={category} required className="field"
                onChange={(e) => { setCategory(e.target.value); setSubcategory(""); }}>
                <option value="" disabled>Choose a category</option>
                {mainCategories.map((cat) => <option key={cat} value={cat}>{cat}</option>)}
              </select>
            </div>
            <div>
              <label htmlFor="grievance-subcategory" className="label">Which best describes it?</label>
              <select id="grievance-subcategory" value={subcategory} required className="field" disabled={!category}
                onChange={(e) => setSubcategory(e.target.value)}>
                <option value="" disabled>{category ? "Choose one" : "Choose a category first"}</option>
                {category && categories[category]?.map((subcat) => <option key={subcat} value={subcat}>{subcat}</option>)}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="grievance-description" className="label">Describe what happened</label>
            <span id="grievance-description-hint" className="hint">Include dates, places, amounts and reference numbers, such as an article or account number.</span>
            <textarea id="grievance-description" aria-describedby="grievance-description-hint" value={description} required
              maxLength={MAX_DESCRIPTION} rows={7} className="field" onChange={(e) => setDescription(e.target.value)} />
            <p className="nums mt-1.5 text-right text-sub" style={{ fontSize: "0.8rem" }}>{MAX_DESCRIPTION - description.length} characters left</p>
          </div>

          <div>
            <label htmlFor="grievance-remarks" className="label">Anything else the officer should know? <span className="font-normal text-sub">(optional)</span></label>
            <input id="grievance-remarks" type="text" value={remarks} maxLength={1000} className="field" onChange={(e) => setRemarks(e.target.value)} />
          </div>

          <div>
            <span className="label">Supporting document <span className="font-normal text-sub">(optional)</span></span>
            <label htmlFor="grievance-file"
              className="flex cursor-pointer items-center gap-4 rounded-xl border border-dashed border-line-strong bg-canvas/60 px-4 py-4 transition-colors hover:border-peacock hover:bg-peacock-wash">
              <span className="eyebrow-icon bg-white text-peacock-dark">{file ? <FileText size={20} aria-hidden /> : <UploadCloud size={20} aria-hidden />}</span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold">{file ? file.name : "Choose a PDF"}</span>
                <span className="block text-sub" style={{ fontSize: "0.85rem" }}>{file ? `${(file.size / 1024 / 1024).toFixed(2)} MB` : "One PDF, up to 4 MB: a receipt, letter or bill"}</span>
              </span>
              <span className="btn btn-outline py-1.5">Browse</span>
            </label>
            <input id="grievance-file" type="file" accept="application/pdf" className="sr-only" onChange={(e) => setFile(e.target.files[0])} />
          </div>

          <div className="flex justify-end border-t border-line pt-6">
            <button type="submit" disabled={submitting || !account} className="btn btn-primary px-6 py-3">
              {submitting ? "Filing your grievance…" : "Submit grievance"}
            </button>
          </div>
        </form>

        <aside className="h-fit space-y-4">
          <div className="card p-5">
            <h2 className="font-bold">Before you submit</h2>
            <ul className="mt-3 space-y-3 text-sub" style={{ fontSize: "0.92rem" }}>
              {[`Only officers of ${department} can see your name and details.`, "You get a registration number straight away.", "You can write in English or Hindi."].map((point) => (
                <li key={point} className="flex gap-2.5"><CheckCircle2 size={17} className="mt-0.5 flex-none text-peacock" aria-hidden />{point}</li>
              ))}
            </ul>
          </div>
          <Link to="/assistant" className="card flex items-center gap-3 p-5 no-underline hover:border-line-strong">
            <span className="eyebrow-icon bg-[#efe9ff] text-[#6a46d1]"><Info size={19} aria-hidden /></span>
            <span><span className="block font-bold text-text">Not the right department?</span><span className="block text-sub" style={{ fontSize: "0.88rem" }}>Ask the assistant where it belongs.</span></span>
          </Link>
        </aside>
      </div>
    </div>
  );
};

export default GrievanceForm;
