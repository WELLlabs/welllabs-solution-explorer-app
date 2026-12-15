import { createContext, useContext, useEffect, useLayoutEffect, useMemo, useState, useCallback, useRef } from "react";

/**
 * TourGuide v3 — Interactive Walkthrough with accurate positioning,
 * multi-arrow callouts, live element tracking, and visual parity with design.
 */

const TourContext = createContext(null);

export function TourProvider({
  children,
  steps = [],
  tourKey = "map-tour-v3",
  onStepChange,
  onComplete,
  autoStart = false,
}) {
  const [stepIndex, setStepIndex] = useState(-1);
  const storageKey = `tour-completed:${tourKey}`;
  const tourStartedRef = useRef(false);

  // Automatically start tour on mount/reload ONLY when autoStart is enabled (dashboard map view)
  useEffect(() => {
    if (!autoStart || steps.length === 0) return;

    const timer = setTimeout(() => {
      tourStartedRef.current = true;
      setStepIndex(0);
    }, 700);

    return () => clearTimeout(timer);
  }, [autoStart, steps.length]);

  // If autoStart transitions from true -> false (e.g. navigated into project view), close the tour
  const prevAutoStartRef = useRef(autoStart);
  useEffect(() => {
    if (prevAutoStartRef.current && !autoStart) {
      setStepIndex((curr) => (curr >= 0 ? -1 : curr));
    }
    prevAutoStartRef.current = autoStart;
  }, [autoStart]);

  const finish = useCallback(() => {
    setStepIndex(-1);
  }, []);

  const advance = useCallback(() => {
    setStepIndex((curr) => {
      if (curr + 1 >= steps.length) {
        return -1;
      }
      return curr + 1;
    });
  }, [steps.length]);

  const previous = useCallback(() => {
    setStepIndex((curr) => Math.max(0, curr - 1));
  }, []);

  const goTo = useCallback((idx) => {
    if (idx >= 0 && idx < steps.length) {
      setStepIndex(idx);
    }
  }, [steps.length]);

  const start = useCallback(() => {
    tourStartedRef.current = true;
    setStepIndex(0);
  }, []);

  // When tour transitions from running (stepIndex >= 0) to finished (-1), trigger onComplete
  useEffect(() => {
    if (stepIndex >= 0) {
      tourStartedRef.current = true;
    } else if (stepIndex === -1 && tourStartedRef.current) {
      tourStartedRef.current = false;
      if (typeof onComplete === "function") {
        onComplete();
      }
    }
  }, [stepIndex, onComplete]);

  // Trigger step change hook whenever stepIndex changes
  useEffect(() => {
    if (stepIndex >= 0 && stepIndex < steps.length) {
      const currentStep = steps[stepIndex];
      if (onStepChange) {
        onStepChange(stepIndex, currentStep);
      }
      if (typeof currentStep?.onEnter === "function") {
        currentStep.onEnter();
      }
    }
  }, [stepIndex, steps, onStepChange]);

  const value = {
    stepIndex,
    steps,
    currentStep: stepIndex >= 0 ? steps[stepIndex] : null,
    advance,
    previous,
    skip: finish,
    start,
    goTo,
    isRunning: stepIndex >= 0 && stepIndex < steps.length,
  };

  return (
    <TourContext.Provider value={value}>
      {children}
      {value.isRunning && <TourOverlay />}
    </TourContext.Provider>
  );
}

export function useTour() {
  const ctx = useContext(TourContext);
  if (!ctx) throw new Error("useTour must be used inside a TourProvider");
  return ctx;
}

/**
 * Measure DOM rects for the step's targets.
 * Retries and tracks dynamic changes (e.g. accordion animations, map popups).
 */
