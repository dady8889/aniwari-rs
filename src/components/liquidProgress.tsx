const WAVE_PATH =
  "M0 4Q12.5 0 25 4Q37.5 8 50 4Q62.5 0 75 4Q87.5 8 100 4Q112.5 0 125 4Q137.5 8 150 4Q162.5 0 175 4Q187.5 8 200 4V8H0Z";

export const LiquidProgress = ({ progress }: { progress: number }) => {
  const pct = progress * 100;

  return (
    <div
      className="absolute bottom-0 left-0 w-full pointer-events-none transition-[height] duration-500"
      style={{ height: `${pct}%` }}
    >
      <div className="absolute inset-0 bg-sky-500/30" />
      <svg
        className="absolute w-[200%] left-0"
        style={{ top: -4, animation: "liquid-wave 3s linear infinite" }}
        viewBox="0 0 200 8"
        preserveAspectRatio="none"
        height="8"
      >
        <path d={WAVE_PATH} fill="rgba(14, 165, 233, 0.25)" />
      </svg>
      <svg
        className="absolute w-[200%] left-0"
        style={{ top: -3, animation: "liquid-wave 7s linear infinite reverse" }}
        viewBox="0 0 200 8"
        preserveAspectRatio="none"
        height="6"
      >
        <path d={WAVE_PATH} fill="rgba(14, 165, 233, 0.15)" />
      </svg>
    </div>
  );
};
