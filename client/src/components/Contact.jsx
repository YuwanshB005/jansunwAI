import { useState } from "react";
import { Link } from "react-router-dom";
import { AlertCircle, CheckCircle2, Clock, Mail, Newspaper, Phone } from "lucide-react";
import PageHeader from "../ui/PageHeader";

const EMPTY = { firstName: "", lastName: "", email: "", countryCode: "+91", phone: "", message: "" };

export default function Contact() {
  const [form, setForm] = useState(EMPTY);
  const [notice, setNotice] = useState(null);
  const [sending, setSending] = useState(false);

  const update = (field) => (event) => setForm((previous) => ({ ...previous, [field]: event.target.value }));

  async function handleSubmit(event) {
    event.preventDefault();
    setNotice(null);
    setSending(true);
    try {
      const response = await fetch("/api/local/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const result = await response.json().catch(() => ({}));
      if (response.ok) {
        setForm(EMPTY);
        setNotice({ ok: true, text: "Message sent. We reply to the email address you gave." });
      } else {
        setNotice({ ok: false, text: result.message || "Your message could not be sent. Try again." });
      }
    } catch {
      setNotice({ ok: false, text: "Could not reach the server. Try again in a moment." });
    } finally {
      setSending(false);
    }
  }

  return (
    <>
      <PageHeader icon={Mail} title="Contact" lede="Questions about the portal or your account. To complain about a department, file a grievance instead." />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <form className="card space-y-5 p-6 sm:p-8" onSubmit={handleSubmit}>
          {notice && (
            <p role="status" className={`alert ${notice.ok ? "alert-success" : "alert-error"}`}>
              {notice.ok ? <CheckCircle2 size={18} className="mt-0.5 flex-none text-ok" aria-hidden /> : <AlertCircle size={18} className="mt-0.5 flex-none text-bad" aria-hidden />}
              {notice.text}
            </p>
          )}
          <div className="grid gap-5 sm:grid-cols-2">
            <div>
              <label htmlFor="contact-first" className="label">First name</label>
              <input id="contact-first" type="text" value={form.firstName} onChange={update("firstName")} className="field" required maxLength={60} autoComplete="given-name" />
            </div>
            <div>
              <label htmlFor="contact-last" className="label">Last name <span className="font-normal text-sub">(optional)</span></label>
              <input id="contact-last" type="text" value={form.lastName} onChange={update("lastName")} className="field" maxLength={60} autoComplete="family-name" />
            </div>
          </div>
          <div className="grid gap-5 sm:grid-cols-2">
            <div>
              <label htmlFor="contact-email" className="label">Email address</label>
              <input id="contact-email" type="email" value={form.email} onChange={update("email")} className="field" required maxLength={200} autoComplete="email" />
            </div>
            <div>
              <label htmlFor="contact-phone" className="label">Phone <span className="font-normal text-sub">(optional)</span></label>
              <div className="flex gap-2">
                <select aria-label="Country code" value={form.countryCode} onChange={update("countryCode")} className="field w-24 flex-none">
                  <option value="+91">+91</option>
                  <option value="+62">+62</option>
                  <option value="+1">+1</option>
                </select>
                <input id="contact-phone" type="tel" value={form.phone} onChange={update("phone")} pattern="[0-9 -]{6,15}" title="Digits only" className="field" autoComplete="tel-national" />
              </div>
            </div>
          </div>
          <div>
            <label htmlFor="contact-message" className="label">How can we help?</label>
            <textarea id="contact-message" value={form.message} onChange={update("message")} className="field" rows="6" required maxLength={2000} />
          </div>
          <div className="flex justify-end border-t border-line pt-5">
            <button type="submit" disabled={sending} className="btn btn-primary">{sending ? "Sending…" : "Send message"}</button>
          </div>
        </form>

        <aside className="space-y-3">
          {[
            [Mail, "Email", <a key="e" href="mailto:grievances@uttarpradeshgovt.com">grievances@uttarpradeshgovt.com</a>],
            [Phone, "Phone", "+1 800-123-4567"],
            [Clock, "Hours", "Monday to Friday, 9 am to 6 pm"],
            [Newspaper, "Media enquiries", <a key="m" href="mailto:mediasupport@uttarpradeshgovt.com">mediasupport@uttarpradeshgovt.com</a>],
          ].map(([Icon, label, value]) => (
            <div key={label} className="card flex items-start gap-4 p-5">
              <span className="eyebrow-icon bg-peacock-wash text-peacock-dark"><Icon size={19} aria-hidden /></span>
              <div className="min-w-0"><p className="font-bold">{label}</p><p className="break-words text-sub">{value}</p></div>
            </div>
          ))}
          <p className="px-1 pt-2 text-sub" style={{ fontSize: "0.9rem" }}>Many questions are answered in <Link to="/help">Help and FAQs</Link>.</p>
        </aside>
      </div>
    </>
  );
}
