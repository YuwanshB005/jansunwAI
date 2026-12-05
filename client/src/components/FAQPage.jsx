import { Link } from "react-router-dom";
import { ChevronDown, LifeBuoy, Mail } from "lucide-react";
import PageHeader from "../ui/PageHeader";

const SECTIONS = [
  {
    title: "Filing a grievance",
    items: [
      ["Who can file a grievance?", "Anyone with an account. Creating one takes a few minutes and needs an email address, a mobile number and an address."],
      ["Which departments can I file with?", "Posts, Telecommunications, Housing and Urban Affairs, Health & Family Welfare, Financial Services (Banking Division), the Central Board of Direct Taxes (Income Tax), Labour and Employment, and Personnel and Training."],
      ["I am not sure which department to choose.", "Log in and ask the assistant. Describe the problem in English or Hindi and it names the department, category and subcategory to choose. If none fits, it tells you so and suggests where such complaints usually go."],
      ["Can I attach documents?", "Yes, one PDF of up to 4 MB, such as a receipt, letter, bill or screenshot saved as PDF. Combine several pages into one PDF."],
      ["Can I write in Hindi?", "Yes. Departments receive your grievance exactly as you wrote it."],
    ],
  },
  {
    title: "After you file",
    items: [
      ["What is a registration number?", "A number such as GRV-1796491709257-947A4810 that identifies your grievance. It appears as soon as you file. Anyone with it can see the grievance's status, but not your name or what you wrote."],
      ["What do the statuses mean?", "Complaint Filed: received. Under Review: an officer is reading it. Investigation: the department is looking into it. Resolution Provided: the department has acted and closed it. Rejected: closed without action, for example when it is not a genuine grievance."],
      ["Who can see my grievance?", "You, and officers of the department you chose. Officers of other departments cannot see it."],
      ["How do I follow my grievance?", "Log in to see all your grievances and their status, or use Track a grievance with the registration number."],
    ],
  },
  {
    title: "Your account",
    items: [
      ["How long do I stay logged in?", "Two hours. After that, log in again."],
      ["I have forgotten my password.", "This demonstration does not reset passwords by email. Create a new account, or contact the site through the Contact page."],
      ["How do I change my details?", "Log in, open Edit profile, and save. Departments see the new details on your grievances."],
    ],
  },
];

const slug = (text) => text.toLowerCase().replace(/\W+/g, "-");

const FAQPage = () => (
  <>
    <PageHeader icon={LifeBuoy} title="Help and FAQs" lede="Answers about filing, tracking and your account." />
    <div className="grid gap-8 lg:grid-cols-[220px_minmax(0,1fr)]">
      <nav aria-label="On this page" className="hidden lg:block">
        <ul className="sticky top-24 space-y-1">
          {SECTIONS.map((section) => (
            <li key={section.title}>
              <a href={`#${slug(section.title)}`} className="block rounded-lg px-3 py-2 font-medium text-sub no-underline hover:bg-card hover:text-text">{section.title}</a>
            </li>
          ))}
        </ul>
      </nav>
      <div className="max-w-3xl space-y-8">
        {SECTIONS.map((section) => (
          <section key={section.title} id={slug(section.title)} className="scroll-mt-24">
            <h2 className="mb-3 text-lg font-bold">{section.title}</h2>
            <div className="card divide-y divide-line overflow-hidden">
              {section.items.map(([question, answer]) => (
                <details key={question} className="group">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-5 py-4 font-semibold hover:bg-canvas/60 [&::-webkit-details-marker]:hidden">
                    {question}
                    <ChevronDown size={18} aria-hidden className="flex-none text-sub transition-transform group-open:rotate-180" />
                  </summary>
                  <p className="px-5 pb-5 text-sub">{answer}</p>
                </details>
              ))}
            </div>
          </section>
        ))}
        <div className="card flex flex-wrap items-center justify-between gap-4 p-5">
          <p><span className="font-bold">Still stuck?</span> <span className="text-sub">Tell us what you were trying to do.</span></p>
          <Link to="/contact" className="btn btn-outline"><Mail size={16} aria-hidden /> Contact us</Link>
        </div>
      </div>
    </div>
  </>
);

export default FAQPage;
