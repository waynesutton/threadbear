// Upstream contributions badge SVG and 1080x1080 PNG export (profile.tsx).
// Drawn as a single self-contained SVG with system font stacks so downloading
// a PNG needs no extra packages: we inline /badge-bear.png as a data URL
// inside a clone of the SVG, render it onto a 1080x1080 canvas, and download.
import { forwardRef } from 'react';
import { activityLevel, addDays, formatDateRange, GRID_DAYS, GRID_WEEKS, type ContributionDraft } from './profile-contributions';

const SANS = '-apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", system-ui, sans-serif';
const MONO = '"SF Mono", ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';

const LEVEL_COLORS = ['#161b20', '#0f3d22', '#17612f', '#26a641', '#56d364'] as const;
const DAY_LABELS: readonly (string | null)[] = [null, 'Mon', null, 'Wed', null, 'Fri', null];

const BEAR_SRC = '/badge-bear.png';
const BADGE_SIZE = 1080;

let cachedBearDataUrl: Promise<string> | null = null;

function bearAsDataUrl(): Promise<string> {
  if (!cachedBearDataUrl) {
    cachedBearDataUrl = fetch(BEAR_SRC)
      .then((res) => {
        if (!res.ok) throw new Error('Could not load the Threadbear icon for export.');
        return res.blob();
      })
      .then(
        (blob) =>
          new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => (typeof reader.result === 'string' ? resolve(reader.result) : reject(new Error('Could not encode bear icon.')));
            reader.onerror = () => reject(new Error('Could not read bear icon.'));
            reader.readAsDataURL(blob);
          }),
      )
      .catch((err) => {
        // Reset cache on failure so a later retry can succeed.
        cachedBearDataUrl = null;
        throw err;
      });
  }
  return cachedBearDataUrl;
}

/** Rasterizes the rendered badge SVG to a 1080x1080 PNG Blob with the bear embedded. */
export async function renderBadgePng(svg: SVGSVGElement): Promise<Blob> {
  const bearUrl = await bearAsDataUrl();
  const clone = svg.cloneNode(true) as SVGSVGElement;
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  clone.setAttribute('width', String(BADGE_SIZE));
  clone.setAttribute('height', String(BADGE_SIZE));
  const bearEl = clone.querySelector('image[data-badge-bear="true"]');
  if (bearEl) {
    bearEl.setAttribute('href', bearUrl);
  }

  const xml = new XMLSerializer().serializeToString(clone);
  const svgBlob = new Blob([xml], { type: 'image/svg+xml;charset=utf-8' });
  const svgUrl = URL.createObjectURL(svgBlob);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not render badge SVG to image.'));
      el.src = svgUrl;
    });
    const canvas = document.createElement('canvas');
    canvas.width = BADGE_SIZE;
    canvas.height = BADGE_SIZE;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Could not create canvas context.');
    ctx.drawImage(img, 0, 0, BADGE_SIZE, BADGE_SIZE);
    const png = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
    if (!png) throw new Error('Could not encode badge PNG.');
    return png;
  } finally {
    URL.revokeObjectURL(svgUrl);
  }
}

