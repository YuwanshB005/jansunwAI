import { Link } from "react-router-dom";
import { ChevronRight } from "lucide-react";
import { DEPARTMENTS, fileLink } from "../ui/departments";

// Choose a department, then fill in its grievance form.
const NewGrievanceOrganisation = () => (
  <ul className="grid grid-cols-1 gap-3 md:grid-cols-2">
    {DEPARTMENTS.map(({ name, icon: Icon, about, tint, ink }) => (
      <li key={name}>
        <Link to={fileLink(name)}
          className="card group flex items-center gap-4 p-4 no-underline transition-[border-color,box-shadow] hover:border-line-strong hover:shadow-md">
          <span className="eyebrow-icon h-12 w-12" style={{ background: tint, color: ink }}><Icon size={22} aria-hidden /></span>
          <span className="min-w-0 flex-1">
            <span className="block font-bold text-text">{name}</span>
            <span className="block truncate text-sub" style={{ fontSize: "0.88rem" }}>{about}</span>
          </span>
          <ChevronRight size={18} aria-hidden className="text-sub transition-transform group-hover:translate-x-0.5 group-hover:text-peacock-dark" />
        </Link>
      </li>
    ))}
  </ul>
);

export default NewGrievanceOrganisation;
