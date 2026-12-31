// Original drawings from the CEO's preview, in the colours of this site (see --art-* in styles.css).

/* One copy of a gene. The changed copy differs in shape as well as color. */
export function Gene({ x, y, changed }: { x: number; y: number; changed: boolean }) {
  return changed ? (
    <g>
      <rect x={x - 5} y={y - 15} width="10" height="30" rx="5" fill="#c96f2b" />
      <path
        d={`M${x - 5} ${y - 3}H${x + 5}M${x - 5} ${y + 3}H${x + 5}`}
        stroke="#fff"
        strokeWidth="2.5"
      />
    </g>
  ) : (
    <rect x={x - 5} y={y - 15} width="10" height="30" rx="5" fill="var(--blue)" />
  );
}

export function Person({ genes, small }: { genes: [boolean, boolean]; small?: boolean }) {
  const ill = genes[0] && genes[1];
  return (
    <svg
      className={small ? "h-auto w-12" : "h-auto w-20 md:w-24"}
      viewBox="0 0 90 130"
      aria-hidden="true"
    >
      <g fill={ill ? "#ffe7a8" : "#fff"} stroke="var(--ink)" strokeWidth="3">
        <circle cx="45" cy="24" r="20" />
        <path d="M8 127V88Q8 52 45 52T82 88V127Z" strokeLinejoin="round" />
      </g>
      <Gene x={34} y={92} changed={genes[0]} />
      <Gene x={56} y={92} changed={genes[1]} />
    </svg>
  );
}
