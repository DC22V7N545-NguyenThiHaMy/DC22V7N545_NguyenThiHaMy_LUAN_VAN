import { useId } from 'react';

// The HỲ.MA flower, the mark beside the wordmark (08/11/2026, in place of the ✳ glyph): five pointed petals in a loose
// pinwheel, wine red with a light side and a sheen. The preloader in app/templates/react.html draws the same flower in
// plain SVG; keep the two in step. Colours come from --hyma-flower-* (studio.css), lighter in dark mode and on the footer.

/** Petals as [direction in degrees, clockwise from pointing right; length], in a 100-unit box around the centre. */
const PETALS: ReadonlyArray<readonly [number, number]> = [[-95, 45.5], [-29.5, 44], [36, 38.5], [95, 44], [180, 44.5]];
/** One petal, one unit long, pointing right from the centre: an almond, pointed at both ends. */
const PETAL = 'M0 0C.26-.25.68-.27 1 0C.68.27.26.25 0 0Z';
/** The glossy streak along a petal's middle. */
const SHEEN = 'M.3-.035C.42-.075.6-.075.72-.04C.6-.015.42-.01.3-.035Z';
/** Petals start a little away from the centre, so the five tips meet without a blot in the middle. */
const BASE = 2.5;
/** The short lower-right petal is the palest, as in the drawn logo. */
const PALE = 2;

const color = (name: string, opacity?: number) => ({ stopColor: `var(--hyma-flower-${name})`, ...(opacity === undefined ? {} : { stopOpacity: opacity }) });

/**
 * `tone="brand"` is the logo flower in its colours; `tone="plain"` is the same shape in currentColor, for ornaments such
 * as the marquee. Always decorative: the link or text next to it carries the name.
 */
export function BrandFlower({ tone = 'brand', className = '' }: { tone?: 'brand' | 'plain'; className?: string }) {
  // Each flower has its own gradients; ids from useId may hold characters that do not belong in url(#…).
  const id = `hyma-flower-${useId().replace(/[^\w-]/g, '')}`;
  return (
    <svg className={`hyma-flower ${className}`.trim()} viewBox="-50 -50 100 100" aria-hidden="true" focusable="false">
      {tone === 'brand' && (
        <defs>
          <linearGradient id={`${id}-body`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" style={color('rim')} /><stop offset=".32" style={color('light')} />
            <stop offset=".6" style={color('body')} /><stop offset="1" style={color('edge')} />
          </linearGradient>
          <linearGradient id={`${id}-shade`} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" style={color('edge', 0.6)} /><stop offset=".4" style={color('edge', 0)} />
            <stop offset=".8" style={color('light', 0)} /><stop offset="1" style={color('light', 0.45)} />
          </linearGradient>
          <linearGradient id={`${id}-sheen`} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="#fff" stopOpacity="0" /><stop offset=".45" stopColor="#fff" stopOpacity=".8" /><stop offset="1" stopColor="#fff" stopOpacity="0" />
          </linearGradient>
        </defs>
      )}
      {PETALS.map(([angle, length], i) => (
        <g key={angle} transform={`rotate(${angle}) translate(${BASE} 0) scale(${length})`}>
          {tone === 'brand' ? (
            <>
              <path d={PETAL} fill={`url(#${id}-body)`} />
              <path d={PETAL} fill={`url(#${id}-shade)`} />
              {i === PALE && <path d={PETAL} fill="#fff" opacity=".14" />}
              <path d={SHEEN} fill={`url(#${id}-sheen)`} />
            </>
          ) : <path d={PETAL} fill="currentColor" />}
        </g>
      ))}
    </svg>
  );
}