function useTargetRects(targets) {
  const [rects, setRects] = useState([]);
  const targetsKey = (targets || []).join(",");

  useEffect(() => {
    if (!targets || targets.length === 0) {
      setRects([]);
      return;
    }

    let isMounted = true;
    const stepStartedAt = performance.now();
    const lastRef = { current: null };

    const measure = () => {
      if (!isMounted) return;
      const found = [];

      for (const targetId of targets) {
        // Try data-tour attribute first
        let el = document.querySelector(`[data-tour="${targetId}"]`);
        // If not found, try as CSS selector directly (e.g. .leaflet-popup)
        if (!el && (targetId.startsWith(".") || targetId.startsWith("#"))) {
          el = document.querySelector(targetId);
        }
        // Fallback: special handler for leaflet popup if targetId is 'project-popup' or 'hotspot-popup'
        if (!el && (targetId === "project-popup" || targetId === "hotspot-popup")) {
          el = document.querySelector(".leaflet-popup");
        }

        if (el) {
          const rect = el.getBoundingClientRect();
          // Verify element is currently visible with non-zero dimensions
          if (rect.width > 0 && rect.height > 0) {
            found.push({
              id: targetId,
              element: el,
              top: rect.top,
              left: rect.left,
              right: rect.right,
              bottom: rect.bottom,
              width: rect.width,
              height: rect.height,
              centerX: rect.left + rect.width / 2,
              centerY: rect.top + rect.height / 2,
            });
          }
        }
      }

      // While the next step's target is still mounting, hold the previous
      // highlight in place so the spotlight glides instead of jumping away.
      if (found.length === 0 && performance.now() - stepStartedAt < 1500) return;

      // Only re-render when something actually moved (avoids per-frame renders when idle)
      const prev = lastRef.current;
      const changed =
        prev === null ||
        prev.length !== found.length ||
        found.some((r, i) =>
          r.id !== prev[i].id ||
          Math.abs(r.top - prev[i].top) > 0.5 ||
          Math.abs(r.left - prev[i].left) > 0.5 ||
          Math.abs(r.width - prev[i].width) > 0.5 ||
          Math.abs(r.height - prev[i].height) > 0.5
        );
      if (!changed) return;
      lastRef.current = found;
      setRects(found);
    };

    // Measure every frame so targets that scroll or animate are tracked without lag
    let rafId = 0;
    const loop = () => {
      measure();
      rafId = requestAnimationFrame(loop);
    };
    rafId = requestAnimationFrame(loop);

    return () => {
      isMounted = false;
      cancelAnimationFrame(rafId);
    };
  }, [targetsKey, targets]);

  return rects;
}

// Tour colours, from the site palette (styles/index.css)
const TOUR_COLORS = {
  bubble: "#285D35", // deep turf green — white text 7.8:1
  body: "#E6F0DE", // tea-green tint — 6.6:1 on the bubble
  accent: "#F2C230", // tuscan sun — primary button + highlight ring
  ink: "#1F2A24", // text on the accent — 8.9:1
  backdrop: "rgba(31, 42, 36, 0.6)",
};

const FADE_MS = 180;
// Time constant of the glide: ~99% of the way in about 4.6x this value (~400ms)
const GLIDE_TAU_MS = 85;

function makeRect(base, top, left, width, height) {
  return {
    ...base,
    top,
    left,
    width,
    height,
    right: left + width,
    bottom: top + height,
    centerX: left + width / 2,
    centerY: top + height / 2,
  };
}

/**
 * Glides the highlight rects toward wherever the targets currently are.
 * A single continuous animation loop chases the latest target, so new
 * measurements mid-move (scrolling, panels opening) just redirect the glide
 * instead of restarting it — no stop-and-go.
 */
