export default function Avatar({ name, className = "" }) {
  const initials = (name || "?").trim().split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase()).join("");
  return (
    <span aria-hidden className={`flex h-9 w-9 flex-none items-center justify-center rounded-full bg-peacock font-semibold text-white ${className}`}
      style={{ fontSize: "0.85rem" }}>
      {initials}
    </span>
  );
}
