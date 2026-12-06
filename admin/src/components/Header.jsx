import { Menu } from "lucide-react";
import Avatar from "../ui/Avatar";

// The department the officer is working in, and who is logged in.
const Header = ({ staff, onMenu }) => (
  <header className="sticky top-0 z-30 border-b border-line bg-canvas/85 backdrop-blur-md">
    <div className="flex h-16 items-center gap-3 px-4 sm:px-8">
      <button type="button" onClick={onMenu} aria-label="Open menu" className="btn btn-ghost -ml-2 lg:hidden"><Menu size={20} aria-hidden /></button>
      <div className="min-w-0 flex-1">
        <p className="text-sub" style={{ fontSize: "0.78rem" }}>Department</p>
        <p className="flex items-center gap-2 font-bold leading-tight">
          <span className="truncate">{staff.departmentName}</span>
          {staff.demo && (
            <span className="flex-none rounded-full bg-marigold-wash px-2 py-0.5 font-semibold text-warn" style={{ fontSize: "0.72rem" }}>
              Demo account
            </span>
          )}
        </p>
      </div>
      <div className="hidden text-right sm:block">
        <p className="font-semibold leading-tight" style={{ fontSize: "0.92rem" }}>{staff.name}</p>
        <p className="text-sub" style={{ fontSize: "0.8rem" }}>{staff.email}</p>
      </div>
      <Avatar name={staff.name} />
    </div>
  </header>
);

export default Header;
