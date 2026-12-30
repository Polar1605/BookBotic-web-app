function Icon({
  size = 18,
  strokeWidth = 1.7,
  className,
  children,
}: {
  size?: number;
  strokeWidth?: number;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      {children}
    </svg>
  );
}

export function ChartIcon() {
  return (
    <Icon>
      <path d="M4 19V11M10 19V5M16 19v-6M21 19H3" />
    </Icon>
  );
}

export function AssistantIcon() {
  return (
    <Icon>
      <rect x="4" y="8" width="16" height="11" rx="4" />
      <path d="M12 8V4M9 13v1M15 13v1" />
    </Icon>
  );
}

export function InfoIcon() {
  return (
    <Icon>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 11v5M12 8v.1" />
    </Icon>
  );
}

export function PlusIcon() {
  return (
    <Icon size={16} strokeWidth={2.2}>
      <path d="M12 5v14M5 12h14" />
    </Icon>
  );
}

export function TrashIcon() {
  return (
    <Icon strokeWidth={1.8}>
      <path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5" />
    </Icon>
  );
}

export function CopyIcon() {
  return (
    <Icon size={17} strokeWidth={2}>
      <rect x="9" y="9" width="13" height="13" rx="2" />
      <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
    </Icon>
  );
}

export function CheckIcon() {
  return (
    <Icon size={17} strokeWidth={2}>
      <path d="M20 6 9 17l-5-5" />
    </Icon>
  );
}

export function SpinnerIcon() {
  return (
    <Icon size={16} strokeWidth={3} className="animate-spin">
      <circle cx="12" cy="12" r="9" className="opacity-25" />
      <path d="M21 12a9 9 0 0 0-9-9" />
    </Icon>
  );
}
