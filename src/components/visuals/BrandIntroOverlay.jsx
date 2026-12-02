import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';

// Genuine brand loading transition driven by actual storefront catalog readiness — zero artificial delays
export default function BrandIntroOverlay({ isReady }) {
  const [dismissed, setDismissed] = useState(() => {
    try {
      return sessionStorage.getItem('asap_sky_intro_seen') === '1';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    if (isReady && !dismissed) {
      const timer = setTimeout(() => {
        setDismissed(true);
        try {
          sessionStorage.setItem('asap_sky_intro_seen', '1');
        } catch {
          // ignore
        }
      }, 220);
      return () => clearTimeout(timer);
    }
  }, [isReady, dismissed]);

  return (
    <AnimatePresence>
      {!dismissed && (
        <motion.div
          initial={{ opacity: 1 }}
          exit={{ opacity: 0, transition: { duration: 0.45, ease: 'easeOut' } }}
          className="fixed inset-0 z-[100] flex flex-col items-center justify-center bg-[#070708] text-white"
        >
          <div className="flex flex-col items-center gap-5 px-6 text-center">
            <div className="flex items-center gap-2.5">
              <span className="inline-block w-2.5 h-2.5 rounded-full bg-violet-500 animate-ping" />
              <span className="font-mono-tech text-xs tracking-[0.32em] text-zinc-400 uppercase">
                INITIALIZING FREQUENCY ENVIRONMENT
              </span>
            </div>
            <div className="font-display text-4xl sm:text-6xl font-extrabold tracking-tight">
              A$AP <span className="text-violet-400">SKY</span>
            </div>
            <div className="w-56 h-[2px] bg-zinc-800 rounded-full overflow-hidden">
              <motion.div
                className="h-full bg-gradient-to-r from-violet-600 via-violet-400 to-white"
                initial={{ width: '18%' }}
                animate={{ width: isReady ? '100%' : '76%' }}
                transition={{ duration: 0.35, ease: 'easeOut' }}
              />
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
