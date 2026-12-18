import React, { useId, useMemo, useState } from 'react';

export interface TrendPoint {
  date: string;
  label: string;
  total: number;
  secondary?: number;
}

export interface DonutSlice {
  key: string;
  label: string;
  value: number;
  color: string;
}

export interface ColumnBarDatum {
  key: string;
  label: string;
  value: number;
  sublabel?: string;
  color: string;
}

export interface AttributionDatum {
  source: string;
  total: number;
  avgScore: number;
  converted?: number;
}

export interface FunnelStep {
  key: string;
  label: string;
  count: number;
  colorFrom: string;
  colorTo: string;
}

const buildSmoothPath = (pts: Array<{ x: number; y: number }>): string => {
  if (pts.length === 0) return '';
  if (pts.length === 1) return `M ${pts[0].x} ${pts[0].y}`;
  let d = `M ${pts[0].x.toFixed(2)} ${pts[0].y.toFixed(2)}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i];
    const p1 = pts[i + 1];
    const cx1 = p0.x + (p1.x - p0.x) * 0.42;
    const cx2 = p1.x - (p1.x - p0.x) * 0.42;
    d += ` C ${cx1.toFixed(2)} ${p0.y.toFixed(2)}, ${cx2.toFixed(2)} ${p1.y.toFixed(2)}, ${p1.x.toFixed(2)} ${p1.y.toFixed(2)}`;
  }
  return d;
};

export const MiniSparkline: React.FC<{
  values: number[];
  color?: string;
  height?: number;
}> = ({ values, color = '#0062E3', height = 34 }) => {
  const uid = useId().replace(/:/g, '');
  const data = values.length > 1 ? values : [0, values[0] ?? 0];
  const width = 120;
  const padY = 4;
  const maxVal = Math.max(...data, 1);

  const pts = data.map((v, idx) => ({
    x: (idx / Math.max(data.length - 1, 1)) * width,
    y: height - padY - (v / maxVal) * (height - padY * 2),
  }));

  const linePath = buildSmoothPath(pts);
  const areaPath = `${linePath} L ${width} ${height} L 0 ${height} Z`;

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="w-full overflow-visible" style={{ height }}>
      <defs>
        <linearGradient id={`spark-${uid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.24" />
          <stop offset="100%" stopColor={color} stopOpacity="0.01" />
        </linearGradient>
      </defs>
      <path d={areaPath} fill={`url(#spark-${uid})`} />
      <path d={linePath} fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" />
      <circle
        cx={pts[pts.length - 1].x}
        cy={pts[pts.length - 1].y}
        r="2.6"
        fill={color}
        stroke="#ffffff"
        strokeWidth="1.2"
      />
    </svg>
  );
};

