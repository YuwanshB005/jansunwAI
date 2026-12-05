import { Link } from "react-router-dom";

const STEPS = [
  {
    title: "Create an account",
    text: "Sign up with your name, email, mobile number and address. You use your email and password to log in.",
  },
  {
    title: "Choose the department",
    text: "Open Submit Complaints and pick the department your grievance is about, such as Posts or Telecommunications.",
  },
  {
    title: "Describe the problem",
    text: "Choose a category and subcategory, describe what happened, and attach a supporting PDF (up to 4 MB) if you have one.",
  },
  {
    title: "Get a registration number",
    text: "Each grievance gets a registration number such as GRV-…. Keep it to track your grievance.",
  },
  {
    title: "The department reviews it",
    text: "Officers of that department review the grievance and move it through Under Review and Investigation.",
  },
  {
    title: "Track the outcome",
    text: "Your dashboard shows every grievance and its current status until a resolution is provided or it is closed.",
  },
];

const HowItWorks = () => (
  <div className="min-h-screen bg-gradient-to-r from-indigo-50 to-indigo-100 flex items-center justify-center p-6">
    <div className="w-full max-w-5xl bg-white rounded-2xl shadow-2xl p-8">
      <h1 className="text-4xl font-extrabold text-gray-800 text-center mb-4">How It Works</h1>
      <p className="text-gray-600 text-lg text-center mb-8 max-w-2xl mx-auto">
        Filing and following up on a grievance takes a few steps.
      </p>
      <ol className="space-y-4">
        {STEPS.map((step, index) => (
          <li key={step.title} className="flex gap-4 border border-gray-200 rounded-lg p-5 bg-white shadow-sm">
            <span className="flex-none w-10 h-10 rounded-full bg-indigo-600 text-white font-bold flex items-center justify-center">
              {index + 1}
            </span>
            <div>
              <h2 className="text-lg font-semibold text-gray-800">{step.title}</h2>
              <p className="text-gray-700 mt-1">{step.text}</p>
            </div>
          </li>
        ))}
      </ol>
      <div className="flex flex-wrap justify-center gap-4 mt-8">
        <Link to="/complaints" className="px-6 py-3 rounded-full bg-gradient-to-r from-[#ffb703] to-[#fb8500] text-white font-semibold shadow-md hover:shadow-lg">
          Submit a complaint
        </Link>
        <Link to="/faqs" className="px-6 py-3 rounded-full border-2 border-indigo-600 text-indigo-700 font-semibold hover:bg-indigo-50">
          Read the FAQs
        </Link>
      </div>
    </div>
  </div>
);

export default HowItWorks;