/** Downloads the rendered badge SVG as a 1080x1080 PNG file. */
export async function downloadBadgePng(svg: SVGSVGElement, author: string): Promise<void> {
  const png = await renderBadgePng(svg);
  const url = URL.createObjectURL(png);
  try {
    const link = document.createElement('a');
    link.href = url;
    link.download = `threadbear-contributions-${author.replace(/[^A-Za-z0-9._-]/g, '') || 'badge'}.png`;
    document.body.appendChild(link);
    link.click();
    link.remove();
  } finally {
    // Keep the object URL alive briefly so the browser finishes starting the download.
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}

type OutcomeItem = {
  key: string;
  label: string;
  count: number;
  color: string;
  x: number;
  y: number;
};

export const ContributionBadge = forwardRef<SVGSVGElement, { data: ContributionDraft }>(function ContributionBadge({ data }, ref) {
  const outcomes: OutcomeItem[] = [
    { key: 'merged', label: 'Merged', count: data.merged, color: '#3fb950', x: 90, y: 630 },
    { key: 'ported', label: 'Ported by hand', count: data.ported, color: '#2a7d3b', x: 242, y: 630 },
    { key: 'swiftRetired', label: 'Swift app retired', count: data.swiftRetired, color: '#5b6675', x: 462, y: 630 },
    { key: 'passedOn', label: 'Passed on', count: data.passedOn, color: '#3b434e', x: 712, y: 630 },
    { key: 'withdrawn', label: 'Withdrawn', count: data.withdrawn, color: '#2a3038', x: 90, y: 666 },
    { key: 'open', label: 'Open', count: data.open, color: '#d4a72c', x: 260, y: 666 },
  ];

  // Outcome bar segments with 3px gaps between non-zero buckets.
  const barX = 90;
  const barY = 578;
  const barW = 900;
  const barH = 20;
  const barGap = 3;
  const nonZero = outcomes.filter((o) => o.count > 0);
  const totalPrs = nonZero.reduce((sum, o) => sum + o.count, 0);
  const segments: { key: string; x: number; width: number; color: string }[] = [];
  if (totalPrs > 0) {
    const usable = barW - barGap * (nonZero.length - 1);
    let cursor = barX;
    nonZero.forEach((item, idx) => {
      const remaining = barX + barW - cursor;
      const width = idx === nonZero.length - 1 ? remaining : Math.max(2, (usable * item.count) / totalPrs);
      segments.push({ key: item.key, x: cursor, width, color: item.color });
      cursor += width + barGap;
    });
  }

  const rateDigits = String(data.rate).length;
  const heroCaptionX = rateDigits <= 1 ? 272 : rateDigits === 2 ? 366 : 460;

  // Rolling 6-week activity grid (column-major: Sunday row 0 .. Saturday row 6).
  const gridX = 138;
  const gridY = 716;
  const cellSize = 24;
  const cellGap = 6.5;
  const cellStep = cellSize + cellGap;
  const cells: { key: string; x: number; y: number; fill: string; opacity: number }[] = [];
  const countLen = Math.min(GRID_DAYS, Math.max(data.gridCounts.length, GRID_WEEKS * 7));
  for (let i = 0; i < countLen; i++) {
    const col = Math.floor(i / 7);
    const row = i % 7;
    const day = addDays(data.gridStart, i);
    const count = data.gridCounts[i] ?? 0;
    const lvl = activityLevel(count);
    cells.push({
      key: day,
      x: gridX + col * cellStep,
      y: gridY + row * cellStep,
      fill: LEVEL_COLORS[lvl],
      opacity: day > data.to ? 0.18 : 1,
    });
  }

  const rangeText = formatDateRange(data.from, data.to);

  return (
    <svg
      ref={ref}
      className="pf-contrib-svg"
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 1080 1080"
      role="img"
      aria-label={`@${data.author} contributions to mikecann/threadbear: ${data.rate}% of reviewed PRs landed, ${data.prs} pull requests, ${data.issues} issues, ${data.landed} landed, ${data.contributions} total contributions`}
    >
      <defs>
        <clipPath id="tb-badge-card-clip">
          <rect x="38" y="38" width="1004" height="1004" rx="32" />
        </clipPath>
        <clipPath id="tb-badge-bar-clip">
          <rect x={barX} y={barY} width={barW} height={barH} rx="6.5" />
        </clipPath>
        <radialGradient id="tb-badge-glow" cx="100%" cy="0%" r="65%" fx="100%" fy="0%">
          <stop offset="0%" stopColor="#3fb950" stopOpacity="0.11" />
          <stop offset="100%" stopColor="#3fb950" stopOpacity="0" />
        </radialGradient>
        <filter id="tb-badge-bear-shadow" x="-20%" y="-15%" width="140%" height="145%">
          <feDropShadow dx="0" dy="10" stdDeviation="11" floodColor="#000000" floodOpacity="0.45" />
        </filter>
      </defs>

      {/* Outer dark frame */}
      <rect x="0" y="0" width="1080" height="1080" fill="#07090b" />

      {/* Card surface + top-right green glow */}
      <g clipPath="url(#tb-badge-card-clip)">
        <rect x="38" y="38" width="1004" height="1004" rx="32" fill="#0d1013" />
        <rect x="38" y="38" width="1004" height="1004" fill="url(#tb-badge-glow)" />
      </g>
      <rect x="38" y="38" width="1004" height="1004" rx="32" fill="none" stroke="#1b2026" strokeWidth="1.6" />

      {/* Header */}
      <text x="90" y="139" fontFamily={SANS} fontSize="39" fontWeight="650" letterSpacing="-0.6" fill="#eef1f4">
        @{data.author}
      </text>
      <text x="90" y="177" fontFamily={MONO} fontSize="21" fill="#7ee2a8">
        <tspan fill="#5d6672">$ </tspan>shipping to threadbear
      </text>
      <image
        data-badge-bear="true"
        href={BEAR_SRC}
        x="887"
        y="68"
        width="109"
        height="150"
        preserveAspectRatio="xMidYMid meet"
        filter="url(#tb-badge-bear-shadow)"
      />

      {/* Hero rate */}
      <text x="86" y="352" fontFamily={MONO} fontSize="168" fontWeight="600" letterSpacing="-8" fill="#3fb950">
        {data.rate}
        <tspan fontSize="72" fontWeight="500" letterSpacing="0" dx="4" fill="#7ee2a8">
          %
        </tspan>
      </text>
      <text x={heroCaptionX} y="314" fontFamily={SANS} fontSize="24" fill="#8a939e">
        of the PRs Mike reviewed
      </text>
      <text x={heroCaptionX} y="348" fontFamily={SANS} fontSize="24" fill="#8a939e">
        landed on main
      </text>

      {/* Four headline stats */}
      <line x1="90" y1="406" x2="990" y2="406" stroke="#1b2026" strokeWidth="1.6" />
      <line x1="90" y1="540" x2="990" y2="540" stroke="#1b2026" strokeWidth="1.6" />
      <line x1="315" y1="406" x2="315" y2="540" stroke="#1b2026" strokeWidth="1.6" />
      <line x1="540" y1="406" x2="540" y2="540" stroke="#1b2026" strokeWidth="1.6" />
      <line x1="765" y1="406" x2="765" y2="540" stroke="#1b2026" strokeWidth="1.6" />

      <text x="90" y="474" fontFamily={MONO} fontSize="45" fontWeight="600" fill="#eef1f4">
        {data.prs}
      </text>
      <text x="90" y="510" fontFamily={SANS} fontSize="19.5" fill="#8a939e">
        Pull requests
      </text>

      <text x="344" y="474" fontFamily={MONO} fontSize="45" fontWeight="600" fill="#eef1f4">
        {data.issues}
      </text>
      <text x="344" y="510" fontFamily={SANS} fontSize="19.5" fill="#8a939e">
        Issues
      </text>

      <text x="569" y="474" fontFamily={MONO} fontSize="45" fontWeight="600" fill="#3fb950">
        {data.landed}
      </text>
      <text x="569" y="510" fontFamily={SANS} fontSize="19.5" fill="#8a939e">
        Landed
      </text>

      <text x="794" y="474" fontFamily={MONO} fontSize="45" fontWeight="600" fill="#eef1f4">
        {data.contributions}
      </text>
      <text x="794" y="510" fontFamily={SANS} fontSize="19.5" fill="#8a939e">
        Contributions
      </text>

      {/* PR outcome stacked bar */}
      <g clipPath="url(#tb-badge-bar-clip)">
        {segments.length === 0 ? (
          <rect x={barX} y={barY} width={barW} height={barH} fill="#161b20" />
        ) : (
          segments.map((s) => <rect key={s.key} x={s.x} y={barY} width={s.width} height={barH} fill={s.color} />)
        )}
      </g>

      {/* PR outcome legend */}
      {outcomes.map((item) => (
        <g key={item.key}>
          <rect x={item.x} y={item.y - 14} width="14.5" height="14.5" rx="3.2" fill={item.color} />
          <text x={item.x + 24} y={item.y} fontFamily={SANS} fontSize="19.5" fill="#8a939e">
            <tspan fontFamily={MONO} fill="#eef1f4">
              {item.count}
            </tspan>{' '}
            {item.label}
          </text>
        </g>
      ))}

      {/* Weekly 6-week activity grid */}
      {DAY_LABELS.map((label, row) =>
        label ? (
          <text key={label} x="90" y={gridY + row * cellStep + 17.5} fontFamily={SANS} fontSize="16" fill="#5d6672">
            {label}
          </text>
        ) : null,
      )}
      {cells.map((cell) => (
        <rect key={cell.key} x={cell.x} y={cell.y} width={cellSize} height={cellSize} rx="6.5" fill={cell.fill} opacity={cell.opacity} />
      ))}

      {/* Activity meta & Less-to-More scale */}
      <text x="990" y="840" textAnchor="end" fontFamily={SANS} fontSize="21" fill="#8a939e">
        <tspan fontFamily={MONO} fontSize="24" fontWeight="600" fill="#eef1f4">
          {data.activeDays}
        </tspan>{' '}
        active {data.activeDays === 1 ? 'day' : 'days'}
      </text>
      <text x="990" y="877" textAnchor="end" fontFamily={SANS} fontSize="21" fill="#8a939e">
        <tspan fontFamily={MONO} fontSize="24" fontWeight="600" fill="#eef1f4">
          {data.busiestDay}
        </tspan>{' '}
        on the busiest day
      </text>
      <text x="834" y="919" textAnchor="end" fontFamily={SANS} fontSize="16" fill="#5d6672">
        Less
      </text>
      {LEVEL_COLORS.map((color, idx) => (
        <rect key={color} x={842 + idx * 21} y="906" width="16" height="16" rx="4.5" fill={color} />
      ))}
      <text x="990" y="919" textAnchor="end" fontFamily={SANS} fontSize="16" fill="#5d6672">
        More
      </text>

      {/* Footer */}
      <text x="90" y="985" fontFamily={SANS} fontSize="18" fill="#5d6672">
        {rangeText}
      </text>
      <text x="990" y="985" textAnchor="end" fontFamily={SANS} fontSize="18" fill="#5d6672">
        github.com/mikecann/threadbear
      </text>
    </svg>
  );
});
