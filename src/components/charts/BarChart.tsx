import { translate } from '../../i18n';

/** Small dependency-free SVG bar chart. Always drawn left to right (time order). */
export interface BarDatum { label: string; value: number; secondary?: number }

export function BarChart({ data, max, height = 180, valueLabel = 'Value', secondaryLabel, ariaLabel }: {
  data: BarDatum[];
  max?: number;
  height?: number;
  valueLabel?: string;
  secondaryLabel?: string;
  ariaLabel: string;
}) {
  if (data.length === 0) return <p className="py-8 text-center text-sm text-slate-500">{translate('No data yet.')}</p>;
  const top = Math.max(1, max ?? Math.max(...data.map((d) => Math.max(d.value, d.secondary ?? 0))));
  const barArea = height - 28;
  const slot = 100 / data.length;
  return (
    <figure dir="ltr">
      <svg viewBox={`0 0 100 ${height}`} preserveAspectRatio="none" className="h-48 w-full" role="img" aria-label={ariaLabel}>
        {[0.25, 0.5, 0.75, 1].map((f) => (
          <line key={f} x1="0" x2="100" y1={barArea - barArea * f} y2={barArea - barArea * f} stroke="#e2ecf5" strokeWidth="0.3" vectorEffect="non-scaling-stroke" />
        ))}
        {data.map((d, i) => {
          const w = Math.min(slot * (d.secondary !== undefined ? 0.32 : 0.55), d.secondary !== undefined ? 6 : 10);
          const x = i * slot + (slot - (d.secondary !== undefined ? w * 2 + 1 : w)) / 2;
          const h1 = (d.value / top) * barArea;
          const h2 = ((d.secondary ?? 0) / top) * barArea;
          return (
            <g key={d.label}>
              <rect x={x} y={barArea - h1} width={w} height={h1} rx="1" fill="#2f7de1"><title>{`${d.label}: ${valueLabel} ${d.value}`}</title></rect>
              {d.secondary !== undefined && (
                <rect x={x + w + 1} y={barArea - h2} width={w} height={h2} rx="1" fill="#14a998"><title>{`${d.label}: ${secondaryLabel} ${d.secondary}`}</title></rect>
              )}
            </g>
          );
        })}
      </svg>
      <div className="mt-1 grid text-center text-[11px] text-slate-500" style={{ gridTemplateColumns: `repeat(${data.length}, minmax(0, 1fr))` }}>
        {data.map((d) => <span key={d.label} className="truncate">{d.label}</span>)}
      </div>
      {secondaryLabel && (
        <figcaption className="mt-2 flex justify-center gap-4 text-xs text-slate-600">
          <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-sm bg-brand-500" />{valueLabel}</span>
          <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-sm bg-teal-500" />{secondaryLabel}</span>
        </figcaption>
      )}
    </figure>
  );
}
