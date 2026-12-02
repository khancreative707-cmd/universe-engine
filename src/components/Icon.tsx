const PATHS: Record<string, string> = {
  play: 'M8 5.5v13l10.5-6.5z', pause: 'M7 5h3.5v14H7zM13.5 5H17v14h-3.5z', step: 'M6 5.5v13L15 12zM16 5h2.8v14H16z',
  reset: 'M5 12a7 7 0 1 0 2.4-5.3M7 2.8v4.4h4.4', panelLeft: 'M4 5h16v14H4zM9.5 5v14', panelRight: 'M4 5h16v14H4zM14.5 5v14',
  close: 'M6 6l12 12M18 6L6 18', view: 'M12 3v4M12 17v4M3 12h4M17 12h4M12 9.2a2.8 2.8 0 1 0 0 5.6a2.8 2.8 0 1 0 0-5.6',
  compare: 'M4 5h6.5v14H4zM13.5 5H20v14h-6.5z', chevron: 'M9 6l6 6-6 6', check: 'M5 12.5l4.5 4.5L19 7.5', plus: 'M12 5v14M5 12h14',
  trash: 'M5 7h14M9 7V4.5h6V7M7 7l1 12.5h8L17 7', help: 'M9.2 9a2.9 2.9 0 1 1 4.1 2.8c-.9.4-1.3 1-1.3 2v.4M12 17.6v.2', search: 'M10.5 4.5a6 6 0 1 0 0 12a6 6 0 1 0 0-12M15 15l5 5',
  restore: 'M4 7h10M18 7h2M4 17h2M10 17h10M16 4.5v5M8 14.5v5', arrow: 'M5 12h14M13 6l6 6-6 6',
};
const SOLID = new Set(['play', 'pause', 'step']);
export function Icon({ name, size = 18 }: { name: string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" fill={SOLID.has(name) ? 'currentColor' : 'none'} stroke={SOLID.has(name) ? 'none' : 'currentColor'} strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round">
      <path d={PATHS[name]} />
    </svg>
  );
}
export function Logo({ size = 26 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <ellipse cx="16" cy="16" rx="14" ry="5.6" transform="rotate(-28 16 16)" fill="none" stroke="#8f7bff" strokeWidth="1.5" />
      <circle cx="16" cy="16" r="6.2" fill="#dff7ff" />
      <path d="M16 9.8a6.2 6.2 0 0 1 0 12.4c2.6-1.7 3.6-3.7 3.6-6.2s-1-4.5-3.6-6.2z" fill="#52c9ee" />
      <circle cx="27.6" cy="9.6" r="2" fill="#6fe3ff" />
    </svg>
  );
}
