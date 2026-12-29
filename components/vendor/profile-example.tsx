/**
 * An unclaimed page beside a finished one, for vendors deciding whether
 * claiming is worth it. Drawn rather than photographed, and labeled as an
 * example, so no real vendor is held up as the empty one.
 */
export default function ProfileExample() {
  return (
    <section id="example" aria-labelledby="example-heading" className="mx-auto max-w-5xl scroll-mt-28 px-5 pb-16">
      <h2 id="example-heading" className="text-2xl font-medium text-ink">What claiming changes</h2>
      <p className="mt-2 max-w-2xl text-sm leading-relaxed text-ink-soft">
        The same made-up florist, before and after. Photos, a description and starting prices are all on the free plan.
      </p>
      <div className="mt-6 grid grid-cols-1 gap-6 md:grid-cols-2">
        <Example label="Before: unclaimed">
          <div className="flex items-center gap-3">
            <span aria-hidden className="flex h-12 w-12 flex-none items-center justify-center rounded-xl bg-brand-wash font-display text-brand-text">EF</span>
            <Name />
          </div>
          <p className="mt-4 text-sm text-ink-soft">Example Florals is a florist in Fort Lauderdale, FL.</p>
        </Example>
        <Example label="After: claimed and filled in">
          <div aria-hidden className="mb-4 grid h-28 grid-cols-3 gap-1.5 overflow-hidden rounded-xl">
            <Bouquet ground="#f6e3dc" petals={["#d9778a", "#f0b7a4", "#c4566c"]} />
            <Bouquet ground="#e6ecdf" petals={["#ffffff", "#f3e2b8", "#f7f1e6"]} />
            <Bouquet ground="#efe3f0" petals={["#a779b5", "#d7b4dd", "#7f5a94"]} />
          </div>
          <Name />
          <p className="mt-3 text-sm text-ink-soft">
            Garden-style bouquets and ceremony arches, grown and arranged in Broward. We take one wedding a day.
          </p>
          <ul className="mt-3 flex flex-wrap gap-2 text-xs font-medium text-ink">
            <li className="rounded-full bg-brand-wash px-3 py-1">Bilingual</li>
            <li className="rounded-full bg-brand-wash px-3 py-1">Free consultation</li>
            <li className="rounded-full bg-brand-wash px-3 py-1">Packages from $1,200</li>
          </ul>
        </Example>
      </div>
    </section>
  );
}

function Example({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <figure>
      <figcaption className="mb-2 text-sm font-semibold text-ink">{label}</figcaption>
      <div className="rounded-3xl border border-stone-2 bg-white p-5 shadow-card">{children}</div>
    </figure>
  );
}

function Name() {
  return (
    <div>
      <p className="text-xs font-semibold text-brand-text">Florist</p>
      <p className="font-display text-xl font-medium text-ink">Example Florals</p>
    </div>
  );
}

function Bouquet({ ground, petals }: { ground: string; petals: [string, string, string] }) {
  const spots = [[30, 34, 13], [55, 28, 15], [74, 42, 12], [42, 52, 15], [62, 56, 13], [27, 56, 10]] as const;
  return (
    <svg viewBox="0 0 100 100" preserveAspectRatio="xMidYMid slice" className="h-full w-full" style={{ background: ground }}>
      <path d="M50 95 34 55M50 95 50 50M50 95 66 55" stroke="#7d9470" strokeWidth="3" strokeLinecap="round" />
      {spots.map(([x, y, r], i) => (
        <g key={i}>
          <circle cx={x} cy={y} r={r} fill={petals[i % 3]} />
          <circle cx={x} cy={y} r={r / 2.4} fill={petals[(i + 1) % 3]} />
        </g>
      ))}
    </svg>
  );
}
