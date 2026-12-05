import { useEffect, useState } from "react";
import { Link, Outlet, useLocation, useNavigate } from "react-router-dom";
import { Menu, Search, X, FilePlus2 } from "lucide-react";
import toast from "react-hot-toast";
import Sidebar from "./Sidebar";
import CommandPalette from "./CommandPalette";
import { titleFor } from "./nav";
import { useSession } from "./session";
import Avatar from "../ui/Avatar";

export default function AppShell() {
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const { pathname } = useLocation();
  const { user, signOut } = useSession();
  const navigate = useNavigate();

  useEffect(() => {
    const onKey = (event) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setPaletteOpen((open) => !open);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => { setDrawerOpen(false); window.scrollTo?.(0, 0); }, [pathname]);
  useEffect(() => { document.title = `${titleFor(pathname)} · Jansunwai`; }, [pathname]);

  const handleSignOut = async () => {
    await signOut();
    toast.success("You have signed out.");
    navigate("/");
  };

  const sidebar = <Sidebar onSearch={() => setPaletteOpen(true)} onSignOut={handleSignOut} />;

  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[268px_minmax(0,1fr)]">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[60] focus:rounded-lg focus:bg-white focus:px-4 focus:py-2 focus:font-semibold">
        Skip to main content
      </a>

      <aside className="sticky top-0 hidden h-screen lg:block">{sidebar}</aside>

      {drawerOpen && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-night/60" onClick={() => setDrawerOpen(false)} aria-hidden />
          <div className="absolute inset-y-0 left-0 w-[86%] max-w-[300px]" role="dialog" aria-modal="true" aria-label="Menu">
            {sidebar}
            <button type="button" onClick={() => setDrawerOpen(false)} aria-label="Close menu"
              className="absolute top-4 right-3 cursor-pointer rounded-md p-2 text-white hover:bg-night-3"><X size={20} aria-hidden /></button>
          </div>
        </div>
      )}

      <div className="flex min-h-screen min-w-0 flex-col">
        <header className="sticky top-0 z-30 border-b border-line bg-canvas/85 backdrop-blur-md">
          <div className="flex h-16 items-center gap-3 px-4 sm:px-8">
            <button type="button" onClick={() => setDrawerOpen(true)} aria-label="Open menu"
              className="btn btn-ghost -ml-2 lg:hidden"><Menu size={20} aria-hidden /></button>
            <p className="min-w-0 flex-1 truncate">
              <span className="hidden text-sub sm:inline">Jansunwai <span aria-hidden className="mx-1.5 text-line-strong">/</span></span>
              <span className="font-semibold">{titleFor(pathname)}</span>
            </p>
            <button type="button" onClick={() => setPaletteOpen(true)} aria-label="Search" className="btn btn-ghost lg:hidden">
              <Search size={19} aria-hidden />
            </button>
            {!pathname.startsWith("/file") && (
              <Link to="/file" className="btn btn-primary hidden py-2 sm:inline-flex"><FilePlus2 size={16} aria-hidden /> File a grievance</Link>
            )}
            {user && (
              <Link to="/account" aria-label="Your account" className="rounded-full no-underline"><Avatar name={user.name} /></Link>
            )}
            {user === null && <Link to="/login" className="btn btn-outline py-2">Log in</Link>}
          </div>
        </header>

        <main id="main" className="flex-1 px-4 py-8 sm:px-8 lg:py-10">
          <div className="mx-auto w-full max-w-[1180px]"><Outlet /></div>
        </main>

        <footer className="border-t border-line px-4 py-6 text-sub sm:px-8" style={{ fontSize: "0.85rem" }}>
          <div className="mx-auto flex max-w-[1180px] flex-wrap justify-between gap-3">
            <p>Jansunwai <span lang="hi">जनसुनवाई</span> is a demonstration grievance portal and is not affiliated with any government.</p>
            <p className="flex gap-4"><Link to="/how-it-works">How it works</Link><Link to="/help">Help</Link><Link to="/contact">Contact</Link></p>
          </div>
        </footer>
      </div>

      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} />
    </div>
  );
}