function useSmoothRects(target) {
  const [shown, setShown] = useState(target);
  const shownRef = useRef(target);
  const targetRef = useRef(target);
  const rafRef = useRef(0);
  const lastTimeRef = useRef(0);

  useEffect(() => {
    targetRef.current = target;

    if (target.length === 0) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = 0;
      shownRef.current = target;
      const id = requestAnimationFrame(() => setShown(target));
      return () => cancelAnimationFrame(id);
    }

    // First highlight of a run grows out from the target's centre
    if (shownRef.current.length === 0) {
      shownRef.current = target.map((t) => makeRect(t, t.centerY, t.centerX, 0, 0));
    }

    if (rafRef.current) return; // loop already running; it will pick up the new target

    lastTimeRef.current = performance.now();
    const tick = (now) => {
      const dt = Math.min(64, now - lastTimeRef.current);
      lastTimeRef.current = now;
      const k = 1 - Math.exp(-dt / GLIDE_TAU_MS);
      const goal = targetRef.current;
      const from = shownRef.current;
      let settled = true;

      const next = goal.map((t, i) => {
        const f = from[i] || from[from.length - 1] || t;
        const step = (a, b) => {
          const v = a + (b - a) * k;
          if (Math.abs(b - v) > 0.4) settled = false;
          return v;
        };
        return makeRect(t, step(f.top, t.top), step(f.left, t.left), step(f.width, t.width), step(f.height, t.height));
      });

      const out = settled ? goal : next;
      shownRef.current = out;
      setShown(out);
      rafRef.current = settled ? 0 : requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
  }, [target]);

  useEffect(() => () => cancelAnimationFrame(rafRef.current), []);

  return shown;
}

