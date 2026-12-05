import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Search, Radar, Sparkles, CornerDownLeft } from "lucide-react";
import { ALL_PAGES } from "./nav";
import { DEPARTMENTS, fileLink } from "../ui/departments";

// ⌘K / Ctrl+K: jump to any page, file with a department, track a number, or
// hand a question to the assistant.
export default function CommandPalette({ open, onClose }) {
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const inputRef = useRef(null);
  const navigate = useNavigate();

  useEffect(() => {
    if (!open) return;
    setQuery("");
    setActive(0);
    const timer = setTimeout(() => inputRef.current?.focus(), 0);
    return () => clearTimeout(timer);
  }, [open]);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    const matches = (text) => !q || text.toLowerCase().includes(q);
    const list = [];
    if (/^grv-/i.test(query.trim())) {
      list.push({ key: "track", label: `Track ${query.trim().toUpperCase()}`, group: "Track", icon: Radar,
        go: `/track?code=${encodeURIComponent(query.trim())}` });
    }
    ALL_PAGES.filter((page) => matches(`${page.label} ${page.keywords || ""}`))
      .forEach((page) => list.push({ key: page.to, label: page.label, group: "Pages", icon: page.icon, go: page.to }));
    DEPARTMENTS.filter((d) => matches(`${d.name} ${d.about}`))
      .forEach((d) => list.push({ key: d.name, label: `File with ${d.name}`, hint: d.about, group: "Departments", icon: d.icon, go: fileLink(d.name) }));
    if (q.length > 3) {
      list.push({ key: "ask", label: `Ask the assistant: “${query.trim()}”`, group: "Assistant", icon: Sparkles,
        go: `/assistant?q=${encodeURIComponent(query.trim())}` });
    }
    return list;
  }, [query]);

  useEffect(() => { setActive(0); }, [query]);

  if (!open) return null;

  const choose = (item) => {
    onClose();
    navigate(item.go);
  };

  const onKeyDown = (event) => {
    if (event.key === "ArrowDown") { event.preventDefault(); setActive((i) => Math.min(results.length - 1, i + 1)); }
    if (event.key === "ArrowUp") { event.preventDefault(); setActive((i) => Math.max(0, i - 1)); }
    if (event.key === "Enter" && results[active]) { event.preventDefault(); choose(results[active]); }
    if (event.key === "Escape") onClose();
  };

  let lastGroup = null;
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center bg-night/55 px-4 pt-[12vh] backdrop-blur-[2px]" onMouseDown={onClose}>
      <div role="dialog" aria-modal="true" aria-label="Search Jansunwai" className="palette-in w-full max-w-xl overflow-hidden rounded-2xl bg-white"
        style={{ boxShadow: "var(--shadow-float)" }} onMouseDown={(event) => event.stopPropagation()}>
        <div className="flex items-center gap-3 border-b border-line px-4">
          <Search size={18} className="text-sub" aria-hidden />
          <input ref={inputRef} value={query} onChange={(event) => setQuery(event.target.value)} onKeyDown={onKeyDown}
            role="combobox" aria-expanded="true" aria-controls="palette-results" aria-activedescendant={results[active] ? `palette-${active}` : undefined}
            aria-label="Search pages, departments, or a registration number" placeholder="Search pages, departments, or type GRV-…"
            className="h-14 flex-1 bg-transparent text-[1.02rem] outline-none" />
          <span className="kbd border-line text-sub">Esc</span>
        </div>
        <ul id="palette-results" role="listbox" className="max-h-[52vh] overflow-y-auto p-2">
          {results.length === 0 && <li className="px-3 py-6 text-center text-sub">Nothing matches “{query}”.</li>}
          {results.map((item, index) => {
            const header = item.group !== lastGroup ? item.group : null;
            lastGroup = item.group;
            const Icon = item.icon;
            return (
              <li key={item.key} role="presentation">
                {header && <p className="px-3 pt-3 pb-1 font-semibold text-sub" style={{ fontSize: "0.78rem" }}>{header}</p>}
                <div id={`palette-${index}`} role="option" aria-selected={index === active}
                  onMouseEnter={() => setActive(index)} onClick={() => choose(item)}
                  className={`flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2.5 ${index === active ? "bg-peacock-wash" : ""}`}>
                  <Icon size={18} aria-hidden className={index === active ? "text-peacock-dark" : "text-sub"} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{item.label}</span>
                    {item.hint && <span className="block truncate text-sub" style={{ fontSize: "0.84rem" }}>{item.hint}</span>}
                  </span>
                  {index === active && <CornerDownLeft size={15} aria-hidden className="text-sub" />}
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
