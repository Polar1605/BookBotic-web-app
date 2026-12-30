// Inline rather than an <img> of /robot-head.svg so the eyes can blink.
export default function RobotHead({ label, className = "" }: { label: string; className?: string }) {
  return (
    <svg role="img" aria-label={label} viewBox="316 178 392 412" className={className}>
      {/* white outline that lifts the robot off the texture */}
      <g fill="#FFFFFF" stroke="#FFFFFF" strokeLinejoin="round">
        <path d="M512 232V306" strokeWidth="40" />
        <circle cx="512" cy="214" r="33" stroke="none" />
        <rect x="329" y="357" width="78" height="98" rx="32" stroke="none" />
        <rect x="617" y="357" width="78" height="98" rx="32" stroke="none" />
        <path d="M380 590V366a58 58 0 0 1 58-58h148a58 58 0 0 1 58 58V590" strokeWidth="44" />
      </g>
      <g className="fill-navy">
        <path d="M512 232V306" className="stroke-navy" strokeWidth="12" />
        <circle cx="512" cy="214" r="19" />
        <rect x="343" y="371" width="50" height="70" rx="20" />
        <rect x="631" y="371" width="50" height="70" rx="20" />
      </g>
      <path
        d="M380 590V366a58 58 0 0 1 58-58h148a58 58 0 0 1 58 58V590"
        fill="#FFFFFF"
        className="stroke-navy"
        strokeWidth="16"
      />
      <rect x="404" y="342" width="216" height="122" rx="44" className="fill-navy" />
      <g className="robot-eyes" fill="#FFFFFF">
        <circle cx="457" cy="396" r="16" />
        <circle cx="567" cy="396" r="16" />
      </g>
      <path d="M490 424Q512 444 534 424" fill="none" stroke="#FFFFFF" strokeWidth="10" strokeLinecap="round" />
    </svg>
  );
}
