import React, { useEffect, useRef } from 'react';
import uPlot from 'uplot';
import 'uplot/dist/uPlot.min.css';

interface UPlotChartProps {
  title?: string;
  xData: number[];
  yData: number[];
  yCompare?: number[];
  xLabel?: string;
  yLabel?: string;
  compareLabel?: string;
  color?: string;
  compareColor?: string;
  height?: number;
  scatter?: boolean;
}

export const UPlotChart: React.FC<UPlotChartProps> = ({
  title,
  xData,
  yData,
  yCompare,
  yLabel = 'Primary',
  compareLabel = 'Compare',
  color = '#22d3ee',
  compareColor = '#a78bfa',
  height = 240,
  scatter = false,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const plotRef = useRef<uPlot | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || xData.length === 0 || yData.length === 0) return;

    const width = Math.max(280, el.clientWidth || 480);
    const series: uPlot.Series[] = [
      {},
      {
        label: yLabel,
        stroke: color,
        width: scatter ? 0 : 1.8,
        points: scatter ? { show: true, size: 4, fill: color } : { show: false },
      },
    ];

    const data: uPlot.AlignedData = [xData, yData];
    if (yCompare && yCompare.length === xData.length) {
      series.push({
        label: compareLabel,
        stroke: compareColor,
        width: 1.6,
        dash: [5, 3],
        points: { show: false },
      });
      data.push(yCompare);
    }

    const opts: uPlot.Options = {
      width,
      height,
      scales: {
        x: { time: false },
      },
      axes: [
        {
          stroke: '#64748b',
          grid: { stroke: 'rgba(148,163,184,0.1)' },
          ticks: { stroke: 'rgba(148,163,184,0.2)' },
          font: '11px JetBrains Mono, monospace',
        },
        {
          stroke: '#64748b',
          grid: { stroke: 'rgba(148,163,184,0.1)' },
          ticks: { stroke: 'rgba(148,163,184,0.2)' },
          font: '11px JetBrains Mono, monospace',
        },
      ],
      series,
      legend: { show: true },
      cursor: { drag: { x: true, y: false } },
    };

    if (plotRef.current) {
      plotRef.current.destroy();
    }
    plotRef.current = new uPlot(opts, data, el);

    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        if (plotRef.current && entry.contentRect.width > 120) {
          plotRef.current.setSize({ width: Math.floor(entry.contentRect.width), height });
        }
      }
    });
    observer.observe(el);

    return () => {
      observer.disconnect();
      if (plotRef.current) {
        plotRef.current.destroy();
        plotRef.current = null;
      }
    };
  }, [xData, yData, yCompare, yLabel, compareLabel, color, compareColor, height, scatter]);

  return (
    <div className="rounded-lg border border-slate-700/50 bg-[#070d1d]/90 p-3">
      {title && <div className="mb-2 text-xs font-medium text-[#bae6fd]">{title}</div>}
      <div ref={containerRef} className="w-full overflow-hidden text-xs" />
    </div>
  );
};
