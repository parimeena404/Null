import React, { useMemo, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { Html, Line, OrbitControls } from '@react-three/drei';
import type * as THREE from 'three';
import { Activity, Cpu, FlaskConical, GitBranch, Globe2 } from 'lucide-react';
import { useInvestigation } from '../context/InvestigationContext';
import { EpistemicBadge } from '../components/common/EpistemicBadge';
import { ResearchCard } from '../components/common/ResearchCard';
import type { DestinationId } from '../types/null';

interface OrbitalNode {
  id: string;
  label: string;
  kind: 'core' | 'observation' | 'discovery' | 'world_event';
  pos: [number, number, number];
  color: string;
  targetDest: DestinationId;
  observationId?: string;
}

const ObservatoryNodeMesh: React.FC<{
  node: OrbitalNode;
  selected: boolean;
  onSelect: () => void;
}> = ({ node, selected, onSelect }) => {
  const meshRef = useRef<THREE.Mesh | null>(null);
  useFrame((_, delta) => {
    if (meshRef.current) {
      meshRef.current.rotation.y += delta * (node.kind === 'core' ? 0.35 : 0.2);
    }
  });

  const radius = node.kind === 'core' ? 0.65 : node.kind === 'discovery' ? 0.34 : 0.26;
  return (
    <group position={node.pos}>
      <mesh
        ref={meshRef}
        onClick={(e) => {
          e.stopPropagation();
          onSelect();
        }}
      >
        <octahedronGeometry args={[radius, 1]} />
        <meshStandardMaterial
          color={node.color}
          emissive={node.color}
          emissiveIntensity={selected ? 0.9 : 0.35}
          wireframe={node.kind === 'core'}
        />
      </mesh>
      <Html distanceFactor={10} position={[0, radius + 0.28, 0]} center>
        <button
          type="button"
          onClick={onSelect}
          className={`whitespace-nowrap rounded border px-1.5 py-0.5 text-[10px] font-mono backdrop-blur transition ${
            selected
              ? 'border-cyan-300 bg-cyan-950/90 text-cyan-100'
              : 'border-slate-700/80 bg-[#050914]/85 text-[#c8d6ee] hover:border-cyan-400/60'
          }`}
        >
          {node.label}
        </button>
      </Html>
    </group>
  );
};

class WebGLBoundary extends React.Component<
  { fallback: React.ReactNode; children: React.ReactNode },
  { hasError: boolean }
> {
  constructor(props: { fallback: React.ReactNode; children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  render() {
    if (this.state.hasError) return this.props.fallback;
    return this.props.children;
  }
}

export const Observatory: React.FC = () => {
  const {
    observations,
    discoveries,
    worldEvents,
    collections,
    selectedObservationId,
    setSelectedObservationId,
    navigate,
    performanceTier,
  } = useInvestigation();

  const [mode2D, setMode2D] = useState(false);
  const [focusedNode, setFocusedNode] = useState<OrbitalNode | null>(null);

  const nodes = useMemo<OrbitalNode[]>(() => {
    const list: OrbitalNode[] = [
      {
        id: 'core_observer',
        label: 'OBSERVER CORE',
        kind: 'core',
        pos: [0, 0, 0],
        color: '#22d3ee',
        targetDest: 'observer',
      },
    ];

    observations.slice(0, 8).forEach((o, i) => {
      const ang = (i / Math.max(1, Math.min(8, observations.length))) * Math.PI * 2;
      const r = 3.2;
      list.push({
        id: o.id,
        label: o.title.slice(0, 22),
        kind: 'observation',
        pos: [Math.cos(ang) * r, Math.sin(ang * 2) * 0.45, Math.sin(ang) * r],
        color: o.origin_class === 'real_world' ? '#10b981' : '#38bdf8',
        targetDest: 'structure_room',
        observationId: o.id,
      });
    });

    discoveries.slice(0, 4).forEach((d, i) => {
      const ang = (i / 4) * Math.PI * 2 + 0.4;
      const r = 4.9;
      list.push({
        id: d.id,
        label: d.title.slice(0, 22),
        kind: 'discovery',
        pos: [Math.cos(ang) * r, 0.9, Math.sin(ang) * r],
        color: '#a78bfa',
        targetDest: 'memory_vault',
      });
    });

    worldEvents.slice(0, 4).forEach((we, i) => {
      const ang = (i / 4) * Math.PI * 2 + 1.1;
      const r = 5.4;
      list.push({
        id: we.id,
        label: we.title.slice(0, 20),
        kind: 'world_event',
        pos: [Math.cos(ang) * r, -0.95, Math.sin(ang) * r],
        color: '#6366f1',
        targetDest: 'world_graph',
      });
    });

    return list;
  }, [discoveries, observations, worldEvents]);

  const handleNodeSelect = (n: OrbitalNode) => {
    setFocusedNode(n);
    if (n.observationId) setSelectedObservationId(n.observationId);
  };

  const render2DFallback = (
    <div className="h-full w-full p-5 overflow-auto bg-[#060c1c] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 content-start">
      {nodes.map((n) => (
        <button
          key={n.id}
          type="button"
          onClick={() => {
            handleNodeSelect(n);
            navigate(n.targetDest);
          }}
          className="text-left rounded-lg border border-slate-700/70 bg-[#0b1326] p-3 hover:border-cyan-400/60"
        >
          <div className="text-[10px] font-mono uppercase text-cyan-300">{n.kind}</div>
          <div className="mt-1 text-xs font-semibold text-[#eef4ff]">{n.label}</div>
          <div className="mt-1 text-[10px] text-[#64748b]">Jump → {n.targetDest.replace('_', ' ')}</div>
        </button>
      ))}
    </div>
  );

  const dpr: [number, number] = performanceTier === 'low_resource' ? [1, 1.2] : [1, 1.6];

  return (
    <div className="space-y-5">
      <div className="null-card p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="text-[11px] font-mono uppercase tracking-wider text-cyan-300">
            World 1 · The Observatory Command Environment
          </div>
          <h1 className="mt-1 text-lg font-bold text-[#eef4ff]">Spatial Navigation & Live Research Telemetry</h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 bg-[#070d1d] px-2.5 py-1 text-[11px] font-mono text-[#9fb0cc]">
            <Cpu className="h-3.5 w-3.5 text-cyan-300" />
            Tier: {performanceTier}
          </span>
          <button
            type="button"
            onClick={() => setMode2D((v) => !v)}
            className="rounded-lg border border-cyan-400/40 bg-cyan-500/15 px-3 py-1.5 text-xs font-medium text-cyan-100 hover:bg-cyan-500/25"
          >
            {mode2D ? 'Switch to 3D Canvas' : 'Switch to 2D Tactical View'}
          </button>
        </div>
      </div>

      {/* 3D / 2D Spatial Canvas */}
      <div className="null-card overflow-hidden relative h-[430px]">
        {mode2D ? (
          render2DFallback
        ) : (
          <WebGLBoundary fallback={render2DFallback}>
            <Canvas dpr={dpr} camera={{ position: [0, 4.2, 8.2], fov: 48 }}>
              <color attach="background" args={['#040814']} />
              <ambientLight intensity={0.7} />
              <pointLight position={[6, 8, 6]} intensity={1.4} color="#22d3ee" />
              <pointLight position={[-6, -4, -6]} intensity={0.8} color="#818cf8" />
              {nodes
                .filter((n) => n.kind !== 'core')
                .map((n) => (
                  <Line
                    key={`line-${n.id}`}
                    points={[
                      [0, 0, 0],
                      n.pos,
                    ]}
                    color={n.color}
                    opacity={0.28}
                    transparent
                    lineWidth={1}
                  />
                ))}
              {nodes.map((n) => (
                <ObservatoryNodeMesh
                  key={n.id}
                  node={n}
                  selected={focusedNode?.id === n.id || (n.observationId !== undefined && n.observationId === selectedObservationId)}
                  onSelect={() => handleNodeSelect(n)}
                />
              ))}
              <OrbitControls enableDamping dampingFactor={0.08} maxDistance={15} minDistance={2.5} />
            </Canvas>
          </WebGLBoundary>
        )}

        {focusedNode && (
          <div className="absolute bottom-3 left-3 z-20 rounded-lg border border-cyan-400/45 bg-[#070d1d]/90 px-3 py-2 text-xs backdrop-blur flex items-center gap-3">
            <div>
              <div className="text-[10px] font-mono uppercase text-cyan-300">{focusedNode.kind}</div>
              <div className="font-semibold text-[#eef4ff]">{focusedNode.label}</div>
            </div>
            <button
              type="button"
              onClick={() => navigate(focusedNode.targetDest)}
              className="rounded bg-cyan-500/25 border border-cyan-400/50 px-2.5 py-1 text-[11px] font-semibold text-cyan-100 hover:bg-cyan-500/35"
            >
              Enter {focusedNode.targetDest.replace(/_/g, ' ')}
            </button>
          </div>
        )}
      </div>

      {/* Quick Actions + Global Developments + Collections */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <ResearchCard title="Quick Observatory Portals" subtitle="Preserve active target context across worlds">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => navigate('structure_room')}
              className="flex items-center gap-2 rounded-lg border border-cyan-400/35 bg-cyan-500/10 p-2.5 text-xs text-cyan-100 hover:bg-cyan-500/20"
            >
              <Activity className="h-4 w-4 text-cyan-300" />
              Structure Room
            </button>
            <button
              type="button"
              onClick={() => navigate('parallel_universes')}
              className="flex items-center gap-2 rounded-lg border border-violet-400/35 bg-violet-500/10 p-2.5 text-xs text-violet-100 hover:bg-violet-500/20"
            >
              <GitBranch className="h-4 w-4 text-violet-300" />
              Parallel Universes
            </button>
            <button
              type="button"
              onClick={() => navigate('experiment_chamber')}
              className="flex items-center gap-2 rounded-lg border border-amber-400/35 bg-amber-500/10 p-2.5 text-xs text-amber-100 hover:bg-amber-500/20"
            >
              <FlaskConical className="h-4 w-4 text-amber-300" />
              Experiments
            </button>
            <button
              type="button"
              onClick={() => navigate('world_graph')}
              className="flex items-center gap-2 rounded-lg border border-indigo-400/35 bg-indigo-500/10 p-2.5 text-xs text-indigo-100 hover:bg-indigo-500/20"
            >
              <Globe2 className="h-4 w-4 text-indigo-300" />
              World Graph
            </button>
          </div>
        </ResearchCard>

        <ResearchCard title="Important Discoveries & Genomes" subtitle="Click any discovery to inspect its full computational genealogy">
          <div className="space-y-2">
            {discoveries.slice(0, 3).map((d) => (
              <button
                key={d.id}
                type="button"
                onClick={() => navigate('memory_vault')}
                className="w-full text-left flex items-center justify-between gap-2 rounded border border-slate-800 bg-[#070d1d] px-2.5 py-2 hover:border-emerald-400/40"
              >
                <span className="truncate text-xs text-[#eef4ff]">{d.title}</span>
                <EpistemicBadge value={d.verification_status} />
              </button>
            ))}
          </div>
        </ResearchCard>

        <ResearchCard title="Global Developments & Collections" subtitle="Local-first links">
          <div className="space-y-2">
            {worldEvents.slice(0, 2).map((we) => (
              <div key={we.id} className="rounded border border-slate-800 bg-[#070d1d] px-2.5 py-1.5 text-xs">
                <span className="font-mono text-[10px] text-indigo-300">{we.entity_type}</span> · {we.title}
              </div>
            ))}
            {collections.slice(0, 1).map((c) => (
              <div key={c.id} className="rounded border border-cyan-800/40 bg-cyan-950/20 px-2.5 py-1.5 text-xs text-cyan-200">
                Collection: {c.title} ({c.items.length} items)
              </div>
            ))}
          </div>
        </ResearchCard>
      </div>
    </div>
  );
};
