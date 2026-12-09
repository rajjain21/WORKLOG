import { WorklogEmblem } from './WorklogMark';
import { labelize } from '../../utils/format';

export default function AuthTransitionOverlay({ transition }) {
  if (!transition) return null;

  const isLogin = transition.mode === 'login';
  const headline = isLogin
    ? `Welcome, ${transition.userName || 'Workspace User'}`
    : 'Session Closed Safely';
  const subPill = isLogin
    ? `${labelize(transition.role || 'workspace')} Portal • Manage Work • Track Progress`
    : 'Manage Work • Track Progress • Document Growth';

  return (
    <div
      className="fixed inset-0 z-50 overflow-hidden pointer-events-auto"
      role="status"
      aria-live="polite"
      aria-label={isLogin ? 'Entering workspace' : 'Signing out'}
    >
      {/* Leading Acid Lime Diagonal Ribbon (Bottom-Left -> Top-Right) */}
      <div
        className="absolute -inset-24 bg-[#B5E853] -rotate-12"
        style={{ animation: 'splashRibbonBLtoTR 0.98s cubic-bezier(0.77, 0, 0.175, 1) forwards' }}
      />

      {/* Secondary Charcoal Diagonal Layer */}
      <div
        className="absolute -inset-24 bg-[#191C19] border-2 border-[#252A24] -rotate-6"
        style={{
          animation: 'splashDiagonalBLtoTR 0.98s cubic-bezier(0.77, 0, 0.175, 1) forwards',
          animationDelay: '35ms',
        }}
      />

      {/* Main Graphite Splash Surface */}
      <div
        className="absolute inset-0 bg-[#101110] flex items-center justify-center overflow-hidden"
        style={{
          animation: 'splashDiagonalBLtoTR 0.98s cubic-bezier(0.77, 0, 0.175, 1) forwards',
          animationDelay: '65ms',
        }}
      >
        {/* Background Parallax Layer (drifts DOWN) */}
        <div
          className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center select-none"
          style={{ animation: 'parallaxDriftDown 0.98s ease-in-out forwards' }}
        >
          <span className="text-[18vw] font-black tracking-tighter text-[#191C19] leading-none">
            worklog
          </span>
          <div className="mt-6 h-72 w-72 rounded-full border border-[#252A24]" />
        </div>

        {/* Midground Emblem & Headline */}
        <div className="relative z-10 flex flex-col items-center text-center px-6">
          <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-[#B5E853] text-[#101110] shadow-xl">
            <WorklogEmblem className="h-9 w-9" color="#101110" />
          </div>
          <h2 className="mt-5 text-2xl sm:text-3xl font-extrabold tracking-tight text-[#F4F7F4]">
            {headline}
          </h2>
        </div>

        {/* Foreground Parallax Layer (drifts UP against background) */}
        <div
          className="pointer-events-none absolute inset-x-0 bottom-1/4 z-20 flex flex-col items-center gap-2 text-center px-4"
          style={{ animation: 'parallaxDriftUp 0.98s ease-in-out forwards' }}
        >
          <span className="rounded-full border border-[#B5E853]/35 bg-[#191C19]/90 px-4 py-1 text-xs font-semibold tracking-wider uppercase text-[#D9F99D]">
            {subPill}
          </span>
        </div>
      </div>
    </div>
  );
}
