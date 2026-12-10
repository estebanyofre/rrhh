/** Ilustración propia del panel de acceso: barras y una línea en pasteles. */
export function IlustracionAcceso() {
  return (
    <svg viewBox="0 0 560 300" aria-hidden="true" className="h-auto w-full max-w-lg">
      <rect x="1" y="1" width="558" height="298" rx="18" fill="var(--on-dark)" fillOpacity="0.04" />

      <g opacity="0.9">
        <rect x="44" y="190" width="42" height="64" rx="8" fill="var(--lavender)" />
        <rect x="100" y="164" width="42" height="90" rx="8" fill="var(--soft-blue)" />
        <rect x="156" y="132" width="42" height="122" rx="8" fill="var(--mint)" />
        <rect x="212" y="148" width="42" height="106" rx="8" fill="var(--butter)" />
        <rect x="268" y="112" width="42" height="142" rx="8" fill="var(--coral)" />
        <rect x="324" y="94" width="42" height="160" rx="8" fill="var(--soft-purple)" />
      </g>

      <polyline
        points="58,150 116,126 172,96 228,112 284,70 340,54 420,72 492,40"
        fill="none"
        stroke="var(--on-dark)"
        strokeOpacity="0.85"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <g fill="var(--on-dark)">
        <circle cx="58" cy="150" r="4.5" />
        <circle cx="172" cy="96" r="4.5" />
        <circle cx="284" cy="70" r="4.5" />
        <circle cx="420" cy="72" r="4.5" />
        <circle cx="492" cy="40" r="4.5" />
      </g>

      <g fill="var(--on-dark)" fillOpacity="0.35">
        <rect x="44" y="266" width="180" height="6" rx="3" />
        <rect x="44" y="278" width="110" height="6" rx="3" />
      </g>
      <circle cx="492" cy="258" r="24" fill="var(--lavender)" fillOpacity="0.35" />
      <circle cx="492" cy="258" r="11" fill="var(--lavender)" />
    </svg>
  );
}
