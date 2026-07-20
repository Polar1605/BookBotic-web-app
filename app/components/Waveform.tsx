const PEAK_HEIGHTS = [10, 18, 26, 15, 22, 12, 20];

export default function Waveform({
  bars = 5,
  size = "md",
  color = "var(--accent-bright)",
  className = "",
}: {
  bars?: number;
  size?: "sm" | "md" | "lg";
  color?: string;
  className?: string;
}) {
  const scale = size === "sm" ? 0.6 : size === "lg" ? 1.5 : 1;
  const heights = PEAK_HEIGHTS.slice(0, bars);

  return (
    <div className={`flex items-center gap-[3px] ${className}`} aria-hidden="true">
      {heights.map((h, i) => (
        <span
          key={i}
          className="waveform-bar block w-[3px] rounded-full"
          style={{
            height: `${h * scale}px`,
            backgroundColor: color,
            animationDelay: `${i * 0.15}s`,
          }}
        />
      ))}
    </div>
  );
}