function TourOverlay() {
  const { stepIndex, steps, advance, skip, previous } = useTour();
  const step = steps[stepIndex];
  const rects = useTargetRects(step?.targets);
  const bubbleRef = useRef(null);
  // "leaving" fades the bubble out before switching steps; "closing" fades the whole overlay out
  const [leaving, setLeaving] = useState(false);
  const [closing, setClosing] = useState(false);
  const navTimerRef = useRef(null);

  useEffect(() => () => clearTimeout(navTimerRef.current), []);

  const transitionTo = useCallback((action) => {
    if (navTimerRef.current) return;
    setLeaving(true);
    navTimerRef.current = setTimeout(() => {
      navTimerRef.current = null;
      action();
      // Let the new step render (and its target start moving) before fading back in
      requestAnimationFrame(() => setLeaving(false));
    }, FADE_MS);
  }, []);

  const handleClose = useCallback(() => {
    if (navTimerRef.current) clearTimeout(navTimerRef.current);
    setClosing(true);
    navTimerRef.current = setTimeout(() => {
      navTimerRef.current = null;
      skip();
    }, 220);
  }, [skip]);

  const isLastStep = stepIndex === steps.length - 1;
  const handleAdvance = useCallback(() => {
    if (isLastStep) handleClose();
    else transitionTo(advance);
  }, [isLastStep, handleClose, transitionTo, advance]);
  const handlePrevious = useCallback(() => transitionTo(previous), [transitionTo, previous]);

  // Auto-scroll target element into view smoothly wherever it appears (top or bottom)
  useEffect(() => {
    if (!step?.targets || step.targets.length === 0) return;

    const scrollToTarget = () => {
      for (const targetId of step.targets) {
        let el = document.querySelector(`[data-tour="${targetId}"]`);
        if (!el && (targetId.startsWith(".") || targetId.startsWith("#"))) {
          el = document.querySelector(targetId);
        }
        if (!el && (targetId === "project-popup" || targetId === "hotspot-popup")) {
          el = document.querySelector(".leaflet-popup");
        }

        if (el) {
          // Tall targets are aligned to the top so the bubble has room below them on small screens
          const isTall = el.getBoundingClientRect().height > window.innerHeight * 0.45;
          // Keep the target clear of the sticky app header
          el.style.scrollMarginTop = "84px";
          el.scrollIntoView({
            behavior: "smooth",
            block: isTall ? "start" : "center",
            inline: "nearest",
          });
          return true;
        }
      }
      return false;
    };

    // Targets such as the funding panel only mount after the step's setup runs,
    // so keep checking until one exists, then scroll once more after layout settles.
    let attempts = 0;
    let settleTimer;
    const pollTimer = setInterval(() => {
      attempts += 1;
      if (scrollToTarget() || attempts >= 20) {
        clearInterval(pollTimer);
        settleTimer = setTimeout(scrollToTarget, 300);
      }
    }, 150);

    return () => {
      clearInterval(pollTimer);
      clearTimeout(settleTimer);
    };
  }, [stepIndex, step]);

  const pad = 8;

  // Filter out any enclosing parent container rects if an inner child rect is present
  // (Prevents SVG evenodd fill rule from cancelling out cutout holes).
  // Memoized so the glide only reacts when the measured rects actually change.
  const measuredRects = useMemo(() => {
    const active = rects.filter((rA, idxA) =>
      !rects.some((rB, idxB) =>
        idxA !== idxB &&
        rA.left <= rB.left + 5 &&
        rA.top <= rB.top + 5 &&
        rA.right >= rB.right - 5 &&
        rA.bottom >= rB.bottom - 5
      )
    );
    return active.length > 0 ? active : rects;
  }, [rects]);
  const displayRects = useSmoothRects(measuredRects);
  const primaryRect = displayRects[0] || null;
  const placement = step?.placement || "right";

  // Build SVG path with cutouts for active elements using evenodd fill rule
  const vw = typeof window !== "undefined" ? window.innerWidth : 1920;
  const vh = typeof window !== "undefined" ? window.innerHeight : 1080;

  let maskPath = `M 0 0 L ${vw} 0 L ${vw} ${vh} L 0 ${vh} Z`;

  displayRects.forEach((r) => {
    const x = Math.max(0, r.left - pad);
    const y = Math.max(0, r.top - pad);
    const w = r.width + pad * 2;
    const h = r.height + pad * 2;
    const radius = 12;

    maskPath += ` M ${x + radius} ${y}` +
      ` h ${w - 2 * radius}` +
      ` a ${radius} ${radius} 0 0 1 ${radius} ${radius}` +
      ` v ${h - 2 * radius}` +
      ` a ${radius} ${radius} 0 0 1 -${radius} ${radius}` +
      ` h -${w - 2 * radius}` +
      ` a ${radius} ${radius} 0 0 1 -${radius} -${radius}` +
      ` v -${h - 2 * radius}` +
      ` a ${radius} ${radius} 0 0 1 ${radius} -${radius} Z`;
  });

  return (
    <div
      className="fixed inset-0 z-[9999] pointer-events-auto select-none"
      style={{
        overflow: "hidden",
        opacity: closing ? 0 : 1,
        transition: "opacity 220ms ease",
        animation: "tourOverlayIn 300ms ease-out",
      }}
      onClick={(e) => {
        // Allow clicks strictly inside the speech bubble (Skip, Back, Next, Cancel icon); block everything else
        if (bubbleRef.current && bubbleRef.current.contains(e.target)) {
          return;
        }
        e.preventDefault();
        e.stopPropagation();
      }}
      onMouseDown={(e) => {
        if (bubbleRef.current && bubbleRef.current.contains(e.target)) {
          return;
        }
        e.preventDefault();
        e.stopPropagation();
      }}
      onPointerDown={(e) => {
        if (bubbleRef.current && bubbleRef.current.contains(e.target)) {
          return;
        }
        e.preventDefault();
        e.stopPropagation();
      }}
    >
      <style
        dangerouslySetInnerHTML={{
          __html: `
            @keyframes tourOverlayIn { from { opacity: 0; } to { opacity: 1; } }
            @keyframes tourRingIn { from { opacity: 0; } to { opacity: 1; } }
          `,
        }}
      />

      {/* Dimmed backdrop SVG with open holes for cutouts */}
      <svg
        className="absolute inset-0 w-full h-full pointer-events-none"
        style={{ width: "100vw", height: "100vh" }}
      >
        <path
          d={maskPath}
          fill={TOUR_COLORS.backdrop}
          fillRule="evenodd"
        />
      </svg>

      {/* Glowing highlight rings around target elements */}
      {displayRects.map((r, i) => (
        <div
          key={i}
          className="absolute rounded-xl pointer-events-none"
          style={{
            animation: "tourRingIn 300ms ease-out",
            top: r.top - pad,
            left: r.left - pad,
            width: r.width + pad * 2,
            height: r.height + pad * 2,
            border: `3px solid ${TOUR_COLORS.accent}`,
            boxShadow: "0 0 0 4px rgba(242, 194, 48, 0.25), 0 0 22px rgba(242, 194, 48, 0.45)",
          }}
        />
      ))}

      {/* The Speech Bubble */}
      <TourBubble
        ref={bubbleRef}
        step={step}
        stepIndex={stepIndex}
        totalSteps={steps.length}
        primaryRect={primaryRect}
        allRects={displayRects}
        placement={placement}
        leaving={leaving}
        onAdvance={handleAdvance}
        onPrevious={handlePrevious}
        onSkip={handleClose}
      />
    </div>
  );
}

