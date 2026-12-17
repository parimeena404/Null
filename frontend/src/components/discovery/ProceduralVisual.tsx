import React, { useMemo } from 'react';
import type { WallItemRef } from '../../types/null';

const HEIGHT_CLASS: Record<WallItemRef['aspectRatio'], string> = {
  tall: 'h-56',
  medium: 'h-44',
  compact: 'h-32',
  wide: 'h-36',
};

export const ProceduralVisual: React.FC<{ item: WallItemRef }> = ({ item }) => {
  const heightCls = HEIGHT_CLASS[item.aspectRatio];

  const visual = useMemo(() => {
    const rec = item.rawRecord;

    // 1. Observation visualizations driven by actual raw_payload
    if (item.kind === 'observation') {
      const payload = (rec.raw_payload as Record<string, unknown>) || {};
      if (Array.isArray(payload.values) && payload.values.length > 2) {
        const vals = (payload.values as number[]).slice(0, 180);
        const minV = Math.min(...vals);
        const maxV = Math.max(...vals);
        const span = maxV - minV || 1;
        const pts = vals
          .map((v, idx) => {
            const x = (idx / Math.max(1, vals.length - 1)) * 280 + 10;
            const y = 135 - ((v - minV) / span) * 110;
            return `${x.toFixed(1)},${y.toFixed(1)}`;
          })
          .join(' ');
        // Optional delay-phase preview in corner
        const phasePts = vals.slice(0, Math.min(80, vals.length - 1)).map((v, idx) => {
          const x = 235 + ((v - minV) / span) * 52;
          const y = 58 - ((vals[idx + 1] - minV) / span) * 48;
          return { x, y };
        });
        return (
          <svg viewBox="0 0 300 150" className="h-full w-full" aria-label={`Waveform preview for ${item.title}`}>
            <defs>
              <linearGradient id={`grad-${item.uid}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#39c6ff" stopOpacity="0.35" />
                <stop offset="100%" stopColor="#081222" stopOpacity="0.02" />
              </linearGradient>
            </defs>
            <rect width="300" height="150" fill="#061020" />
            <line x1="10" y1="80" x2="290" y2="80" stroke="#1e3a5f" strokeDasharray="3 3" strokeWidth="0.8" />
            <polygon points={`10,135 ${pts} 290,135`} fill={`url(#grad-${item.uid})`} />
            <polyline fill="none" stroke="#39c6ff" strokeWidth="1.8" points={pts} />
            <rect x="230" y="6" width="62" height="58" rx="6" fill="#050b18" stroke="#393b85" strokeWidth="0.8" />
            {phasePts.map((p, idx) => (
              <circle key={idx} cx={p.x} cy={p.y} r="1.1" fill="#8176d9" opacity="0.85" />
            ))}
          </svg>
        );
      }

      if (Array.isArray(payload.nodes) && Array.isArray(payload.edges)) {
        const nodes = (payload.nodes as Array<{ id: string; degree?: number }>).slice(0, 36);
        const edges = (payload.edges as Array<{ source: string; target: string }>).slice(0, 90);
        const posMap = new Map<string, { x: number; y: number; deg: number }>();
        nodes.forEach((n, idx) => {
          const ang = (idx / Math.max(1, nodes.length)) * Math.PI * 2;
          const deg = Number(n.degree ?? 1);
          const rad = deg >= 5 ? 28 + (idx % 3) * 10 : 54 + (idx % 4) * 6;
          posMap.set(String(n.id), { x: 150 + Math.cos(ang) * rad, y: 82 + Math.sin(ang) * (rad * 0.85), deg });
        });
        return (
          <svg viewBox="0 0 300 165" className="h-full w-full" aria-label={`Network topology for ${item.title}`}>
            <rect width="300" height="165" fill="#060f1f" />
            <circle cx="150" cy="82" r="64" fill="none" stroke="#102746" strokeWidth="1" />
            {edges.map((e, i) => {
              const p1 = posMap.get(String(e.source));
              const p2 = posMap.get(String(e.target));
              if (!p1 || !p2) return null;
              return <line key={i} x1={p1.x} y1={p1.y} x2={p2.x} y2={p2.y} stroke="#39c6ff" strokeOpacity="0.28" strokeWidth="0.9" />;
            })}
            {Array.from(posMap.entries()).map(([id, p]) => (
              <circle key={id} cx={p.x} cy={p.y} r={Math.min(6, 2 + p.deg * 0.45)} fill={p.deg >= 5 ? '#39c6ff' : '#8176d9'} />
            ))}
          </svg>
        );
      }

      if (Array.isArray(payload.matrix)) {
        const rows = (payload.matrix as number[][]).slice(0, 12);
        return (
          <svg viewBox="0 0 300 150" className="h-full w-full" aria-label={`Matrix projection for ${item.title}`}>
            <rect width="300" height="150" fill="#060f1f" />
            {rows.map((r, ri) =>
              r.slice(0, 8).map((val, ci) => {
                const norm = Math.max(0, Math.min(1, (Number(val) + 20) / 45));
                return (
                  <rect
                    key={`${ri}-${ci}`}
                    x={16 + ci * 34}
                    y={12 + ri * 10.5}
                    width="30"
                    height="8"
                    rx="2"
                    fill={`rgba(57, 198, 255, ${(0.15 + norm * 0.75).toFixed(2)})`}
                  />
                );
              })
            )}
          </svg>
        );
      }
    }

    // 2. Parallel Universe transformation visual
    if (item.kind === 'transformation') {
      const summary = (rec.output_summary as { delta?: Record<string, number> }) || {};
      const entries = Object.entries(summary.delta || {}).slice(0, 4);
      return (
        <svg viewBox="0 0 300 135" className="h-full w-full" aria-label={`Transformation branch ${item.title}`}>
          <rect width="300" height="135" fill="#0a0f24" />
          <path d="M 28 70 C 90 70, 95 36, 155 36" fill="none" stroke="#39c6ff" strokeWidth="1.8" />
          <path d="M 28 70 C 90 70, 95 102, 155 102" fill="none" stroke="#8176d9" strokeWidth="1.8" strokeDasharray="4 3" />
          <circle cx="28" cy="70" r="7" fill="#39c6ff" />
          <circle cx="155" cy="36" r="6" fill="#a8e6ff" />
          <circle cx="155" cy="102" r="6" fill="#8176d9" />
          {entries.map(([k, v], idx) => (
            <text key={k} x="174" y={28 + idx * 24} fill="#a8e6ff" fontSize="9.5" fontFamily="monospace">
              {k.slice(0, 14)}: {Number(v).toFixed(3)}
            </text>
          ))}
        </svg>
      );
    }

    // 3. Experiment outcome & metric spectrum
    if (item.kind === 'experiment') {
      const metrics = (rec.metrics as Record<string, unknown>) || {};
      const outcome = String(rec.outcome ?? 'inconclusive');
      const accent = outcome === 'validated' ? '#10b981' : outcome === 'refuted' || outcome === 'failed' ? '#f43f5e' : '#39c6ff';
      const nums = Object.entries(metrics)
        .filter(([, v]) => typeof v === 'number')
        .slice(0, 4);
      return (
        <svg viewBox="0 0 300 130" className="h-full w-full" aria-label={`Experiment metrics for ${item.title}`}>
          <rect width="300" height="130" fill="#071021" />
          <rect x="14" y="14" width="272" height="20" rx="4" fill="#102746" />
          <text x="22" y="27" fill={accent} fontSize="10" fontFamily="monospace">
            OUTCOME: {outcome.toUpperCase()}
          </text>
          {nums.map(([k, v], idx) => {
            const barW = Math.max(12, Math.min(180, Math.abs(Number(v)) * 120));
            return (
              <g key={k}>
                <text x="16" y={54 + idx * 20} fill="#9fb4d0" fontSize="9" fontFamily="monospace">
                  {k.slice(0, 18)}
                </text>
                <rect x="135" y={45 + idx * 20} width={barW} height="10" rx="3" fill={accent} opacity="0.75" />
                <text x="278" y={54 + idx * 20} textAnchor="end" fill="#e8f4ff" fontSize="9" fontFamily="monospace">
                  {Number(v).toFixed(3)}
                </text>
              </g>
            );
          })}
        </svg>
      );
    }

    // 4. World Event / Publication / Discovery / Hypothesis orbital card art
    const seed = item.uid.split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
    const primary = item.kind === 'world_event' ? '#393b85' : item.kind === 'discovery' ? '#10b981' : '#8176d9';
    const ringR = 26 + (seed % 18);
    return (
      <svg viewBox="0 0 300 140" className="h-full w-full" aria-label={`Visual card for ${item.title}`}>
        <rect width="300" height="140" fill="#071123" />
        <circle cx="150" cy="70" r={ringR + 22} fill="none" stroke={primary} strokeOpacity="0.35" strokeWidth="1" strokeDasharray="3 4" />
        <circle cx="150" cy="70" r={ringR} fill="none" stroke="#39c6ff" strokeOpacity="0.45" strokeWidth="1.2" />
        <circle cx="150" cy="70" r="8" fill={primary} opacity="0.9" />
        {[0, 1, 2, 3, 4].map((idx) => {
          const a = ((seed % 7) + idx) * 1.25;
          const nx = 150 + Math.cos(a) * (ringR + 12);
          const ny = 70 + Math.sin(a) * (ringR * 0.72);
          return (
            <g key={idx}>
              <line x1="150" y1="70" x2={nx} y2={ny} stroke="#a8e6ff" strokeOpacity="0.25" strokeWidth="0.9" />
              <circle cx={nx} cy={ny} r="3.2" fill="#39c6ff" opacity="0.85" />
            </g>
          );
        })}
      </svg>
    );
  }, [item]);

  return <div className={`w-full overflow-hidden rounded-t-[0.8rem] border-b border-slate-800/70 ${heightCls}`}>{visual}</div>;
};
