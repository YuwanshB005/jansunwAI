import { useState } from "react";
import { Link } from "react-router-dom";

const FIELD_CLASS = "w-full p-4 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none";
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
        setNotice({ ok: true, text: "Thank you. Your message has been sent." });
      } else {
        setNotice({ ok: false, text: result.message || "Could not send your message. Please try again." });
      }
    } catch {
      setNotice({ ok: false, text: "Could not reach the server. Please try again." });
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-blue-100 flex items-center justify-center p-6">
      <div className="max-w-6xl w-full grid grid-cols-1 md:grid-cols-2 gap-8 bg-white rounded-2xl shadow-2xl p-8">
        {/* Left Section: Contact Information */}
        <div className="space-y-6">
          <h1 className="text-4xl font-extrabold text-gray-800">
            Get in Touch
          </h1>
          <p className="text-lg text-gray-600">
            Contact us through email, phone, or fill out the form below to submit your grievance. Our team will address your concerns promptly.
          </p>
          <div>
            <p className="text-lg text-gray-800 font-semibold">
              Email:
              <a href="mailto:grievances@uttarpradeshgovt.com" className="text-blue-600">
                grievances@uttarpradeshgovt.com
              </a>
            </p>

            <p className="text-lg text-gray-800 font-semibold">
              Phone: <span className="text-blue-600">+1 800-123-4567</span>
            </p>
          </div>
          <Link
            to="/faqs"
            className="text-blue-600 font-medium underline hover:text-blue-700"
          >
            FAQs
          </Link>
          <div className="space-y-4">
            <div>
              <h2 className="text-xl font-bold text-gray-800">
                Support Hours
              </h2>
              <p className="text-gray-600">
                Monday to Friday, 9 AM to 6 PM
              </p>
            </div>
            <div>
              <h2 className="text-xl font-bold text-gray-800">
                Feedback & Suggestions
              </h2>
              <p className="text-gray-600">
                We value your feedback and continuously improve based on your suggestions.
              </p>
            </div>
            <div>
              <h2 className="text-xl font-bold text-gray-800">Media Inquiries</h2>
              <p className="text-lg text-gray-800 font-semibold">
                Email:
                <a href="mailto: mediasupport@uttarpradeshgovt.com" className="text-blue-600">
                  mediasupport@uttarpradeshgovt.com
                </a>
              </p>

            </div>
          </div>
        </div>

        {/* Right Section: Contact Form */}
        <div className="bg-gradient-to-br from-white to-gray-100 p-8 rounded-xl shadow-lg">
          <h2 className="text-2xl font-bold text-gray-800 mb-6">Contact Us</h2>
          <form className="space-y-6" onSubmit={handleSubmit}>
            <div className="grid grid-cols-2 gap-4">
              <input type="text" placeholder="First Name" aria-label="First Name" value={form.firstName}
                onChange={update("firstName")} className={FIELD_CLASS} required maxLength={60} />
              <input type="text" placeholder="Last Name" aria-label="Last Name" value={form.lastName}
                onChange={update("lastName")} className={FIELD_CLASS} maxLength={60} />
            </div>
            <input type="email" placeholder="Your Email" aria-label="Your Email" value={form.email}
              onChange={update("email")} className={FIELD_CLASS} required maxLength={200} />
            <div className="grid grid-cols-3 gap-4">
              <select aria-label="Country code" value={form.countryCode} onChange={update("countryCode")} className={FIELD_CLASS}>
                <option value="+91">+91</option>
                <option value="+62">+62</option>
                <option value="+1">+1</option>
              </select>
              <input type="tel" placeholder="Phone Number" aria-label="Phone Number" value={form.phone}
                onChange={update("phone")} pattern="[0-9 -]{6,15}" title="Phone number, digits only"
                className={`col-span-2 ${FIELD_CLASS}`} />
            </div>
            <textarea placeholder="How can we help?" aria-label="How can we help?" value={form.message}
              onChange={update("message")} className={FIELD_CLASS} rows="4" required maxLength={2000}></textarea>
            <button
              type="submit"
              disabled={sending}
              className="w-full bg-blue-600 text-white font-bold py-4 rounded-lg shadow-lg hover:bg-blue-700 transition-all"
            >
              Submit
            </button>
          </form>
          {notice && (
            <p role="status" className={`text-sm mt-4 ${notice.ok ? "text-green-700" : "text-red-600"}`}>{notice.text}</p>
          )}
        </div>
      </div>
    </div>
  );
}
