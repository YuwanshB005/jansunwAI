// The Jansunwai mark: a "J" with a marigold point, the record it leads to.
export default function Logo({ size = 32 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden className="flex-none">
      <rect width="32" height="32" rx="9" fill="#0d7f86" />
      <path d="M19 8v11.5a5 5 0 0 1-9.6 2" fill="none" stroke="#fff" strokeWidth="3.4" strokeLinecap="round" />
      <circle cx="24" cy="24" r="3" fill="#f5a524" />
    </svg>
  );
}
