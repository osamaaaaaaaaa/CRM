/** The plug the integrations screen hangs on in the sidebar. */
export function IntegrationsIcon({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M9 3v5M15 3v5" />
      <path d="M6 8h12v3.5a6 6 0 0 1-12 0V8Z" />
      <path d="M12 17.5V21" />
    </svg>
  );
}
