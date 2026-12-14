export interface StockHealthDonutProps {
  healthy: number;
  low: number;
  out: number;
  totalSkus: number;
}

export function StockHealthDonut({
  healthy,
  low,
  out,
  totalSkus,
}: StockHealthDonutProps) {
  const total = healthy + low + out;
  const safeTotal = total > 0 ? total : 1;

  const size = 168;
  const strokeWidth = 22;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;

  const segments = [
    { label: 'In Stock', count: healthy, color: 'var(--healthy)' },
    { label: 'Low Stock', count: low, color: 'var(--warning)' },
    { label: 'Out of Stock', count: out, color: 'var(--critical)' },
  ];

  let offset = 0;

  return (
    <div className="flex flex-col items-center gap-6 sm:flex-row sm:items-center">
      <div className="relative flex h-[168px] w-[168px] shrink-0 items-center justify-center">
        <svg
          width={size}
          height={size}
          viewBox={`0 0 ${size} ${size}`}
          role="img"
          aria-label={`Stock health: ${healthy} healthy, ${low} low, ${out} out of stock`}
          className="-rotate-90"
        >
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="var(--bg-muted)"
            strokeWidth={strokeWidth}
          />
          {total > 0 &&
            segments.map((seg) => {
              if (seg.count <= 0) return null;
              const segLen = (seg.count / safeTotal) * circumference;
              const dashArray = `${Math.max(0, segLen - 6)} ${circumference}`;
              const dashOffset = -offset;
              offset += segLen;
              return (
                <circle
                  key={seg.label}
                  cx={size / 2}
                  cy={size / 2}
                  r={radius}
                  fill="none"
                  stroke={seg.color}
                  strokeWidth={strokeWidth}
                  strokeLinecap="round"
                  strokeDasharray={dashArray}
                  strokeDashoffset={dashOffset}
                />
              );
            })}
        </svg>

        <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="text-[32px] leading-[36px] font-light tracking-[-0.02em] tabular-nums text-[var(--text-primary)]">
            {totalSkus}
          </span>
          <span className="text-[11px] font-medium text-[var(--text-tertiary)]">
            SKUs
          </span>
        </div>
      </div>

      <div className="flex-1 space-y-3 w-full">
        {segments.map((seg) => {
          const pct = total > 0 ? Math.round((seg.count / total) * 100) : 0;
          return (
            <div key={seg.label} className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span
                  aria-hidden="true"
                  className="h-2.5 w-2.5 rounded-full"
                  style={{ backgroundColor: seg.color }}
                />
                <span className="text-sm text-[var(--text-secondary)]">{seg.label}</span>
              </div>
              <div className="flex items-baseline gap-2 font-mono tabular-nums">
                <span className="text-sm font-medium text-[var(--text-primary)]">
                  {pct}%
                </span>
                <span className="text-xs text-[var(--text-tertiary)]">({seg.count})</span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