export const TrendAreaBarChart: React.FC<{
  data: TrendPoint[];
  mode: 'area' | 'bar';
  primaryLabel?: string;
  secondaryLabel?: string;
  chartHeight?: number;
}> = ({
  data,
  mode,
  primaryLabel = 'Total Enquiries',
  secondaryLabel = 'Qualified / Won',
  chartHeight = 230,
}) => {
  const uid = useId().replace(/:/g, '');
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const width = 760;
  const height = 240;
  const padL = 38;
  const padR = 16;
  const padT = 18;
  const padB = 34;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const hasSecondary = useMemo(
    () => data.some((d) => typeof d.secondary === 'number' && d.secondary > 0),
    [data]
  );

  const maxY = useMemo(() => {
    const raw = Math.max(
      ...data.map((d) => Math.max(d.total, d.secondary ?? 0)),
      3
    );
    return Math.ceil(raw * 1.15);
  }, [data]);

  const yTicks = useMemo(() => {
    const mid = Math.round(maxY / 2);
    return [0, mid, maxY];
  }, [maxY]);

  const primaryPts = useMemo(
    () =>
      data.map((d, i) => ({
        x: padL + (data.length <= 1 ? plotW / 2 : (i / (data.length - 1)) * plotW),
        y: padT + plotH - (d.total / Math.max(maxY, 1)) * plotH,
      })),
    [data, maxY, plotH, plotW]
  );

  const secondaryPts = useMemo(
    () =>
      data.map((d, i) => ({
        x: padL + (data.length <= 1 ? plotW / 2 : (i / (data.length - 1)) * plotW),
        y: padT + plotH - ((d.secondary ?? 0) / Math.max(maxY, 1)) * plotH,
      })),
    [data, maxY, plotH, plotW]
  );

  const primaryLine = useMemo(() => buildSmoothPath(primaryPts), [primaryPts]);
  const primaryArea = useMemo(() => {
    if (primaryPts.length === 0) return '';
    return `${primaryLine} L ${primaryPts[primaryPts.length - 1].x.toFixed(2)} ${(padT + plotH).toFixed(2)} L ${primaryPts[0].x.toFixed(2)} ${(padT + plotH).toFixed(2)} Z`;
  }, [primaryLine, primaryPts, plotH]);

  const secondaryLine = useMemo(() => buildSmoothPath(secondaryPts), [secondaryPts]);
  const secondaryArea = useMemo(() => {
    if (!hasSecondary || secondaryPts.length === 0) return '';
    return `${secondaryLine} L ${secondaryPts[secondaryPts.length - 1].x.toFixed(2)} ${(padT + plotH).toFixed(2)} L ${secondaryPts[0].x.toFixed(2)} ${(padT + plotH).toFixed(2)} Z`;
  }, [hasSecondary, secondaryLine, secondaryPts, plotH]);

  const activePoint = hoverIdx !== null ? data[hoverIdx] : null;
  const activeCoord = hoverIdx !== null ? primaryPts[hoverIdx] : null;

  if (data.length === 0) {
    return (
      <div className="h-[240px] flex items-center justify-center text-xs text-slate-400">
        No timeline data available for the selected range.
      </div>
    );
  }

  const slotW = plotW / Math.max(data.length, 1);

  return (
    <div className="relative select-none">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full overflow-visible"
        style={{ height: chartHeight }}
      >
        <defs>
          <linearGradient id={`area-pri-${uid}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#0062E3" stopOpacity="0.26" />
            <stop offset="85%" stopColor="#0062E3" stopOpacity="0.02" />
          </linearGradient>
          <linearGradient id={`area-sec-${uid}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#10B981" stopOpacity="0.22" />
            <stop offset="90%" stopColor="#10B981" stopOpacity="0.01" />
          </linearGradient>
          <linearGradient id={`bar-pri-${uid}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#0062E3" />
            <stop offset="100%" stopColor="#3B82F6" stopOpacity="0.82" />
          </linearGradient>
        </defs>

        {/* Horizontal dashed gridlines & Y ticks */}
        {yTicks.map((tick) => {
          const yPos = padT + plotH - (tick / Math.max(maxY, 1)) * plotH;
          return (
            <g key={tick}>
              <line
                x1={padL}
                x2={width - padR}
                y1={yPos}
                y2={yPos}
                stroke={tick === 0 ? '#cbd5e1' : '#e2e8f0'}
                strokeDasharray={tick === 0 ? undefined : '4 4'}
                strokeWidth="1"
              />
              <text
                x={padL - 8}
                y={yPos + 3.5}
                textAnchor="end"
                className="fill-slate-400 text-[10px] font-mono"
              >
                {tick}
              </text>
            </g>
          );
        })}

        {mode === 'area' ? (
          <>
            <path d={primaryArea} fill={`url(#area-pri-${uid})`} />
            {hasSecondary && <path d={secondaryArea} fill={`url(#area-sec-${uid})`} />}

            <path
              d={primaryLine}
              fill="none"
              stroke="#0062E3"
              strokeWidth="2.5"
              strokeLinecap="round"
            />
            {hasSecondary && (
              <path
                d={secondaryLine}
                fill="none"
                stroke="#10B981"
                strokeWidth="2"
                strokeDasharray="5 3"
                strokeLinecap="round"
              />
            )}

            {/* Hover crosshair */}
            {activeCoord && (
              <line
                x1={activeCoord.x}
                x2={activeCoord.x}
                y1={padT}
                y2={padT + plotH}
                stroke="#94a3b8"
                strokeDasharray="3 3"
                strokeWidth="1"
              />
            )}

            {/* Interactive Nodes */}
            {primaryPts.map((pt, idx) => {
              const isHovered = hoverIdx === idx;
              const sec = secondaryPts[idx];
              return (
                <g key={data[idx].date}>
                  <circle
                    cx={pt.x}
                    cy={pt.y}
                    r={isHovered ? 5.5 : data[idx].total > 0 ? 3.2 : 2}
                    fill={isHovered ? '#0062E3' : '#ffffff'}
                    stroke="#0062E3"
                    strokeWidth={isHovered ? 2.5 : 2}
                    className="transition-all duration-150"
                  />
                  {hasSecondary && (data[idx].secondary ?? 0) > 0 && (
                    <circle
                      cx={sec.x}
                      cy={sec.y}
                      r={isHovered ? 4.5 : 2.8}
                      fill={isHovered ? '#10B981' : '#ffffff'}
                      stroke="#10B981"
                      strokeWidth="2"
                    />
                  )}
                </g>
              );
            })}
          </>
        ) : (
          /* Grouped Column Bars Mode */
          data.map((d, idx) => {
            const centerX = padL + idx * slotW + slotW / 2;
            const barW = hasSecondary ? Math.min(slotW * 0.34, 16) : Math.min(slotW * 0.56, 26);
            const priH = Math.max((d.total / Math.max(maxY, 1)) * plotH, d.total > 0 ? 4 : 2);
            const priX = hasSecondary ? centerX - barW - 1.5 : centerX - barW / 2;
            const priY = padT + plotH - priH;

            const secVal = d.secondary ?? 0;
            const secH = Math.max((secVal / Math.max(maxY, 1)) * plotH, secVal > 0 ? 4 : 0);
            const secX = centerX + 1.5;
            const secY = padT + plotH - secH;

            const hovered = hoverIdx === idx;

            return (
              <g key={d.date}>
                {hovered && (
                  <rect
                    x={padL + idx * slotW + 2}
                    y={padT}
                    width={Math.max(slotW - 4, 8)}
                    height={plotH}
                    rx={6}
                    fill="#f1f5f9"
                  />
                )}
                <rect
                  x={priX}
                  y={priY}
                  width={barW}
                  height={priH}
                  rx={4}
                  fill={`url(#bar-pri-${uid})`}
                  opacity={hovered || hoverIdx === null ? 1 : 0.65}
                  className="transition-opacity duration-150"
                />
                {hasSecondary && secH > 0 && (
                  <rect
                    x={secX}
                    y={secY}
                    width={barW}
                    height={secH}
                    rx={4}
                    fill="#10B981"
                    opacity={hovered || hoverIdx === null ? 1 : 0.65}
                    className="transition-opacity duration-150"
                  />
                )}
              </g>
            );
          })
        )}

        {/* X Axis Date Labels + Invisible Wide Hover Zones */}
        {data.map((d, idx) => {
          const x =
            mode === 'area'
              ? primaryPts[idx].x
              : padL + idx * slotW + slotW / 2;
          const showLabel =
            data.length <= 8 || idx === 0 || idx === data.length - 1 || idx % 2 === 0;
          const zoneW = mode === 'area' ? plotW / Math.max(data.length - 1, 1) : slotW;

          return (
            <g key={`x-${d.date}`}>
              {showLabel && (
                <text
                  x={x}
                  y={height - 10}
                  textAnchor="middle"
                  className={`text-[10px] font-mono ${
                    hoverIdx === idx ? 'fill-[#0062E3] font-bold' : 'fill-slate-400'
                  }`}
                >
                  {d.label}
                </text>
              )}
              <rect
                x={Math.max(padL, x - zoneW / 2)}
                y={padT}
                width={zoneW}
                height={plotH + padB}
                fill="transparent"
                className="cursor-crosshair"
                onMouseEnter={() => setHoverIdx(idx)}
                onMouseLeave={() => setHoverIdx(null)}
              />
            </g>
          );
        })}
      </svg>

      {/* Interactive Floating Readout */}
      {activePoint && activeCoord && (
        <div
          className="pointer-events-none absolute top-2 z-20 rounded-lg bg-slate-900/95 text-white px-3 py-2 shadow-lg border border-slate-700/80 text-[11px] backdrop-blur-xs"
          style={{
            left: `${Math.min(Math.max((activeCoord.x / width) * 100, 12), 78)}%`,
            transform: 'translateX(-50%)',
          }}
        >
          <div className="font-mono text-[10px] text-slate-300 mb-1">{activePoint.label}</div>
          <div className="flex items-center gap-3 whitespace-nowrap">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-[#38BDF8]" />
              <span className="text-slate-200">{primaryLabel}:</span>
              <strong className="font-mono tabular-nums">{activePoint.total}</strong>
            </span>
            {hasSecondary && (
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-emerald-400" />
                <span className="text-slate-200">{secondaryLabel}:</span>
                <strong className="font-mono tabular-nums">{activePoint.secondary ?? 0}</strong>
              </span>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export const PipelineDonutChart: React.FC<{
  slices: DonutSlice[];
  centerHeadline: string;
  centerSublabel: string;
  compact?: boolean;
}> = ({ slices, centerHeadline, centerSublabel, compact = false }) => {
  const [hoveredKey, setHoveredKey] = useState<string | null>(null);
  const total = useMemo(() => slices.reduce((acc, s) => acc + s.value, 0), [slices]);

  const size = compact ? 140 : 196;
  const cx = size / 2;
  const cy = size / 2;
  const radius = compact ? 52 : 72;
  const baseStroke = compact ? 15 : 21;
  const hoverStroke = compact ? 19 : 26;
  const circumference = 2 * Math.PI * radius;

  const segments = useMemo(() => {
    let offset = 0;
    return slices.map((s) => {
      const share = total > 0 ? s.value / total : 0;
      const gap = total > 0 && slices.filter((x) => x.value > 0).length > 1 ? 3.5 : 0;
      const dashLen = Math.max(share * circumference - gap, share > 0 ? 4 : 0);
      const seg = {
        ...s,
        share,
        dashArray: `${dashLen} ${circumference}`,
        dashOffset: -offset,
      };
      offset += share * circumference;
      return seg;
    });
  }, [slices, total, circumference]);

  const activeSlice = segments.find((s) => s.key === hoveredKey) || null;

  return (
    <div className={`flex flex-col sm:flex-row items-center ${compact ? 'gap-3.5' : 'gap-5'}`}>
      <div
        className="relative shrink-0"
        style={{ width: size, height: size }}
      >
        <svg viewBox={`0 0 ${size} ${size}`} className="w-full h-full -rotate-90">
          <circle
            cx={cx}
            cy={cy}
            r={radius}
            fill="none"
            stroke="#f1f5f9"
            strokeWidth={baseStroke + 1}
          />
          {segments.map((seg) => {
            if (seg.value <= 0) return null;
            const isHovered = hoveredKey === seg.key;
            return (
              <circle
                key={seg.key}
                cx={cx}
                cy={cy}
                r={radius}
                fill="none"
                stroke={seg.color}
                strokeWidth={isHovered ? hoverStroke : baseStroke}
                strokeDasharray={seg.dashArray}
                strokeDashoffset={seg.dashOffset}
                strokeLinecap="butt"
                onMouseEnter={() => setHoveredKey(seg.key)}
                onMouseLeave={() => setHoveredKey(null)}
                className="cursor-pointer transition-all duration-200"
                opacity={hoveredKey && !isHovered ? 0.45 : 1}
              />
            );
          })}
        </svg>

        <div className={`absolute inset-0 flex flex-col items-center justify-center pointer-events-none text-center ${compact ? 'px-3' : 'px-6'}`}>
          <span className={`${compact ? 'text-lg' : 'text-2xl'} font-bold tracking-tight text-slate-900 tabular-nums leading-none`}>
            {activeSlice ? activeSlice.value : centerHeadline}
          </span>
          <span className="text-[10.5px] font-medium text-slate-500 mt-1 truncate max-w-full">
            {activeSlice
              ? `${activeSlice.label} (${Math.round(activeSlice.share * 100)}%)`
              : centerSublabel}
          </span>
        </div>
      </div>

      <div className="flex-1 w-full space-y-1.5 min-w-0">
        {segments.map((seg) => {
          const pct = total > 0 ? Math.round((seg.value / total) * 100) : 0;
          const isHovered = hoveredKey === seg.key;
          return (
            <div
              key={seg.key}
              onMouseEnter={() => setHoveredKey(seg.key)}
              onMouseLeave={() => setHoveredKey(null)}
              className={`px-2.5 py-1.5 rounded-lg flex items-center justify-between gap-2 text-xs transition-colors cursor-default ${
                isHovered ? 'bg-slate-100' : 'hover:bg-slate-50'
              }`}
            >
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className="w-2.5 h-2.5 rounded-sm shrink-0"
                  style={{ backgroundColor: seg.color }}
                />
                <span className="font-medium text-slate-700 truncate">{seg.label}</span>
              </div>
              <div className="flex items-center gap-2 shrink-0 font-mono tabular-nums">
                <span className="font-semibold text-slate-900">{seg.value}</span>
                <span className="text-[11px] text-slate-400 w-9 text-right">{pct}%</span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export const ConversionFunnelViz: React.FC<{
  steps: FunnelStep[];
}> = ({ steps }) => {
  const uid = useId().replace(/:/g, '');
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const topCount = Math.max(steps[0]?.count ?? 1, 1);

  if (steps.length === 0) return null;

  return (
    <div className="space-y-2">
      {steps.map((step, idx) => {
        const nextStep = steps[idx + 1];
        const prevCount = idx > 0 ? Math.max(steps[idx - 1].count, 1) : topCount;
        const pctOfTotal = Math.round((step.count / topCount) * 100);
        const stepRetention = idx === 0 ? 100 : Math.round((step.count / prevCount) * 100);

        const topWidth = Math.max((step.count / topCount) * 100, 18);
        const bottomWidth = nextStep
          ? Math.max((nextStep.count / topCount) * 100, 16)
          : Math.max(topWidth * 0.86, 14);

        const halfTop = topWidth / 2;
        const halfBot = bottomWidth / 2;

        return (
          <div
            key={step.key}
            onMouseEnter={() => setHoveredIdx(idx)}
            onMouseLeave={() => setHoveredIdx(null)}
            className={`group rounded-xl px-3 py-2 border transition-all ${
              hoveredIdx === idx
                ? 'border-blue-200 bg-blue-50/40'
                : 'border-slate-100 bg-slate-50/50 hover:bg-slate-50'
            }`}
          >
            <div className="grid grid-cols-12 items-center gap-3">
              <div className="col-span-4 min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="font-mono text-[10px] text-slate-400">0{idx + 1}</span>
                  <span className="text-xs font-semibold text-slate-800 truncate">{step.label}</span>
                </div>
                <span className="text-[10px] font-mono text-slate-500">
                  {pctOfTotal}% of inbound
                </span>
              </div>

              <div className="col-span-5">
                <svg viewBox="0 0 200 34" className="w-full h-8">
                  <defs>
                    <linearGradient id={`funnel-${uid}-${idx}`} x1="0" y1="0" x2="1" y2="0">
                      <stop offset="0%" stopColor={step.colorFrom} />
                      <stop offset="100%" stopColor={step.colorTo} />
                    </linearGradient>
                  </defs>
                  <polygon
                    points={`${(100 - halfTop).toFixed(1)},2 ${(100 + halfTop).toFixed(1)},2 ${(100 + halfBot).toFixed(1)},32 ${(100 - halfBot).toFixed(1)},32`}
                    fill={`url(#funnel-${uid}-${idx})`}
                    opacity={hoveredIdx === idx ? 1 : 0.92}
                  />
                  <text
                    x="100"
                    y="21"
                    textAnchor="middle"
                    className="fill-white text-[11px] font-mono font-bold"
                  >
                    {step.count}
                  </text>
                </svg>
              </div>

              <div className="col-span-3 text-right">
                {idx === 0 ? (
                  <span className="inline-block px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 font-mono text-[10px] font-medium">
                    Baseline
                  </span>
                ) : (
                  <span
                    className={`inline-block px-2 py-0.5 rounded-full font-mono text-[10px] font-semibold ${
                      stepRetention >= 70
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        : stepRetention >= 45
                        ? 'bg-blue-50 text-[#0062E3] border border-blue-200'
                        : 'bg-amber-50 text-amber-700 border border-amber-200'
                    }`}
                  >
                    {stepRetention}% pass
                  </span>
                )}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
};

export const ColumnDistributionChart: React.FC<{
  data: ColumnBarDatum[];
  height?: number;
}> = ({ data, height = 210 }) => {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const width = 520;
  const padL = 28;
  const padR = 14;
  const padT = 24;
  const padB = 40;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;
  const maxY = Math.max(...data.map((d) => d.value), 2);
  const ticks = [0, Math.round(maxY / 2), maxY];
  const slotW = plotW / Math.max(data.length, 1);

  if (data.length === 0) {
    return (
      <div className="h-[200px] flex items-center justify-center text-xs text-slate-400">
        No categorical breakdown available yet.
      </div>
    );
  }

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="w-full overflow-visible" style={{ height }}>
      {ticks.map((t) => {
        const y = padT + plotH - (t / Math.max(maxY, 1)) * plotH;
        return (
          <g key={t}>
            <line
              x1={padL}
              x2={width - padR}
              y1={y}
              y2={y}
              stroke={t === 0 ? '#cbd5e1' : '#e2e8f0'}
              strokeDasharray={t === 0 ? undefined : '3 3'}
            />
            <text x={padL - 6} y={y + 3.5} textAnchor="end" className="fill-slate-400 text-[10px] font-mono">
              {t}
            </text>
          </g>
        );
      })}

      {data.map((d, idx) => {
        const barW = Math.min(slotW * 0.54, 44);
        const x = padL + idx * slotW + (slotW - barW) / 2;
        const barH = Math.max((d.value / Math.max(maxY, 1)) * plotH, d.value > 0 ? 5 : 2);
        const y = padT + plotH - barH;
        const hovered = hoverIdx === idx;

        return (
          <g
            key={d.key}
            onMouseEnter={() => setHoverIdx(idx)}
            onMouseLeave={() => setHoverIdx(null)}
            className="cursor-default"
          >
            {hovered && (
              <rect
                x={padL + idx * slotW + 4}
                y={padT - 4}
                width={Math.max(slotW - 8, 10)}
                height={plotH + 8}
                rx={8}
                fill="#f8fafc"
              />
            )}
            <rect
              x={x}
              y={y}
              width={barW}
              height={barH}
              rx={6}
              fill={d.color}
              opacity={hovered || hoverIdx === null ? 1 : 0.6}
              className="transition-all duration-150"
            />
            <text
              x={x + barW / 2}
              y={y - 6}
              textAnchor="middle"
              className={`text-[11px] font-mono font-bold ${
                hovered ? 'fill-slate-900' : 'fill-slate-600'
              }`}
            >
              {d.value}
            </text>
            <text
              x={x + barW / 2}
              y={height - 20}
              textAnchor="middle"
              className="fill-slate-700 text-[10.5px] font-medium"
            >
              {d.label.length > 13 ? `${d.label.slice(0, 12)}…` : d.label}
            </text>
            {d.sublabel && (
              <text
                x={x + barW / 2}
                y={height - 7}
                textAnchor="middle"
                className="fill-slate-400 text-[9.5px] font-mono"
              >
                {d.sublabel}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
};

export const DualMetricAttributionChart: React.FC<{
  data: AttributionDatum[];
}> = ({ data }) => {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const width = 540;
  const height = 215;
  const padL = 34;
  const padR = 36;
  const padT = 22;
  const padB = 34;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  if (data.length === 0) {
    return (
      <div className="h-[200px] flex items-center justify-center text-xs text-slate-400">
        No UTM attribution sources recorded yet.
      </div>
    );
  }

  const maxVol = Math.max(...data.map((d) => d.total), 2);
  const slotW = plotW / Math.max(data.length, 1);

  const scorePts = data.map((d, idx) => ({
    x: padL + idx * slotW + slotW / 2,
    y: padT + plotH - (Math.min(Math.max(d.avgScore, 0), 100) / 100) * plotH,
  }));

  const scorePath = buildSmoothPath(scorePts);

  return (
    <div className="relative">
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-[215px] overflow-visible">
        {[0, 50, 100].map((s) => {
          const y = padT + plotH - (s / 100) * plotH;
          return (
            <g key={s}>
              <line
                x1={padL}
                x2={width - padR}
                y1={y}
                y2={y}
                stroke={s === 0 ? '#cbd5e1' : '#e2e8f0'}
                strokeDasharray={s === 0 ? undefined : '4 4'}
              />
              <text x={width - padR + 6} y={y + 3.5} className="fill-emerald-600 text-[9.5px] font-mono">
                {s}
              </text>
            </g>
          );
        })}

        {[0, Math.round(maxVol / 2), maxVol].map((v, i) => {
          const y = padT + plotH - (v / Math.max(maxVol, 1)) * plotH;
          return (
            <text
              key={`${v}-${i}`}
              x={padL - 6}
              y={y + 3.5}
              textAnchor="end"
              className="fill-slate-400 text-[10px] font-mono"
            >
              {v}
            </text>
          );
        })}

        {data.map((d, idx) => {
          const barW = Math.min(slotW * 0.45, 36);
          const x = padL + idx * slotW + (slotW - barW) / 2;
          const barH = Math.max((d.total / Math.max(maxVol, 1)) * plotH, 4);
          const y = padT + plotH - barH;
          const hovered = hoverIdx === idx;

          return (
            <g
              key={d.source}
              onMouseEnter={() => setHoverIdx(idx)}
              onMouseLeave={() => setHoverIdx(null)}
              className="cursor-default"
            >
              <rect
                x={x}
                y={y}
                width={barW}
                height={barH}
                rx={6}
                fill={hovered ? '#0062E3' : '#93C5FD'}
                className="transition-colors duration-150"
              />
              <text
                x={x + barW / 2}
                y={height - 10}
                textAnchor="middle"
                className={`text-[10.5px] font-mono capitalize ${
                  hovered ? 'fill-slate-900 font-bold' : 'fill-slate-600'
                }`}
              >
                {d.source || 'direct'}
              </text>
            </g>
          );
        })}

        <path d={scorePath} fill="none" stroke="#10B981" strokeWidth="2.4" strokeLinecap="round" />

        {scorePts.map((pt, idx) => {
          const hovered = hoverIdx === idx;
          return (
            <g key={`pt-${data[idx].source}`} className="pointer-events-none">
              <circle
                cx={pt.x}
                cy={pt.y}
                r={hovered ? 5.5 : 3.8}
                fill="#10B981"
                stroke="#ffffff"
                strokeWidth="2"
              />
              <text
                x={pt.x}
                y={pt.y - 9}
                textAnchor="middle"
                className="fill-emerald-700 text-[10px] font-mono font-bold"
              >
                {data[idx].avgScore.toFixed(0)}
              </text>
            </g>
          );
        })}
      </svg>

      {hoverIdx !== null && data[hoverIdx] && (
        <div className="mt-1 px-3 py-1.5 rounded-lg bg-slate-900 text-white text-[11px] flex items-center justify-between">
          <span className="font-mono capitalize">{data[hoverIdx].source}</span>
          <span className="font-mono tabular-nums">
            {data[hoverIdx].total} leads &bull; Avg Score {data[hoverIdx].avgScore.toFixed(1)}
          </span>
        </div>
      )}
    </div>
  );
};

export const RadialRingGauge: React.FC<{
  percent: number;
  displayText?: string;
  color?: string;
  size?: number;
  strokeWidth?: number;
}> = ({ percent, displayText, color = '#0062E3', size = 46, strokeWidth = 5 }) => {
  const clamped = Math.max(0, Math.min(100, percent));
  const radius = (size - strokeWidth) / 2;
  const circ = 2 * Math.PI * radius;
  const dash = (clamped / 100) * circ;

  return (
    <div className="relative inline-flex items-center justify-center shrink-0" style={{ width: size, height: size }}>
      <svg viewBox={`0 0 ${size} ${size}`} className="w-full h-full -rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="#e2e8f0"
          strokeWidth={strokeWidth}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth={strokeWidth}
          strokeDasharray={`${dash} ${circ}`}
          strokeLinecap="round"
        />
      </svg>
      <span className="absolute inset-0 flex items-center justify-center font-mono text-[10px] font-bold text-slate-800 tabular-nums">
        {displayText ?? `${Math.round(clamped)}`}
      </span>
    </div>
  );
};
