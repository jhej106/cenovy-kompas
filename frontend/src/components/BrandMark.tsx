interface BrandMarkProps {
  className?: string;
}

/**
 * Minimalistický černobílý znak Cenového Kompasu (v1.7.2):
 * Přerušený kruhový číselník kompasu se šikmou střelkou mířící přímo do průzoru.
 */
export function BrandMark({ className = 'h-8 w-8' }: BrandMarkProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <rect
        width="64"
        height="64"
        rx="16"
        className="fill-neutral-950 dark:fill-neutral-100"
      />
      <path
        d="M49.5 26A18.5 18.5 0 1 1 38 14.5"
        className="stroke-white dark:stroke-neutral-950"
        strokeWidth="4.2"
        strokeLinecap="round"
      />
      <polygon
        points="46.5,17.5 36.1,36.1 27.9,27.9"
        className="fill-white dark:fill-neutral-950"
      />
      <polygon
        points="22.5,41.5 27.9,27.9 36.1,36.1"
        className="fill-white dark:fill-neutral-950"
        fillOpacity="0.35"
      />
      <circle
        cx="32"
        cy="32"
        r="2.6"
        className="fill-neutral-950 dark:fill-neutral-100"
      />
    </svg>
  );
}
