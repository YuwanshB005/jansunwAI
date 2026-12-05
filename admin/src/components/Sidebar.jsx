import { useEffect, useState } from "react";
import { NavLink, useLocation, useNavigate } from "react-router-dom";
import { Inbox, BarChart3, Sparkles, Users, Mail, LogOut, Search, X } from "lucide-react";
import { clearStaffChats } from "../utilities/chat-storage";
import Logo from "../ui/Logo";
import Avatar from "../ui/Avatar";

const Sidebar = ({ staff, onNavigate }) => {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [code, setCode] = useState("");
  useEffect(() => { onNavigate?.(); }, [pathname, onNavigate]);

  const logout = async () => {
    await fetch("/api/local/staff/logout", { method: "POST", credentials: "include" }).catch(() => {});
    clearStaffChats();
    navigate("/login", { replace: true });
  };

  const sections = [
    { title: "Workspace", items: [
      { name: "Grievances", path: "/clients", icon: Inbox },
      { name: "Insights", path: "/quotes", icon: BarChart3 },
      { name: "Ask AI", path: "/ask-ai", icon: Sparkles },
    ] },
    ...(staff?.canManageStaff ? [{ title: "Administration", items: [
      { name: "Staff", path: "/staff", icon: Users },
      { name: "Messages", path: "/messages", icon: Mail },
    ] }] : []),
  ];

  return (
    <div className="on-night flex h-full w-full flex-col bg-night text-white">
      <div className="flex items-center gap-3 px-5 pt-5 pb-4">
        <Logo />
        <span>
          <span className="block text-[1.15rem] leading-none font-bold tracking-tight">Jansunwai</span>
          <span className="mt-1 block text-mute-on-night" style={{ fontSize: "0.8rem" }}>Officer portal</span>
        </span>
      </div>

      <form className="px-3" onSubmit={(event) => {
        event.preventDefault();
        if (code.trim()) { navigate(`/grievance/${encodeURIComponent(code.trim().toUpperCase())}`); setCode(""); }
      }}>
        <label htmlFor="jump-code" className="sr-only">Go to a grievance by registration number</label>
        <div className="relative">
          <Search size={16} aria-hidden className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-mute-on-night" />
          <input id="jump-code" value={code} onChange={(e) => setCode(e.target.value)} placeholder="Go to GRV-…" autoComplete="off" spellCheck={false}
            className="w-full rounded-lg border border-night-line bg-night-2 py-2 pr-3 pl-9 text-white outline-none placeholder:text-mute-on-night focus:border-peacock-bright"
            style={{ fontSize: "0.9rem" }} />
        </div>
      </form>

      <nav aria-label="Workspace" className="mt-4 flex-1 overflow-y-auto px-3 pb-4">
        {sections.map((section) => (
          <div key={section.title} className="mb-5">
            <p className="px-3 pb-1.5 font-semibold text-mute-on-night/80" style={{ fontSize: "0.75rem" }}>{section.title}</p>
            <ul className="space-y-0.5">
              {section.items.map(({ name, path, icon: Icon }) => (
                <li key={path}>
                  <NavLink to={path}
                    className={({ isActive }) => `relative flex items-center gap-3 rounded-lg px-3 py-2 font-medium no-underline transition-colors ${isActive
                      ? "bg-night-3 text-white hover:text-white" : "text-mute-on-night hover:bg-night-2 hover:text-white"}`}
                    style={{ fontSize: "0.93rem" }}>
                    {({ isActive }) => (
                      <>
                        {isActive && <span aria-hidden className="absolute top-2 bottom-2 left-0 w-[3px] rounded-full bg-peacock-bright" />}
                        <Icon size={18} aria-hidden className={isActive ? "text-peacock-bright" : ""} />
                        <span>{name}</span>
                      </>
                    )}
                  </NavLink>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </nav>

      <div className="border-t border-night-line p-3">
        <div className="flex items-center gap-3 rounded-lg px-2 py-1.5">
          <Avatar name={staff?.name} />
          <div className="min-w-0 flex-1">
            <p className="truncate font-semibold" style={{ fontSize: "0.9rem" }}>{staff?.name}</p>
            <p className="truncate text-mute-on-night" style={{ fontSize: "0.8rem" }}>{staff?.departmentName}</p>
          </div>
          <button type="button" onClick={logout} aria-label="Log out" title="Log out"
            className="cursor-pointer rounded-md p-2 text-mute-on-night hover:bg-night-3 hover:text-white">
            <LogOut size={17} aria-hidden />
          </button>
        </div>
      </div>
    </div>
  );
};

export const CloseButton = ({ onClick }) => (
  <button type="button" onClick={onClick} aria-label="Close menu" className="absolute top-4 right-3 cursor-pointer rounded-md p-2 text-white hover:bg-night-3">
    <X size={20} aria-hidden />
  </button>
);

export default Sidebar;
