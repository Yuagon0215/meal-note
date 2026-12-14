import { beastFlameTier } from "@/lib/beast-view";

export function BeastFlame({ days }: { days: number }) {
  const tier = beastFlameTier(days);
  return <div className={`beast-flame-field tier-${tier}`} aria-hidden="true">
    <svg className="beast-flame-illustration" viewBox="0 0 64 76">
      <g className="flame-outer-layer">
        <path className="flame-side left" d="M23 31C13 36 8 47 12 58c2 6 6 10 11 13-2-8 1-13 6-18-4-7-6-14-6-22Z" />
        <path className="flame-side right" d="M43 22c1 10 10 16 10 29 0 9-5 17-13 21 3-8 1-15-4-20 5-9 7-18 7-30Z" />
        <path className="flame-outer" d="M34 3c5 16-10 22-5 36 3-9 11-13 14-23 10 13 15 25 10 39-4 12-15 19-28 17C12 70 4 60 7 47 9 32 22 25 34 3Z" />
      </g>
      <g className="flame-inner-layer">
        <path className="flame-mid" d="M31 24c4 10-5 15-2 24 2-6 7-8 10-15 6 8 8 16 5 25-3 7-9 11-17 10-8-1-13-8-11-16 2-10 10-15 15-28Z" />
      </g>
      <g className="flame-core-layer">
        <path className="flame-core" d="M30 43c1 6-4 9-3 15 2-3 5-5 7-9 4 5 4 10 2 14-2 4-6 6-10 4-5-2-6-7-3-12 2-5 5-7 7-12Z" />
      </g>
      <g className="flame-sparks">
        <circle cx="16" cy="27" r="1.5" />
        <circle cx="50" cy="15" r="1.2" />
      </g>
    </svg>
  </div>;
}