/**
 * Speech Bubble Component matching the visual styling of all provided screenshots.
 */
function TourBubble({
  step,
  stepIndex,
  totalSteps,
  primaryRect,
  allRects,
  placement,
  leaving,
  onAdvance,
  onPrevious,
  onSkip,
}) {
  const bubbleRef = useRef(null);
  const [bubbleHeight, setBubbleHeight] = useState(320);

  // Track bubble height before paint (and on any resize) so the position and beak never jump
  useLayoutEffect(() => {
    const el = bubbleRef.current;
    if (!el) return;
    setBubbleHeight(el.offsetHeight);
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => setBubbleHeight(el.offsetHeight));
    ro.observe(el);
    return () => ro.disconnect();
  }, [step]);

  // When multiple targets exist, compute a combined bounding box to center the bubble between them
  let targetBox = primaryRect;
  if (allRects && allRects.length > 1) {
    const minTop = Math.min(...allRects.map((r) => r.top));
    const maxBottom = Math.max(...allRects.map((r) => r.bottom));
    const maxRight = Math.max(...allRects.map((r) => r.right));
    const minLeft = Math.min(...allRects.map((r) => r.left));
    targetBox = {
      top: minTop,
      bottom: maxBottom,
      left: minLeft,
      right: maxRight,
      width: maxRight - minLeft,
      height: maxBottom - minTop,
      centerY: (minTop + maxBottom) / 2,
      centerX: (minLeft + maxRight) / 2,
    };
  }

  const bubbleWidth = getBubbleWidth();
  const compact = window.innerWidth < 640;

  // Compute bubble coordinates based on target rect and viewport
  const { side, ...position } = getBubblePosition(targetBox, placement, bubbleHeight, bubbleWidth);
  const isVertical = side === "top" || side === "bottom";

  // Target center for dynamic tail positioning
  const targetCenterY = targetBox ? targetBox.centerY : window.innerHeight * 0.45;
  const tailTopOffset = Math.max(
    36,
    Math.min(bubbleHeight - 48, targetCenterY - position.top - 18)
  );
  const targetCenterX = targetBox ? targetBox.centerX : window.innerWidth / 2;
  const tailLeftOffset = Math.max(24, Math.min(bubbleWidth - 48, targetCenterX - position.left - 14));

  const isFirst = stepIndex === 0;
  const isLast = stepIndex === totalSteps - 1;

  return (
    <div
      ref={bubbleRef}
      className="absolute pointer-events-auto animate-[bubbleFadeIn_0.3s_ease-out]"
      style={{
        ...position,
        width: `${bubbleWidth}px`,
        zIndex: 10000,
        opacity: leaving ? 0 : 1,
        transform: leaving ? "scale(0.97) translateY(6px)" : "scale(1) translateY(0)",
        transition: `opacity ${FADE_MS}ms ease, transform ${FADE_MS}ms ease`,
        willChange: "opacity, transform, top, left",
      }}
    >
      <style
        dangerouslySetInnerHTML={{
          __html: `
            @keyframes bubbleFadeIn {
              from { opacity: 0; transform: scale(0.96) translateY(6px); }
              to { opacity: 1; transform: scale(1) translateY(0); }
            }
          `,
        }}
      />

      {/* Bubble Container */}
      <div
        className="relative text-white rounded-3xl sm:rounded-[32px] p-5 sm:p-7 lg:p-8 shadow-2xl text-left"
        style={{
          backgroundColor: TOUR_COLORS.bubble,
          boxShadow:
            "0 24px 60px -12px rgba(31, 42, 36, 0.6), 0 0 0 1px rgba(255, 255, 255, 0.08)",
        }}
      >
        {/* Dynamic Beak / Tail — renders a beak for each target when multiple targets are highlighted */}
        {isVertical ? (
          targetBox && <Tail placement={side} leftOffset={tailLeftOffset} />
        ) : allRects && allRects.length > 1 ? (
          allRects.map((r, idx) => {
            const multiTailTop = Math.max(
              28,
              Math.min(bubbleHeight - 52, r.centerY - position.top - 18)
            );
            return (
              <Tail
                key={idx}
                placement={side}
                topOffset={multiTailTop}
              />
            );
          })
        ) : (
          targetBox && <Tail placement={side} topOffset={tailTopOffset} />
        )}

        {/* Top-right close button */}
        <button
          type="button"
          onClick={onSkip}
          aria-label="Close tour"
          className="absolute top-4 right-4 sm:top-5 sm:right-5 w-8 h-8 sm:w-9 sm:h-9 rounded-lg flex items-center justify-center font-bold text-white bg-white/10 hover:bg-white/20 transition-all cursor-pointer border-none active:scale-95"
          style={{
            fontSize: compact ? "15px" : "17px",
            lineHeight: 1,
          }}
        >
          ✕
        </button>

        {/* Bubble Title */}
        <h3
          className="text-white font-normal leading-snug tracking-tight mb-3 sm:mb-4 pr-10"
          style={{
            fontSize: compact ? "18px" : "23px",
            fontFamily:
              'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
          }}
        >
          {step.title}
        </h3>

        {/* Body Paragraphs with Italic font & optional custom pointer arrows */}
        <div className="flex flex-col gap-2 sm:gap-3 my-3 sm:my-4">
          {step.body?.map((item, idx) => {
            const hasArrow = item.arrow === true && (side === "left" || side === "right");
            return (
              <div
                key={idx}
                className="flex items-start gap-2.5"
                style={{
                  color: TOUR_COLORS.body,
                  fontSize: compact ? "14px" : "16px",
                  lineHeight: 1.5,
                  fontStyle: "italic",
                }}
              >
                {hasArrow && (
                  <span
                    aria-hidden="true"
                    className="shrink-0 font-bold text-lg not-italic text-white select-none"
                    style={{ marginTop: "-1px" }}
                  >
                    ←
                  </span>
                )}
                <span>{item.text}</span>
              </div>
            );
          })}
        </div>

        {/* Footer Actions: Skip Button & Next/Advance Controls */}
        <div className="mt-4 sm:mt-6 pt-3 flex items-center justify-between gap-2 border-t border-white/10">
          {/* Skip — secondary, so it stays quiet next to Next */}
          <button
            type="button"
            onClick={onSkip}
            className="px-3 py-2 -ml-3 rounded-lg bg-transparent hover:bg-white/10 text-white/85 hover:text-white text-[13px] font-semibold underline-offset-4 hover:underline transition-all cursor-pointer border-none"
          >
            Skip tour
          </button>

          <span className="text-[12px] text-white/75 font-semibold">
            {stepIndex + 1} / {totalSteps}
          </span>

          {/* Navigation Controls */}
          <div className="flex items-center gap-2">
            {!isFirst && (
              <button
                type="button"
                onClick={onPrevious}
                className="px-3.5 py-2 rounded-lg bg-white/10 hover:bg-white/20 text-white text-[13px] font-semibold transition-all cursor-pointer border-none"
              >
                Back
              </button>
            )}

            <button
              type="button"
              onClick={isLast ? onSkip : onAdvance}
              className="px-5 py-2 rounded-lg text-[13px] font-bold transition-all cursor-pointer border-none flex items-center gap-1.5 shadow-sm hover:brightness-105 active:scale-95"
              style={{ backgroundColor: TOUR_COLORS.accent, color: TOUR_COLORS.ink }}
            >
              <span>{isLast ? "Finish" : "Next"}</span>
              {!isLast && <span>→</span>}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * Speech Bubble Beak / Tail.
 * Dynamically points directly at the target element.
 */
function Tail({ placement, topOffset, leftOffset }) {
  const color = TOUR_COLORS.bubble;

  if (placement === "top" || placement === "bottom") {
    // Bubble above the target points down; bubble below the target points up
    const pointsDown = placement === "top";
    return (
      <div
        className="absolute w-0 h-0 pointer-events-none"
        style={{
          left: leftOffset,
          [pointsDown ? "bottom" : "top"]: -18,
          borderLeft: "14px solid transparent",
          borderRight: "14px solid transparent",
          [pointsDown ? "borderTop" : "borderBottom"]: `18px solid ${color}`,
        }}
      />
    );
  }

  if (placement === "left") {
    // Bubble on the left, beak on the right pointing right
    return (
      <div
        className="absolute w-0 h-0 pointer-events-none"
        style={{
          right: -24,
          top: topOffset,
          borderTop: "18px solid transparent",
          borderBottom: "18px solid transparent",
          borderLeft: `24px solid ${color}`,
        }}
      />
    );
  }

  if (placement !== "right") return null;

  return (
    <div
      className="absolute w-0 h-0 pointer-events-none"
      style={{
        left: -24,
        top: topOffset,
        borderTop: "18px solid transparent",
        borderBottom: "18px solid transparent",
        borderRight: `24px solid ${color}`,
      }}
    />
  );
}

const EDGE = 12;
const MAX_BUBBLE_WIDTH = 500;

function getBubbleWidth() {
  const vw = typeof window !== "undefined" ? window.innerWidth : 1440;
  return Math.min(MAX_BUBBLE_WIDTH, vw - EDGE * 2);
}

/**
 * Calculate the positioning of the bubble relative to the target element.
 * Prefers the requested side; falls back to below/above the target when the
 * side doesn't have room (phones and tablets), and docks to the bottom edge
 * as a last resort. Returns the side actually used so the tail can follow it.
 */
function getBubblePosition(rect, placement, bubbleHeight = 320, bubbleWidth = getBubbleWidth()) {
  const gap = 26;
  const vw = typeof window !== "undefined" ? window.innerWidth : 1440;
  const vh = typeof window !== "undefined" ? window.innerHeight : 900;
  const clampTop = (t) => Math.max(EDGE, Math.min(vh - bubbleHeight - EDGE, t));
  const clampLeft = (l) => Math.max(EDGE, Math.min(vw - bubbleWidth - EDGE, l));

  if (!rect) {
    return { side: "none", top: clampTop((vh - bubbleHeight) / 2), left: clampLeft((vw - bubbleWidth) / 2) };
  }

  const fitsLeft = rect.left - gap - bubbleWidth >= EDGE;
  const fitsRight = rect.right + gap + bubbleWidth <= vw - EDGE;

  if (placement === "left" && fitsLeft) {
    return { side: "left", top: clampTop(rect.centerY - bubbleHeight * 0.4), left: rect.left - bubbleWidth - gap };
  }
  if (placement !== "left" && fitsRight) {
    return { side: "right", top: clampTop(rect.centerY - bubbleHeight * 0.35), left: rect.right + gap };
  }
  if (placement !== "left" && fitsLeft) {
    return { side: "left", top: clampTop(rect.centerY - bubbleHeight * 0.4), left: rect.left - bubbleWidth - gap };
  }
  if (placement === "left" && fitsRight) {
    return { side: "right", top: clampTop(rect.centerY - bubbleHeight * 0.35), left: rect.right + gap };
  }

  const vGap = 22;
  const visibleTop = Math.max(0, rect.top);
  const visibleBottom = Math.min(vh, rect.bottom);
  const left = clampLeft(rect.centerX - bubbleWidth / 2);

  if (vh - visibleBottom - vGap - EDGE >= bubbleHeight) {
    return { side: "bottom", top: visibleBottom + vGap, left };
  }
  if (visibleTop - vGap - EDGE >= bubbleHeight) {
    return { side: "top", top: visibleTop - vGap - bubbleHeight, left };
  }
  return { side: "none", top: vh - bubbleHeight - EDGE, left };
}
