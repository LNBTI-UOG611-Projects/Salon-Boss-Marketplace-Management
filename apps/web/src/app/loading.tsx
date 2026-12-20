/** Instant feedback while the next page loads (server data). Same shapes as the page, so nothing jumps. */
export default function Loading() {
  return (
    <div className="mx-auto max-w-[1280px] px-4 py-8 md:px-8" aria-busy="true" aria-live="polite">
      <span className="sr-only">Loading…</span>
      <div className="skeleton h-8 w-64 rounded-lg" />
      <div className="skeleton mt-3 h-4 w-96 max-w-full rounded" />
      <div className="mt-8 grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4">
        {Array.from({ length: 8 }, (_, i) => (
          <div key={i} className="glass-card rounded-2xl p-3">
            <div className="skeleton aspect-square w-full rounded-xl" />
            <div className="skeleton mt-3 h-3 w-1/3 rounded" />
            <div className="skeleton mt-2 h-4 w-4/5 rounded" />
            <div className="skeleton mt-4 h-10 w-full rounded-xl" />
          </div>
        ))}
      </div>
    </div>
  );
}
