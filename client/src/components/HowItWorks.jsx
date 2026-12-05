import { Link } from "react-router-dom";
import { Route } from "lucide-react";
import PageHeader from "../ui/PageHeader";
import StatusTag from "../ui/StatusTag";

const STEPS = [
  { title: "Create an account", text: "Sign up with your name, email, mobile number and address. You log in with your email and password." },
  { title: "Choose the department", text: "Pick the department your grievance is about, such as Posts or Telecommunications. If you are unsure, ask the assistant." },
  { title: "Describe the problem", text: "Choose a category and subcategory, say what happened with dates and reference numbers, and attach a PDF of up to 4 MB if you have one." },
  { title: "Keep your registration number", text: "It appears as soon as you file, for example GRV-1796491709257-947A4810. Use it to track the grievance without logging in." },
  { title: "Officers review it", text: "Officers of that department read it, look into it, and record each step. Every change is logged with the officer's name." },
  { title: "See the outcome", text: "Your account shows each grievance and its status until a resolution is provided or it is closed." },
];

const STATUSES = [
  ["Complaint Filed", "Received by the department."],
  ["Under Review", "An officer is reading it."],
  ["Investigation", "The department is looking into it."],
  ["Resolution Provided", "The department has acted on it and closed it."],
  ["Rejected", "Closed without action, for example when it is not a genuine grievance."],
];

const HowItWorks = () => (
  <>
    <PageHeader icon={Route} title="How it works" lede="Filing a grievance and following it to an answer takes six steps." />
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
      <ol className="card p-6 sm:p-8">
        {STEPS.map((step, index) => (
          <li key={step.title} className="relative flex gap-5 pb-8 last:pb-0">
            {index < STEPS.length - 1 && <span aria-hidden className="absolute top-10 left-[17px] h-[calc(100%-2.5rem)] w-0.5 bg-line" />}
            <span aria-hidden className="nums flex h-9 w-9 flex-none items-center justify-center rounded-full bg-night font-semibold text-white">{index + 1}</span>
            <div className="pt-1">
              <h2 className="text-lg font-bold">{step.title}</h2>
              <p className="mt-1 text-sub">{step.text}</p>
            </div>
          </li>
        ))}
      </ol>
      <aside className="space-y-6">
        <section className="card overflow-hidden">
          <h2 className="border-b border-line px-6 py-4 font-bold">What each status means</h2>
          <dl className="divide-y divide-line">
            {STATUSES.map(([status, meaning]) => (
              <div key={status} className="px-6 py-3.5">
                <dt><StatusTag status={status} /></dt>
                <dd className="mt-1.5 text-sub" style={{ fontSize: "0.92rem" }}>{meaning}</dd>
              </div>
            ))}
          </dl>
        </section>
        <div className="flex flex-wrap gap-3">
          <Link to="/file" className="btn btn-primary">File a grievance</Link>
          <Link to="/help" className="btn btn-outline">Read the FAQs</Link>
        </div>
      </aside>
    </div>
  </>
);

export default HowItWorks;
