export function WorklogEmblem({ className = 'h-8 w-8', color = 'currentColor' }) {
  return (
    <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
      {/* Radial segmented geometric mark inspired by modular brand identity */}
      <rect x="29" y="4" width="6" height="14" rx="2" fill={color} />
      <rect x="29" y="46" width="6" height="14" rx="2" fill={color} />
      <rect x="4" y="29" width="14" height="6" rx="2" fill={color} />
      <rect x="46" y="29" width="14" height="6" rx="2" fill={color} />
      <rect
        x="11.5"
        y="15.7"
        width="6"
        height="13"
        rx="2"
        transform="rotate(-45 11.5 15.7)"
        fill={color}
      />
      <rect
        x="40.5"
        y="44.7"
        width="6"
        height="13"
        rx="2"
        transform="rotate(-45 40.5 44.7)"
        fill={color}
      />
      <rect
        x="44.7"
        y="11.5"
        width="6"
        height="13"
        rx="2"
        transform="rotate(45 44.7 11.5)"
        fill={color}
      />
      <rect
        x="15.7"
        y="40.5"
        width="6"
        height="13"
        rx="2"
        transform="rotate(45 15.7 40.5)"
        fill={color}
      />
      <circle cx="32" cy="32" r="6" fill={color} />
    </svg>
  );
}

export function RotatingSeal({ className = 'h-24 w-24', textColor = '#101110' }) {
  return (
    <div className={`relative inline-flex items-center justify-center ${className}`}>
      <svg
        viewBox="0 0 120 120"
        className="h-full w-full animate-spin-slow"
        aria-hidden="true"
      >
        <defs>
          <path
            id="worklogSealPath"
            d="M 60, 60 m -42, 0 a 42,42 0 1,1 84,0 a 42,42 0 1,1 -84,0"
          />
        </defs>
        <text
          fill={textColor}
          fontSize="9.5"
          fontWeight="700"
          letterSpacing="3.2"
        >
          <textPath href="#worklogSealPath">
            WORKLOG • PROGRESS IN MOTION •
          </textPath>
        </text>
      </svg>
      <WorklogEmblem className="absolute h-7 w-7" color={textColor} />
    </div>
  );
}
