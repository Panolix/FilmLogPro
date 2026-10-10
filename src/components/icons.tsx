interface IconProps {
  size?: number;
}

export function IconDashboard({ size = 15 }: IconProps) {
  return (
    <svg viewBox="0 0 16 16" width={size} height={size} fill="currentColor" aria-hidden="true">
      <path d="M1 1.5h6.2v6.2H1zM8.8 1.5H15v6.2H8.8zM1 8.7h6.2v6.2H1zM8.8 8.7H15v6.2H8.8z" />
    </svg>
  );
}

export function IconRolls({ size = 15 }: IconProps) {
  return (
    <svg viewBox="0 0 16 16" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
      <circle cx="8" cy="8" r="5.5" />
      <circle cx="8" cy="8" r="1.8" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function IconGear({ size = 15 }: IconProps) {
  return (
    <svg viewBox="0 0 16 16" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
      <rect x="1.5" y="4.5" width="13" height="9" rx="2" />
      <circle cx="8" cy="9" r="2.6" />
      <path d="M5.5 4.5l1.2-2h2.6l1.2 2" />
    </svg>
  );
}

export function IconStats({ size = 15 }: IconProps) {
  return (
    <svg viewBox="0 0 16 16" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
      <path d="M2.5 14V9M6.5 14V4.5M10.5 14V7M14 14V2.5" />
    </svg>
  );
}

export function IconDevLog({ size = 15 }: IconProps) {
  return (
    <svg viewBox="0 0 16 16" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M6.5 1.5h3M7 1.5v4.2L3.2 12a1.8 1.8 0 0 0 1.6 2.7h6.4a1.8 1.8 0 0 0 1.6-2.7L9 5.7V1.5" />
      <path d="M4.8 10.2h6.4" />
    </svg>
  );
}

export function IconChemistry({ size = 15 }: IconProps) {
  return (
    <svg viewBox="0 0 16 16" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" aria-hidden="true">
      <path d="M8 1.8s4.5 5.1 4.5 8.2a4.5 4.5 0 0 1-9 0C3.5 6.9 8 1.8 8 1.8z" />
    </svg>
  );
}

export function IconSettings({ size = 15 }: IconProps) {
  return (
    <svg viewBox="0 0 16 16" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true">
      <circle cx="8" cy="8" r="2.3" />
      <path d="M8 1.8v2.1M8 12.1v2.1M1.8 8h2.1M12.1 8h2.1M3.6 3.6l1.5 1.5M10.9 10.9l1.5 1.5M12.4 3.6l-1.5 1.5M5.1 10.9l-1.5 1.5" />
    </svg>
  );
}
