import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';

/**
 * Reusable animation timing presets.
 * - standard3s: Exact 3.2-second timeline specified in Step 2 of the design brief.
 * - extended8s: Extended 8.0-second slow-motion timeline for detailed inspection or presentation.
 */
export const TIMING_PRESETS = {
  standard3s: {
    totalDuration: 3200,
    bgFadeDuration: 350,
    dotAppearStart: 0,
    dotDuration: 600,
    wavesStart: 260,
    waveDuration: 950,
    waveStagger: 220,
    logoStart: 40,
    logoDuration: 700,
    sweepStart: 1000,
    sweepDuration: 650,
    nodesStart: 1400,
    nodesDuration: 700,
    textStart: 1800,
    textDuration: 650,
    revealStart: 2750,
    revealDuration: 450,
    skipAppearDelay: 150,
    skipFadeDuration: 200,
    reducedMotionHold: 800,
    reducedMotionFade: 400,
    glowPulseDuration: 1300,
  },
  extended8s: {
    totalDuration: 8000,
    bgFadeDuration: 600,
    dotAppearStart: 0,
    dotDuration: 1400,
    wavesStart: 600,
    waveDuration: 1700,
    waveStagger: 420,
    logoStart: 100,
    logoDuration: 1400,
    sweepStart: 2200,
    sweepDuration: 1100,
    nodesStart: 3200,
    nodesDuration: 1300,
    textStart: 4200,
    textDuration: 1100,
    revealStart: 7100,
    revealDuration: 900,
    skipAppearDelay: 300,
    skipFadeDuration: 240,
    reducedMotionHold: 1200,
    reducedMotionFade: 800,
    glowPulseDuration: 2800,
  },
} as const;

/**
 * Editable configuration for the Awaaz SplashIntro sequence.
 * Adjust any timing, color, ring count, node count, or glow value here.
 */
export const SPLASH_INTRO_CONFIG = {
  logoSrc: '/assets/aistudio/Mascot_logo_for_Munshi_16a9045d_15141ecb.jpg',
  brandName: 'Awaaz',
  taglineEn: 'Your voice, turned into action',
  taglineUr: 'آپ کی آواز، فوری عمل',
  sessionStorageKey: 'awaaz_splash_intro_seen',
  colors: {
    bgInner: '#0F5952',
    bgOuter: '#062623',
    primary: '#0B4A45',
    accentWave: '#6FD8C0',
    accentGlow: '#F4B73F',
    nodeLine: 'rgba(111, 216, 192, 0.42)',
    textPrimary: '#F7F3E8',
    textMuted: 'rgba(247, 243, 232, 0.82)',
  },
  // Switch to TIMING_PRESETS.extended8s anytime for an 8-second slow-motion intro
  timingsMs: TIMING_PRESETS.standard3s,
  rings: {
    count: 3,
    startScale: 0.12,
    endScale: 2.35,
    maxOpacity: 0.5,
  },
  nodes: {
    count: 7,
    innerRadius: 56,
    outerRadius: 118,
    dotRadius: 3.4,
  },
  glow: {
    minOpacity: 0.25,
    maxOpacity: 0.45,
    blurPx: 32,
  },
} as const;

interface SplashIntroProps {
  onComplete: () => void;
  appLoading?: boolean;
}

interface NodePoint {
  id: number;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  delayMs: number;
  useGold: boolean;
}

