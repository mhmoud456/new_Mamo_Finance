export function MamoLogo({
  size = 38,
  syncing = false,
  className = "",
}: {
  size?: number;
  syncing?: boolean;
  className?: string;
}) {
  return (
    <div
      className={`relative inline-grid shrink-0 place-items-center rounded-xl bg-gradient-to-br from-[#0B4F4A] to-[#0F766E] p-1.5 shadow-sm ring-1 ring-black/5 dark:ring-white/10 ${className}`}
      style={{ width: size, height: size }}
    >
      <svg
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={`h-full w-full mamo-logo-mark ${syncing ? "mamo-logo-sync" : ""}`}
        aria-label="Mamo Finance Logo"
      >
        <defs>
          <linearGradient id="mamoLeft" x1="10" y1="12" x2="32" y2="52" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#14B8A6" />
            <stop offset="100%" stopColor="#0D9488" />
          </linearGradient>
          <linearGradient id="mamoRight" x1="30" y1="12" x2="54" y2="52" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#5EEAD4" />
            <stop offset="100%" stopColor="#2DD4BF" />
          </linearGradient>
        </defs>
        {/* Left geometric pillar + diagonal ribbon */}
        <path
          d="M12 50V14C12 12.3431 13.3431 11 15 11H19.5C20.45 11 21.34 11.45 21.9 12.21L32 26L42.1 12.21C42.66 11.45 43.55 11 44.5 11H49C50.6569 11 52 12.3431 52 14V50C52 51.6569 50.6569 53 49 53H44C42.3431 53 41 51.6569 41 50V29.5L34.4 38.4C33.2 40.02 30.8 40.02 29.6 38.4L23 29.5V50C23 51.6569 21.6569 53 20 53H15C13.3431 53 12 51.6569 12 50Z"
          fill="url(#mamoLeft)"
        />
        {/* Crisp overlapping right architectural ribbon */}
        <path
          d="M32 26L42.1 12.21C42.66 11.45 43.55 11 44.5 11H49C50.6569 11 52 12.3431 52 14V50C52 51.6569 50.6569 53 49 53H44C42.3431 53 41 51.6569 41 50V29.5L34.4 38.4C33.8 39.21 32.9 39.61 32 39.61V26Z"
          fill="url(#mamoRight)"
        />
        {/* Amber coin dot accent */}
        <circle cx="32" cy="48.5" r="4.5" fill="#F59E0B" />
      </svg>
    </div>
  );
}
