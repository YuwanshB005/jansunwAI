import { House, FilePlus2, Radar, Sparkles, Inbox, IdCard, UserPen, KeyRound, Route, LifeBuoy, Mail } from "lucide-react";

// Every destination in the citizen app, used by the sidebar, the top bar's
// titles and the search palette.
export const NAV_SECTIONS = [
  {
    title: "Services",
    items: [
      { to: "/", label: "Home", icon: House, end: true },
      { to: "/file", label: "File a grievance", icon: FilePlus2 },
      { to: "/track", label: "Track a grievance", icon: Radar },
      { to: "/assistant", label: "Assistant", icon: Sparkles, keywords: "chatbot ai help hindi voice" },
    ],
  },
  {
    title: "Your account",
    account: true,
    items: [
      { to: "/account", label: "My grievances", icon: Inbox, end: true },
      { to: "/account/details", label: "Account details", icon: IdCard },
      { to: "/account/profile", label: "Edit profile", icon: UserPen },
      { to: "/account/password", label: "Change password", icon: KeyRound },
    ],
  },
  {
    title: "Help",
    items: [
      { to: "/how-it-works", label: "How it works", icon: Route },
      { to: "/help", label: "Help and FAQs", icon: LifeBuoy, keywords: "faq questions" },
      { to: "/contact", label: "Contact", icon: Mail },
    ],
  },
];

export const ALL_PAGES = NAV_SECTIONS.flatMap((section) => section.items);

// The page title for the top bar.
export function titleFor(pathname) {
  if (pathname.startsWith("/account/grievances/")) return "Grievance conversation";
  if (pathname.startsWith("/file/")) return "File a grievance";
  const match = [...ALL_PAGES].sort((a, b) => b.to.length - a.to.length)
    .find((item) => (item.end ? pathname === item.to : pathname.startsWith(item.to)));
  return match?.label || "Jansunwai";
}