export function SplashIntro({ onComplete, appLoading = false }: SplashIntroProps) {
  const [prefersReducedMotion, setPrefersReducedMotion] = useState<boolean>(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return false;
    }
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });
  const [quickExiting, setQuickExiting] = useState(false);
  const [revealingToHeader, setRevealingToHeader] = useState(false);
  const [flyTransform, setFlyTransform] = useState<{
    x: number;
    y: number;
    scale: number;
  } | null>(null);

  const logoBoxRef = useRef<HTMLDivElement | null>(null);
  const completedRef = useRef(false);

  const finishIntro = useCallback(() => {
    if (completedRef.current) return;
    completedRef.current = true;
    onComplete();
  }, [onComplete]);

  const handleSkip = useCallback(() => {
    if (completedRef.current || quickExiting) return;
    setQuickExiting(true);
    window.setTimeout(() => {
      finishIntro();
    }, SPLASH_INTRO_CONFIG.timingsMs.skipFadeDuration);
  }, [finishIntro, quickExiting]);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setPrefersReducedMotion(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setPrefersReducedMotion(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    const { timingsMs } = SPLASH_INTRO_CONFIG;
    if (prefersReducedMotion) {
      const fadeTimer = window.setTimeout(() => {
        setQuickExiting(true);
      }, timingsMs.reducedMotionHold);
      const doneTimer = window.setTimeout(() => {
        finishIntro();
      }, timingsMs.reducedMotionHold + timingsMs.skipFadeDuration);

      return () => {
        window.clearTimeout(fadeTimer);
        window.clearTimeout(doneTimer);
      };
    }

    const revealTimer = window.setTimeout(() => {
      const logoEl = logoBoxRef.current;
      const headerCandidates = Array.from(
        document.querySelectorAll<HTMLElement>('[data-header-logo="true"]')
      );
      const targetEl = headerCandidates.find((el) => {
        const rect = el.getBoundingClientRect();
        return rect.width > 0 && rect.height > 0;
      });

      if (logoEl && targetEl) {
        const logoRect = logoEl.getBoundingClientRect();
        const targetRect = targetEl.getBoundingClientRect();
        const dx =
          targetRect.left +
          targetRect.width / 2 -
          (logoRect.left + logoRect.width / 2);
        const dy =
          targetRect.top +
          targetRect.height / 2 -
          (logoRect.top + logoRect.height / 2);
        const scale = targetRect.width / Math.max(1, logoRect.width);
        setFlyTransform({ x: dx, y: dy, scale });
      }
      setRevealingToHeader(true);
    }, timingsMs.revealStart);

    const doneTimer = window.setTimeout(() => {
      finishIntro();
    }, timingsMs.totalDuration);

    return () => {
      window.clearTimeout(revealTimer);
      window.clearTimeout(doneTimer);
    };
  }, [finishIntro, prefersReducedMotion]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' || event.key === 'Enter') {
        event.preventDefault();
        handleSkip();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleSkip]);

  const nodes = useMemo<NodePoint[]>(() => {
    const { count, innerRadius, outerRadius } = SPLASH_INTRO_CONFIG.nodes;
    const { nodesStart, nodesDuration } = SPLASH_INTRO_CONFIG.timingsMs;
    const center = 150;
    const stepDelay = Math.max(20, Math.floor(nodesDuration / (count * 2.2)));
    return Array.from({ length: count }, (_, idx) => {
      const baseAngle = (idx / count) * Math.PI * 2 - Math.PI / 2;
      const angle = baseAngle + Math.sin(idx * 2.35) * 0.14;
      const dist = outerRadius * (1 + Math.cos(idx * 1.85) * 0.08);
      return {
        id: idx,
        x1: center + Math.cos(angle) * innerRadius,
        y1: center + Math.sin(angle) * innerRadius,
        x2: center + Math.cos(angle) * dist,
        y2: center + Math.sin(angle) * dist,
        delayMs: nodesStart + idx * stepDelay,
        useGold: idx % 3 === 1,
      };
    });
  }, []);

  const ringIndices = useMemo(
    () => Array.from({ length: SPLASH_INTRO_CONFIG.rings.count }, (_, idx) => idx),
    []
  );

  const rootVars = useMemo(
    () =>
      ({
        '--awaaz-bg-duration': `${SPLASH_INTRO_CONFIG.timingsMs.bgFadeDuration}ms`,
        '--awaaz-dot-start': `${SPLASH_INTRO_CONFIG.timingsMs.dotAppearStart}ms`,
        '--awaaz-dot-duration': `${SPLASH_INTRO_CONFIG.timingsMs.dotDuration}ms`,
        '--awaaz-logo-start': `${SPLASH_INTRO_CONFIG.timingsMs.logoStart}ms`,
        '--awaaz-logo-duration': `${SPLASH_INTRO_CONFIG.timingsMs.logoDuration}ms`,
        '--awaaz-sweep-start': `${SPLASH_INTRO_CONFIG.timingsMs.sweepStart}ms`,
        '--awaaz-sweep-duration': `${SPLASH_INTRO_CONFIG.timingsMs.sweepDuration}ms`,
        '--awaaz-nodes-duration': `${SPLASH_INTRO_CONFIG.timingsMs.nodesDuration}ms`,
        '--awaaz-text-start': `${SPLASH_INTRO_CONFIG.timingsMs.textStart}ms`,
        '--awaaz-text-duration': `${SPLASH_INTRO_CONFIG.timingsMs.textDuration}ms`,
        '--awaaz-reveal-start': `${SPLASH_INTRO_CONFIG.timingsMs.revealStart}ms`,
        '--awaaz-reveal-duration': `${SPLASH_INTRO_CONFIG.timingsMs.revealDuration}ms`,
        '--awaaz-skip-delay': `${SPLASH_INTRO_CONFIG.timingsMs.skipAppearDelay}ms`,
        '--glow-min-opacity': String(SPLASH_INTRO_CONFIG.glow.minOpacity),
        '--glow-max-opacity': String(SPLASH_INTRO_CONFIG.glow.maxOpacity),
        '--glow-pulse-duration': `${SPLASH_INTRO_CONFIG.timingsMs.glowPulseDuration}ms`,
      }) as CSSProperties,
    []
  );

  const logoFlyStyle: CSSProperties = revealingToHeader && flyTransform
    ? {
        transform: `translate3d(${flyTransform.x}px, ${flyTransform.y}px, 0) scale(${flyTransform.scale})`,
        opacity: 0,
        transition: `transform ${SPLASH_INTRO_CONFIG.timingsMs.revealDuration}ms cubic-bezier(0.22, 1, 0.36, 1), opacity 140ms ease-out ${Math.max(0, SPLASH_INTRO_CONFIG.timingsMs.revealDuration - 140)}ms`,
        willChange: 'transform, opacity',
      }
    : {};

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${SPLASH_INTRO_CONFIG.brandName} intro — tap, or press Escape or Enter to skip`}
      style={rootVars}
      onClick={handleSkip}
      className={`fixed inset-0 z-[100] select-none cursor-pointer overflow-hidden ${
        quickExiting
          ? 'opacity-0 pointer-events-none transition-opacity duration-[240ms] ease-out'
          : 'opacity-100'
      }`}
    >
      {/* Background radial backdrop with expanding circular reveal mask */}
      {!prefersReducedMotion ? (
        <svg
          aria-hidden="true"
          viewBox="0 0 100 100"
          preserveAspectRatio="xMidYMid slice"
          className="awaaz-bg-layer fixed inset-0 w-full h-full pointer-events-none"
        >
          <defs>
            <radialGradient id="awaaz-bg-radial" cx="50%" cy="50%" r="65%">
              <stop offset="0%" stopColor={SPLASH_INTRO_CONFIG.colors.bgInner} />
              <stop offset="100%" stopColor={SPLASH_INTRO_CONFIG.colors.bgOuter} />
            </radialGradient>
            <radialGradient id="awaaz-iris-soft" cx="50%" cy="50%" r="50%">
              <stop offset="82%" stopColor="black" />
              <stop offset="100%" stopColor="white" />
            </radialGradient>
            <mask id="awaaz-iris-mask">
              <rect width="100" height="100" fill="white" />
              <circle
                cx="50"
                cy="50"
                r="92"
                fill="url(#awaaz-iris-soft)"
                className="awaaz-iris-hole"
              />
            </mask>
          </defs>
          <rect
            width="100"
            height="100"
            fill="url(#awaaz-bg-radial)"
            mask="url(#awaaz-iris-mask)"
          />
        </svg>
      ) : (
        <div
          aria-hidden="true"
          className="awaaz-reduced-fade fixed inset-0 pointer-events-none"
          style={{
            background: `radial-gradient(circle at 50% 50%, ${SPLASH_INTRO_CONFIG.colors.bgInner} 0%, ${SPLASH_INTRO_CONFIG.colors.bgOuter} 100%)`,
          }}
        />
      )}

      {/* Center Stage: Sound waves, nodes, and hero logo anchored at exact viewport center */}
      <div className="fixed inset-0 flex items-center justify-center pointer-events-none">
        <div
          className={`relative flex items-center justify-center ${
            !prefersReducedMotion && revealingToHeader
              ? 'opacity-0 transition-opacity duration-[220ms] ease-out'
              : ''
          }`}
          style={{
            width: 'clamp(104px, min(25vw, 24vh), 176px)',
            height: 'clamp(104px, min(25vw, 24vh), 176px)',
          }}
        >
          {/* Gentle breathing glow halo behind the logo */}
          {!prefersReducedMotion && (
            <div
              aria-hidden="true"
              className="awaaz-glow-halo absolute -inset-7 rounded-full pointer-events-none"
              style={{
                background: `radial-gradient(circle, ${SPLASH_INTRO_CONFIG.colors.accentWave} 0%, rgba(244, 183, 63, 0.25) 48%, transparent 72%)`,
                filter: `blur(${SPLASH_INTRO_CONFIG.glow.blurPx}px)`,
              }}
            />
          )}

          {/* Tiny glowing dot at center before waves expand */}
          {!prefersReducedMotion && (
            <div
              aria-hidden="true"
              className="awaaz-center-dot absolute w-3 h-3 rounded-full pointer-events-none"
              style={{
                backgroundColor: SPLASH_INTRO_CONFIG.colors.accentWave,
                boxShadow: `0 0 18px 4px ${SPLASH_INTRO_CONFIG.colors.accentWave}`,
              }}
            />
          )}

          {/* 3 concentric sound-wave rings expanding outward */}
          {!prefersReducedMotion &&
            ringIndices.map((idx) => (
              <div
                key={idx}
                aria-hidden="true"
                className="awaaz-wave-ring absolute inset-0 rounded-full pointer-events-none"
                style={
                  {
                    border: `1.5px solid ${
                      idx === 1
                        ? SPLASH_INTRO_CONFIG.colors.accentGlow
                        : SPLASH_INTRO_CONFIG.colors.accentWave
                    }`,
                    '--wave-delay': `${
                      SPLASH_INTRO_CONFIG.timingsMs.wavesStart +
                      idx * SPLASH_INTRO_CONFIG.timingsMs.waveStagger
                    }ms`,
                    '--wave-duration': `${SPLASH_INTRO_CONFIG.timingsMs.waveDuration}ms`,
                    '--wave-start-scale': String(SPLASH_INTRO_CONFIG.rings.startScale),
                    '--wave-end-scale': String(SPLASH_INTRO_CONFIG.rings.endScale),
                    '--wave-max-opacity': String(SPLASH_INTRO_CONFIG.rings.maxOpacity),
                  } as CSSProperties
                }
              />
            ))}

          {/* 7 subtle AI-agent nodes + hairline spokes around the logo */}
          {!prefersReducedMotion && (
            <svg
              aria-hidden="true"
              viewBox="0 0 300 300"
              className="awaaz-nodes-layer absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none overflow-visible"
              style={{ width: '210%', height: '210%' }}
            >
              {nodes.map((node) => (
                <g key={node.id}>
                  <line
                    x1={node.x1}
                    y1={node.y1}
                    x2={node.x2}
                    y2={node.y2}
                    stroke={
                      node.useGold
                        ? 'rgba(244, 183, 63, 0.36)'
                        : SPLASH_INTRO_CONFIG.colors.nodeLine
                    }
                    strokeWidth="1"
                    strokeLinecap="round"
                    pathLength={1}
                    className="awaaz-node-line"
                    style={{ '--node-delay': `${node.delayMs}ms` } as CSSProperties}
                  />
                  <circle
                    cx={node.x2}
                    cy={node.y2}
                    r={SPLASH_INTRO_CONFIG.nodes.dotRadius}
                    fill={
                      node.useGold
                        ? SPLASH_INTRO_CONFIG.colors.accentGlow
                        : SPLASH_INTRO_CONFIG.colors.accentWave
                    }
                    className="awaaz-node-dot"
                    style={{ '--node-delay': `${node.delayMs + 80}ms` } as CSSProperties}
                  />
                </g>
              ))}
            </svg>
          )}
        </div>
      </div>

      {/* Exact Hero Logo Container (separate layer so it flies smoothly into header on reveal) */}
      <div className="fixed inset-0 flex items-center justify-center pointer-events-none">
        <div
          ref={logoBoxRef}
          style={{
            width: 'clamp(104px, min(25vw, 24vh), 176px)',
            height: 'clamp(104px, min(25vw, 24vh), 176px)',
            ...logoFlyStyle,
          }}
          className={`relative rounded-full overflow-hidden bg-white shadow-[0_14px_38px_rgba(6,38,35,0.42)] flex items-center justify-center ${
            prefersReducedMotion ? 'awaaz-reduced-fade' : 'awaaz-logo-emerge'
          }`}
        >
          <img
            src={SPLASH_INTRO_CONFIG.logoSrc}
            alt={`${SPLASH_INTRO_CONFIG.brandName} logo`}
            referrerPolicy="no-referrer"
            className="w-full h-full object-contain"
          />

          {/* Diagonal light sweep clipped cleanly to logo bounding box (plays once) */}
          {!prefersReducedMotion && (
            <div
              aria-hidden="true"
              className="awaaz-light-sweep absolute -inset-y-8 left-0 w-1/2 pointer-events-none"
              style={{
                background:
                  'linear-gradient(90deg, rgba(255,255,255,0) 0%, rgba(255,255,255,0.65) 50%, rgba(255,255,255,0) 100%)',
              }}
            />
          )}
        </div>
      </div>

      {/* Brand Wordmark + English Tagline + Urdu Tagline + Optional Loading Progress */}
      <div
        className={`fixed inset-x-0 flex flex-col items-center px-6 text-center pointer-events-none ${
          !prefersReducedMotion && revealingToHeader
            ? 'opacity-0 transition-opacity duration-[220ms] ease-out'
            : ''
        }`}
        style={{
          top: 'calc(50% + clamp(68px, min(16vw, 15vh), 116px))',
        }}
      >
        <h1
          className={`font-splash-brand leading-none tracking-tight ${
            prefersReducedMotion ? 'awaaz-reduced-fade' : 'awaaz-text-title'
          }`}
          style={{
            fontSize: 'clamp(1.85rem, 4.2vw, 2.75rem)',
            color: SPLASH_INTRO_CONFIG.colors.textPrimary,
          }}
        >
          {SPLASH_INTRO_CONFIG.brandName}
        </h1>

        <p
          className={`mt-2 text-sm sm:text-base font-normal tracking-wide ${
            prefersReducedMotion ? 'awaaz-reduced-fade' : 'awaaz-text-tagline'
          }`}
          style={{ color: SPLASH_INTRO_CONFIG.colors.textMuted }}
        >
          {SPLASH_INTRO_CONFIG.taglineEn}
        </p>

        <p
          dir="rtl"
          lang="ur"
          className={`font-urdu-nastaliq mt-0.5 text-base sm:text-lg font-normal ${
            prefersReducedMotion ? 'awaaz-reduced-fade' : 'awaaz-text-urdu'
          }`}
          style={{ color: SPLASH_INTRO_CONFIG.colors.accentWave }}
        >
          {SPLASH_INTRO_CONFIG.taglineUr}
        </p>

        {appLoading && (
          <div
            aria-label="Loading workspace"
            className="mt-3 w-36 h-[2px] rounded-full overflow-hidden bg-white/15"
          >
            <div
              className="awaaz-progress-bar h-full w-1/2 rounded-full"
              style={{ backgroundColor: SPLASH_INTRO_CONFIG.colors.accentGlow }}
            />
          </div>
        )}
      </div>

      {/* Skip Button (appears after 0.5s, min 44x44px touch target) */}
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          handleSkip();
        }}
        className={`fixed bottom-5 end-5 sm:bottom-7 sm:end-7 z-10 min-h-[44px] min-w-[44px] px-4 py-2 rounded-xl border border-[#F7F3E8]/25 bg-[#062623]/75 text-sm font-medium text-[#F7F3E8] hover:bg-[#0B4A45] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6FD8C0] whitespace-nowrap transition-all ${
          revealingToHeader
            ? 'opacity-0 pointer-events-none duration-200'
            : prefersReducedMotion
              ? 'awaaz-reduced-fade'
              : 'awaaz-skip-btn'
        }`}
      >
        Skip
      </button>
    </div>
  );
}
