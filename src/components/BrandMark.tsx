/** Focus System ring mark (Brand Files/Focus-System-Logo). Colours come from theme tokens via CSS. */
export default function BrandMark() {
  return (
    <svg viewBox="0 0 64 64" aria-hidden="true">
      <g transform="translate(-6.4,-6.4) scale(1.2)">
        <circle className="mark-track" cx="32" cy="32" r="24" fill="none" strokeWidth="8" />
        <circle
          className="mark-arc"
          cx="32"
          cy="32"
          r="24"
          fill="none"
          strokeWidth="8"
          strokeLinecap="round"
          strokeDasharray="113.1 150.8"
          transform="rotate(-90 32 32)"
        />
        <circle className="mark-dot" cx="32" cy="32" r="8" />
      </g>
    </svg>
  );
}
