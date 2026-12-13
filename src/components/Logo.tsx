interface LogoProps {
  className?: string;
}

/**
 * Bespoke NoCoMTG emblem: a "tapped" terracotta card tucked behind a
 * Horsetooth Pine card framing the notched Horsetooth Rock / Front Range silhouette
 * beneath a 4-point compass spark.
 */
export function Logo({ className = 'h-10 w-10' }: LogoProps) {
  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      {/* Back "tapped" card in Front Range terracotta */}
      <g transform="rotate(14 34 34)">
        <rect
          x="19"
          y="9"
          width="34"
          height="46"
          rx="4.5"
          fill="#B4532A"
          stroke="#1C1915"
          strokeWidth="2"
        />
      </g>

      {/* Upright main card in Horsetooth Pine */}
      <rect
        x="11"
        y="9"
        width="34"
        height="46"
        rx="4.5"
        fill="#1E4D3B"
        stroke="#1C1915"
        strokeWidth="2"
      />

      {/* Inner editorial card border */}
      <rect
        x="15"
        y="13"
        width="26"
        height="38"
        rx="2"
        stroke="#F4EFE6"
        strokeOpacity="0.45"
        strokeWidth="1.25"
      />

      {/* 4-point compass / mana spark */}
      <path
        d="M34.5 17.5L35.7 20.8L39 22L35.7 23.2L34.5 26.5L33.3 23.2L30 22L33.3 20.8L34.5 17.5Z"
        fill="#E5A24C"
      />

      {/* Horsetooth Rock / Front Range notched ridge silhouette */}
      <path
        d="M15.6 46.5L22.5 34.5L26 37.5L29.5 30.5L32.8 33.8L36.2 29.8L40.4 39.5V50.4H15.6V46.5Z"
        fill="#F4EFE6"
      />

      {/* Foothills shadow facet */}
      <path
        d="M29.5 30.5L32.8 33.8L31.4 50.4H24.2L29.5 30.5Z"
        fill="#D9CEBC"
        fillOpacity="0.55"
      />
    </svg>
  );
}
