export function Logo({ inverted = false }: { inverted?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <span
        aria-hidden="true"
        className={`grid size-9 place-items-center rounded-xl ${
          inverted ? 'bg-white/10 ring-1 ring-white/15' : 'bg-brand-700'
        }`}
      >
        <svg viewBox="0 0 24 24" className="size-5 fill-white">
          <path d="M12 2.5a5 5 0 0 0-5 5V10H6a1 1 0 0 0-1 1v9a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-9a1 1 0 0 0-1-1h-1V7.5a5 5 0 0 0-5-5Zm-3 5a3 3 0 1 1 6 0V10H9V7.5Z" />
        </svg>
      </span>
      <span
        className={`text-lg font-semibold tracking-tight ${inverted ? 'text-white' : 'text-slate-900'}`}
      >
        Authly
      </span>
    </span>
  );
}
