interface AccordLogoProps {
  className?: string;
}

export default function AccordLogo({ className = "h-7 w-7" }: AccordLogoProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <rect
        x="2"
        y="2"
        width="60"
        height="60"
        rx="12"
        fill="#1A1816"
        stroke="#EAD29A"
        strokeOpacity="0.5"
        strokeWidth="2"
      />
      <path
        d="M16 20C24 20 29 25 29 32C29 39 24 44 16 44"
        stroke="#EAD29A"
        strokeWidth="4"
        strokeLinecap="round"
      />
      <path
        d="M48 20C40 20 35 25 35 32C35 39 40 44 48 44"
        stroke="#EAD29A"
        strokeWidth="4"
        strokeLinecap="round"
      />
      <line
        x1="15"
        y1="32"
        x2="23"
        y2="32"
        stroke="#EAD29A"
        strokeOpacity="0.65"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
      <line
        x1="41"
        y1="32"
        x2="49"
        y2="32"
        stroke="#EAD29A"
        strokeOpacity="0.65"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
      <circle
        cx="32"
        cy="32"
        r="6.5"
        fill="#BF341D"
        stroke="#EAD29A"
        strokeWidth="2"
      />
    </svg>
  );
}
