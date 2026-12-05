// A page's title, one line on what it is for, and optional actions.
export default function PageHeader({ title, lede, icon: Icon, children }) {
  return (
    <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
      <div className="flex items-start gap-4">
        {Icon && <span className="eyebrow-icon mt-1 bg-peacock-wash text-peacock-dark"><Icon size={21} aria-hidden /></span>}
        <div>
          <h1 className="text-[1.9rem] font-bold sm:text-[2.2rem]">{title}</h1>
          {lede && <p className="mt-1.5 max-w-2xl text-[1.02rem] text-sub">{lede}</p>}
        </div>
      </div>
      {children}
    </div>
  );
}
