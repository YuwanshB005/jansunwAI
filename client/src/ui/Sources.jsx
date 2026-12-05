export default function Sources({ sources = [] }) {
  return sources.length > 0 && <div className="mt-2 flex flex-wrap gap-2" aria-label="Official sources">
    {sources.filter(source => /^https:\/\//.test(source.url)).map(source => (
      <a key={source.n} className="rounded-lg border border-line bg-peacock-wash px-2 py-1 text-sm font-semibold text-peacock-dark"
        href={source.url.split("#")[0] + "#page=" + source.page} target="_blank" rel="noreferrer">
        [{source.n}] {source.title} · p. {source.page}
      </a>
    ))}
  </div>;
}
