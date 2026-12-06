import { Link, NavLink } from "react-router-dom";
import { LogIn, LogOut, Search, UserPlus } from "lucide-react";
import { NAV_SECTIONS } from "./nav";
import { useUnread } from "../../../shared/Conversation";
import { useSession } from "./session";
import Logo from "../ui/Logo";
import Avatar from "../ui/Avatar";

export default function Sidebar({ onSearch, onSignOut }) {
  const { user } = useSession();
  const unread = Object.values(useUnread("citizen", Boolean(user))).reduce((a,b)=>a+b,0);
  const isMac = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform || "");

  return (
    <div className="on-night flex h-full flex-col bg-night text-white">
      <Link to="/" className="flex items-center gap-3 px-5 pt-5 pb-4 text-white no-underline hover:text-white">
        <Logo />
        <span>
          <span className="block text-[1.15rem] leading-none font-bold tracking-tight">Jansunwai</span>
          <span className="mt-1 block text-mute-on-night" style={{ fontSize: "0.8rem" }} lang="hi">जनसुनवाई</span>
        </span>
      </Link>

      <div className="px-3">
        <button type="button" onClick={onSearch}
          className="flex w-full cursor-pointer items-center gap-2.5 rounded-lg border border-night-line bg-night-2 px-3 py-2 text-left text-mute-on-night transition-colors hover:border-mute-on-night/40 hover:text-white">
          <Search size={16} aria-hidden />
          <span className="flex-1" style={{ fontSize: "0.9rem" }}>Search or jump to…</span>
          <span className="kbd border-night-line text-mute-on-night">{isMac ? "⌘K" : "Ctrl K"}</span>
        </button>
      </div>

      <nav aria-label="Main" className="mt-4 flex-1 overflow-y-auto px-3 pb-4">
        {NAV_SECTIONS.filter((section) => !section.account || user).map((section) => (
          <div key={section.title} className="mb-5">
            <p className="px-3 pb-1.5 font-semibold text-mute-on-night/80" style={{ fontSize: "0.75rem" }}>{section.title}</p>
            <ul className="space-y-0.5">
              {section.items.map(({ to, label, icon: Icon, end }) => (
                <li key={to}>
                  <NavLink to={to} end={end}
                    className={({ isActive }) => `group relative flex items-center gap-3 rounded-lg px-3 py-2 font-medium no-underline transition-colors ${isActive
                      ? "bg-night-3 text-white hover:text-white" : "text-mute-on-night hover:bg-night-2 hover:text-white"}`}
                    style={{ fontSize: "0.93rem" }}>
                    {({ isActive }) => (
                      <>
                        {isActive && <span aria-hidden className="absolute top-2 bottom-2 left-0 w-[3px] rounded-full bg-peacock-bright" />}
                        <Icon size={18} aria-hidden className={isActive ? "text-peacock-bright" : ""} />
                        {label}{to === "/account" && unread > 0 ? " · " + unread + " unread" : ""}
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
        {user ? (
          <div className="flex items-center gap-3 rounded-lg px-2 py-1.5">
            <Avatar name={user.name} />
            <div className="min-w-0 flex-1">
              <p className="flex items-center gap-2 font-semibold" style={{ fontSize: "0.9rem" }}>
                <span className="truncate">{user.name}</span>
                {user.demo && <span className="flex-none rounded-full bg-marigold/20 px-1.5 text-marigold" style={{ fontSize: "0.68rem" }}>Demo</span>}
              </p>
              <p className="truncate text-mute-on-night" style={{ fontSize: "0.8rem" }}>{user.email}</p>
            </div>
            <button type="button" onClick={onSignOut} aria-label="Sign out" title="Sign out"
              className="cursor-pointer rounded-md p-2 text-mute-on-night hover:bg-night-3 hover:text-white">
              <LogOut size={17} aria-hidden />
            </button>
          </div>
        ) : user === null ? (
          <div className="grid grid-cols-2 gap-2">
            <Link to="/login" className="btn btn-primary py-2"><LogIn size={16} aria-hidden /> Log in</Link>
            <Link to="/signup" className="btn btn-ghost-night py-2"><UserPlus size={16} aria-hidden /> Sign up</Link>
          </div>
        ) : null}
        <p className="mt-3 px-2 text-mute-on-night/70" style={{ fontSize: "0.72rem" }}>
          A demonstration project, not an official government service.
        </p>
      </div>
    </div>
  );
}
