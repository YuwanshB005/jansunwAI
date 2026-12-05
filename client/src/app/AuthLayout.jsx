import { Link } from "react-router-dom";
import { Check } from "lucide-react";
import Logo from "../ui/Logo";

const POINTS = [
  "File with eight departments and attach a PDF",
  "See each grievance move, step by step",
  "Ask the assistant in English or Hindi",
];

// Login and sign-up: the form on the right, what an account gives you on the left.
export default function AuthLayout({ title, lede, children, footer }) {
  return (
    <div className="grid min-h-screen lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
      <section className="on-night relative hidden overflow-hidden bg-night p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <div aria-hidden className="pointer-events-none absolute inset-0"
          style={{
            backgroundImage: "linear-gradient(rgba(255,255,255,.05) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,.05) 1px, transparent 1px)",
            backgroundSize: "44px 44px",
            maskImage: "radial-gradient(ellipse at 30% 60%, black 15%, transparent 70%)",
            WebkitMaskImage: "radial-gradient(ellipse at 30% 60%, black 15%, transparent 70%)",
          }} />
        <div aria-hidden className="pointer-events-none absolute -bottom-48 -left-24 h-[520px] w-[520px] rounded-full opacity-60 blur-3xl"
          style={{ background: "radial-gradient(circle, rgba(43,198,198,.35), transparent 65%)" }} />
        <Link to="/" className="relative flex items-center gap-3 text-white no-underline hover:text-white">
          <Logo size={36} />
          <span className="text-xl font-bold tracking-tight">Jansunwai</span>
        </Link>
        <div className="relative max-w-md">
          <p className="text-[2.3rem] leading-[1.08] font-bold tracking-[-0.03em]">Your grievance, on the record until it is answered.</p>
          <ul className="mt-8 space-y-3 text-mute-on-night">
            {POINTS.map((point) => (
              <li key={point} className="flex items-center gap-3">
                <span className="flex h-6 w-6 flex-none items-center justify-center rounded-full bg-peacock/25 text-peacock-bright"><Check size={14} aria-hidden /></span>
                {point}
              </li>
            ))}
          </ul>
        </div>
        <p className="relative text-mute-on-night/70" style={{ fontSize: "0.8rem" }}>A demonstration project, not an official government service.</p>
      </section>

      <section className="flex flex-col bg-white px-6 py-8 sm:px-12">
        <Link to="/" className="flex items-center gap-2.5 text-text no-underline lg:hidden"><Logo size={30} /><span className="text-lg font-bold">Jansunwai</span></Link>
        <div className="mx-auto flex w-full max-w-[440px] flex-1 flex-col justify-center py-10">
          <h1 className="text-[2rem] font-bold">{title}</h1>
          {lede && <p className="mt-1.5 text-sub">{lede}</p>}
          <div className="mt-8">{children}</div>
          {footer && <div className="mt-8 border-t border-line pt-6 text-sub">{footer}</div>}
        </div>
      </section>
    </div>
  );
}
