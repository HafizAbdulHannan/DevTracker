import { motion } from 'framer-motion';

interface DevTrackerLogoProps {
  size?: 'sm' | 'md' | 'lg';
  showWordmark?: boolean;
  animated?: boolean;
}

export function DevTrackerLogo({
  size = 'md',
  showWordmark = true,
  animated = true,
}: DevTrackerLogoProps) {
  const iconDims = size === 'sm' ? 'h-8 w-8' : size === 'lg' ? 'h-11 w-11' : 'h-9 w-9';
  const textSize = size === 'sm' ? 'text-base' : size === 'lg' ? 'text-2xl' : 'text-[18px]';

  return (
    <div className="inline-flex items-center gap-2.5 select-none">
      <motion.div
        whileHover={animated ? { scale: 1.04 } : undefined}
        transition={{ type: 'spring', stiffness: 380, damping: 24 }}
        className={`${iconDims} relative flex items-center justify-center rounded-xl bg-blue-600 shadow-sm overflow-hidden shrink-0`}
      >
        <svg viewBox="0 0 64 64" fill="none" className="h-full w-full p-1.5">
          <path
            d="M20 21L11 32L20 43"
            stroke="#FFFFFF"
            strokeWidth="4.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M44 21L53 32L44 43"
            stroke="#BFDBFE"
            strokeWidth="4.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M23 37L29 30L34 35L42 23"
            stroke="#FFFFFF"
            strokeWidth="4.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="42" cy="23" r="3.2" fill="#93C5FD" />
        </svg>
      </motion.div>

      {showWordmark ? (
        <span className={`font-display font-bold tracking-tight text-ink ${textSize}`}>
          Dev<span className="text-blue-600 dark:text-blue-400">Tracker</span>
        </span>
      ) : null}
    </div>
  );
}
