import { Banknote, BriefcaseBusiness, Landmark, Mail, RadioTower, UserRoundCog, Building2, HeartPulse } from "lucide-react";

// Departments a citizen can file with. Names must match backend/departments.js;
// categories come from the server. Each has its own tint so it is easy to spot.
export const DEPARTMENTS = [
  { name: "Posts", icon: Mail, about: "Speed Post, parcels, money orders, post office savings", tint: "#e7f0ff", ink: "#2f5bd3" },
  { name: "Telecommunications", icon: RadioTower, about: "Mobile network, billing, number porting, broadband", tint: "#efe9ff", ink: "#6a46d1" },
  { name: "Housing and Urban Affairs", icon: Building2, about: "Water, sanitation, roads, street lights, PMAY housing", tint: "#e3f4f4", ink: "#0d7f86" },
  { name: "Health & Family Welfare", icon: HeartPulse, about: "Government hospitals, medicines, Ayushman Bharat, CGHS", tint: "#ffe9ec", ink: "#c2334d" },
  { name: "Financial Services (Banking Division)", icon: Banknote, about: "Accounts, loans, failed payments, pension credits", tint: "#e4f5ea", ink: "#167a45" },
  { name: "Central Board of Direct Taxes (Income Tax)", icon: Landmark, about: "Refunds, PAN, returns, TDS, notices", tint: "#fff1dc", ink: "#a05c00" },
  { name: "Labour and Employment", icon: BriefcaseBusiness, about: "Wages, EPF, ESIC, workplace conditions", tint: "#e6f2fb", ink: "#1b6fa8" },
  { name: "Personnel and Training", icon: UserRoundCog, about: "Recruitment exams, service matters, central pensions", tint: "#f2edf8", ink: "#7a4a9e" },
];

export const fileLink = (name) => `/file/${encodeURIComponent(name)}`;
