import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { Html, Line, OrbitControls, Stars } from '@react-three/drei';
import type * as THREE from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import { Activity, Cpu, FlaskConical, GitBranch, Globe2, LayoutGrid, RotateCcw } from 'lucide-react';
import { useInvestigation } from '../context/InvestigationContext';
import { EpistemicBadge } from '../components/common/EpistemicBadge';
import { ResearchCard } from '../components/common/ResearchCard';
import type { DestinationId } from '../types/null';

interface OrbitalNode {
  id: string;
  recordId: string;
  label: string;
  subtitle: string;
  kind: 'core' | 'observation' | 'discovery' | 'world_event' | 'transformation' | 'experiment';
  pos: [number, number, number];
  color: string;
  targetDest: DestinationId;
  observationId?: string;
}

const ObservatoryNodeMesh: React.FC<{
  node: OrbitalNode;
  selected: boolean;
  hovered: boolean;
  reducedMotion: boolean;
  onHover: (hovering: boolean) => void;
  onSelect: () => void;
}> = ({ node, selected, hovered, reducedMotion, onHover, onSelect }) => {
  const meshRef = useRef<THREE.Mesh | null>(null);
  useFrame((_, delta) => {
    if (meshRef.current && !reducedMotion) {
      meshRef.current.rotation.y += delta * (node.kind === 'core' ? 0.25 : 0.16);
    }
  });

  const radius = node.kind === 'core' ? 0.72 : node.kind === 'discovery' ? 0.34 : 0.24;
  return (
    <group position={node.pos}>
      <mesh
        ref={meshRef}
        onPointerOver={(e) => {
          e.stopPropagation();
          onHover(true);
        }}
        onPointerOut={() => onHover(false)}
        onClick={(e) => {
          e.stopPropagation();
          onSelect();
        }}
      >
        {node.kind === 'core' ? (
          <icosahedronGeometry args={[radius, 1]} />
        ) : node.kind === 'observation' ? (
          <octahedronGeometry args={[radius, 1]} />
        ) : (
          <dodecahedronGeometry args={[radius, 0]} />
        )}
        <meshStandardMaterial
          color={node.color}
          emissive={node.color}
          emissiveIntensity={selected ? 1.1 : hovered ? 0.75 : 0.35}
          wireframe={node.kind === 'core'}
        />
      </mesh>
      <Html distanceFactor={10} position={[0, radius + 0.28, 0]} center>
        <button
          type="button"
          onClick={onSelect}
          className={`whitespace-nowrap rounded border px-1.5 py-0.5 text-[10px] font-mono backdrop-blur transition ${
            selected
              ? 'border-[#39c6ff] bg-[#102746]/95 text-[#e8f4ff] shadow-[0_0_10px_rgba(57,198,255,0.45)]'
              : hovered
              ? 'border-[#a8e6ff]/70 bg-[#081222]/90 text-[#a8e6ff]'
              : 'border-slate-700/80 bg-[#050b18]/85 text-[#9fb4d0]'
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
    transformations,
    experiments,
    relationships,
    collections,
    selectedObservationId,
    setSelectedObservationId,
    selectedWallItem,
    navigate,
    performanceTier,
    reducedMotion,
  } = useInvestigation();

  const [mode2D, setMode2D] = useState(false);
  const [focusedNode, setFocusedNode] = useState<OrbitalNode | null>(null);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const controlsRef = useRef<OrbitControlsImpl | null>(null);

  const nodes = useMemo<OrbitalNode[]>(() => {
    const list: OrbitalNode[] = [
      {
        id: 'core_observer',
        recordId: 'core_observer',
        label: 'KNOWLEDGE SPHERE',
        subtitle: 'Central Observatory Command & Observer Core',
        kind: 'core',
        pos: [0, 0, 0],
        color: '#39c6ff',
        targetDest: 'observer',
      },
    ];

    observations.slice(0, 8).forEach((o, i) => {
      const ang = (i / Math.max(1, Math.min(8, observations.length))) * Math.PI * 2;
      const r = 3.1;
      list.push({
        id: o.id,
        recordId: o.id,
        label: o.title.slice(0, 22),
        subtitle: `${o.data_type} · ${o.origin_class} · ${o.epistemic_stage}`,
        kind: 'observation',
        pos: [Math.cos(ang) * r, Math.sin(ang * 2) * 0.45, Math.sin(ang) * r],
        color: o.origin_class === 'real_world' ? '#10b981' : '#39c6ff',
        targetDest: 'structure_room',
        observationId: o.id,
      });
    });

    transformations.slice(0, 4).forEach((t, i) => {
      const ang = (i / 4) * Math.PI * 2 + 0.3;
      const r = 4.2;
      list.push({
        id: t.id,
        recordId: t.id,
        label: t.universe_name.slice(0, 20),
        subtitle: `Universe op=${t.operation} (depth ${t.lineage_depth})`,
        kind: 'transformation',
        pos: [Math.cos(ang) * r, -0.55, Math.sin(ang) * r],
        color: '#8176d9',
        targetDest: 'parallel_universes',
        observationId: t.observation_id,
      });
    });

    discoveries.slice(0, 4).forEach((d, i) => {
      const ang = (i / 4) * Math.PI * 2 + 0.55;
      const r = 5.1;
      list.push({
        id: d.id,
        recordId: d.id,
        label: d.title.slice(0, 22),
        subtitle: `Discovery (${d.verification_status})`,
        kind: 'discovery',
        pos: [Math.cos(ang) * r, 1.05, Math.sin(ang) * r],
        color: '#a8e6ff',
        targetDest: 'memory_vault',
        observationId: d.observation_id ?? undefined,
      });
    });

    experiments.slice(0, 3).forEach((ex, i) => {
      const ang = (i / 3) * Math.PI * 2 + 0.85;
      const r = 4.7;
      list.push({
        id: ex.id,
        recordId: ex.id,
        label: ex.title.slice(0, 20),
        subtitle: `Experiment (${ex.outcome})`,
        kind: 'experiment',
        pos: [Math.cos(ang) * r, 0.35, Math.sin(ang) * r],
        color: '#f59e0b',
        targetDest: 'experiment_chamber',
        observationId: ex.observation_id ?? undefined,
      });
    });

    worldEvents.slice(0, 4).forEach((we, i) => {
      const ang = (i / 4) * Math.PI * 2 + 1.2;
      const r = 5.9;
      list.push({
        id: we.id,
        recordId: we.id,
        label: we.title.slice(0, 20),
        subtitle: `World Node (${we.entity_type})`,
        kind: 'world_event',
        pos: [Math.cos(ang) * r, -1.1, Math.sin(ang) * r],
        color: '#393b85',
        targetDest: 'world_graph',
      });
    });

    return list;
  }, [discoveries, experiments, observations, transformations, worldEvents]);

  // Synchronize selected item from Discovery Wall into Spatial Universe
  useEffect(() => {
    const match =
      (selectedWallItem && nodes.find((n) => n.recordId === selectedWallItem.recordId)) ||
      (selectedObservationId && nodes.find((n) => n.id === selectedObservationId)) ||
      null;
    if (match) setFocusedNode(match);
  }, [nodes, selectedObservationId, selectedWallItem]);

  // Stored database edges only (no random connections)
  const storedEdges = useMemo(() => {
    const nodeMap = new Map(nodes.map((n) => [n.recordId, n]));
    const lines: Array<{ id: string; p1: [number, number, number]; p2: [number, number, number]; color: string }> = [];

    // Connect transformations to their source observation
    transformations.slice(0, 4).forEach((t) => {
      const a = nodeMap.get(t.id);
      const b = nodeMap.get(t.observation_id);
      if (a && b) lines.push({ id: `tx-${t.id}`, p1: a.pos, p2: b.pos, color: '#8176d9' });
    });
    // Connect experiments to their observation
    experiments.slice(0, 3).forEach((ex) => {
      const a = nodeMap.get(ex.id);
      const b = ex.observation_id ? nodeMap.get(ex.observation_id) : undefined;
      if (a && b) lines.push({ id: `ex-${ex.id}`, p1: a.pos, p2: b.pos, color: '#f59e0b' });
    });
    // Connect discoveries to their observation
    discoveries.slice(0, 4).forEach((d) => {
      const a = nodeMap.get(d.id);
      const b = d.observation_id ? nodeMap.get(d.observation_id) : undefined;
      if (a && b) lines.push({ id: `dc-${d.id}`, p1: a.pos, p2: b.pos, color: '#10b981' });
    });
    // Connect explicit DB relationships
    relationships.forEach((r) => {
      const a = nodeMap.get(r.source_id);
      const b = nodeMap.get(r.target_id);
      if (a && b) lines.push({ id: `rel-${r.id}`, p1: a.pos, p2: b.pos, color: '#39c6ff' });
    });

    return lines;
  }, [discoveries, experiments, nodes, relationships, transformations]);

  const handleNodeSelect = (n: OrbitalNode) => {
    setFocusedNode(n);
    if (n.observationId) setSelectedObservationId(n.observationId);
    if (controlsRef.current) {
      controlsRef.current.target.set(n.pos[0], n.pos[1], n.pos[2]);
      controlsRef.current.update();
    }
  };

  const resetCamera = () => {
    if (controlsRef.current) {
      controlsRef.current.reset();
    }
    setFocusedNode(nodes[0] ?? null);
  };

  // Keyboard navigation across spatial objects (ArrowLeft / ArrowRight / R reset)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement) {
        return;
      }
      if (e.key === 'r' || e.key === 'R') {
        resetCamera();
      } else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        const idx = focusedNode ? nodes.findIndex((n) => n.id === focusedNode.id) : 0;
        const nextIdx = e.key === 'ArrowRight' ? (idx + 1) % nodes.length : (idx - 1 + nodes.length) % nodes.length;
        if (nodes[nextIdx]) handleNodeSelect(nodes[nextIdx]);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const render2DFallback = (
    <div className="h-full w-full p-5 overflow-auto bg-[#050b18] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 content-start">
      {nodes.map((n) => (
        <button
          key={n.id}
          type="button"
          onClick={() => {
            handleNodeSelect(n);
            navigate(n.targetDest);
          }}
          className={`text-left rounded-lg border p-3 transition ${
            focusedNode?.id === n.id
              ? 'border-[#39c6ff] bg-[#102746]/80'
              : 'border-slate-700/70 bg-[#081222] hover:border-[#39c6ff]/60'
          }`}
        >
          <div className="text-[10px] font-mono uppercase text-[#39c6ff]">{n.kind}</div>
          <div className="mt-1 text-xs font-semibold text-[#e8f4ff]">{n.label}</div>
          <div className="mt-0.5 text-[11px] text-[#9fb4d0]">{n.subtitle}</div>
        </button>
      ))}
    </div>
  );

  const dpr: [number, number] = performanceTier === 'low_resource' ? [1, 1.2] : [1, 1.6];
  const starCount = performanceTier === 'low_resource' ? 140 : performanceTier === 'balanced' ? 320 : 550;

  return (
    <div className="space-y-4">
      <div className="null-card p-3.5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="text-[11px] font-mono uppercase tracking-wider text-[#39c6ff]">
            Mode B · Spatial Scientific Universe (3D Observatory)
          </div>
          <h1 className="mt-0.5 text-base font-bold text-[#e8f4ff]">
            Synchronized Spatial Knowledge Environment · {nodes.length} Real Stored Nodes · {storedEdges.length} Proven Links
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 bg-[#050b18] px-2.5 py-1 text-[11px] font-mono text-[#9fb4d0]">
            <Cpu className="h-3.5 w-3.5 text-[#39c6ff]" />
            Tier: {performanceTier}
          </span>
          <button
            type="button"
            onClick={resetCamera}
            title="Reset Camera (Shortcut: R)"
            className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-[#081222] px-2.5 py-1.5 text-xs text-[#e8f4ff] hover:border-[#39c6ff]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset Camera
          </button>
          <button
            type="button"
            onClick={() => setMode2D((v) => !v)}
            className="rounded-lg border border-[#39c6ff]/40 bg-[#102746] px-3 py-1.5 text-xs font-medium text-[#a8e6ff]"
          >
            {mode2D ? '3D Canvas' : '2D Tactical'}
          </button>
          <button
            type="button"
            onClick={() => navigate('discovery_wall')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#8176d9]/60 bg-[#393b85]/35 px-3 py-1.5 text-xs font-semibold text-[#e8f4ff]"
          >
            <LayoutGrid className="h-3.5 w-3.5 text-[#a8e6ff]" />
            Mode A: Discovery Wall
          </button>
        </div>
      </div>

      {/* 3D / 2D Spatial Canvas */}
      <div className="null-card overflow-hidden relative h-[460px]">
        {mode2D ? (
          render2DFallback
        ) : (
          <WebGLBoundary fallback={render2DFallback}>
            <Canvas dpr={dpr} camera={{ position: [0, 4.6, 9.0], fov: 46 }}>
              <color attach="background" args={['#050b18']} />
              <ambientLight intensity={0.65} />
              <pointLight position={[6, 8, 6]} intensity={1.4} color="#39c6ff" />
              <pointLight position={[-6, -4, -6]} intensity={0.85} color="#8176d9" />
              {!reducedMotion && <Stars radius={35} depth={20} count={starCount} factor={2.2} saturation={0} fade={false} />}
              <gridHelper args={[16, 16, '#102746', '#0c1a33']} position={[0, -1.6, 0]} />

              {storedEdges.map((edge) => (
                <Line
                  key={edge.id}
                  points={[edge.p1, edge.p2]}
                  color={edge.color}
                  opacity={0.45}
                  transparent
                  lineWidth={1.2}
                />
              ))}

              {nodes.map((n) => (
                <ObservatoryNodeMesh
                  key={n.id}
                  node={n}
                  selected={focusedNode?.id === n.id || (n.observationId !== undefined && n.observationId === selectedObservationId)}
                  hovered={hoveredId === n.id}
                  reducedMotion={reducedMotion}
                  onHover={(h) => setHoveredId(h ? n.id : null)}
                  onSelect={() => handleNodeSelect(n)}
                />
              ))}
              <OrbitControls ref={controlsRef} enableDamping dampingFactor={0.08} maxDistance={16} minDistance={2.2} />
            </Canvas>
          </WebGLBoundary>
        )}

        <div className="absolute top-3 right-3 rounded border border-slate-700/80 bg-[#050b18]/85 px-2.5 py-1 text-[10px] font-mono text-[#9fb4d0] backdrop-blur">
          Controls: Drag Rotate · Scroll Zoom · ←/→ Cycle · R Reset
        </div>

        {focusedNode && (
          <div className="absolute bottom-3 left-3 z-20 rounded-xl border border-[#39c6ff]/50 bg-[#081222]/92 px-3.5 py-2.5 text-xs backdrop-blur flex flex-wrap items-center gap-3 max-w-[92%]">
            <div>
              <div className="text-[10px] font-mono uppercase text-[#39c6ff]">{focusedNode.kind}</div>
              <div className="font-semibold text-[#e8f4ff]">{focusedNode.label}</div>
              <div className="text-[11px] text-[#9fb4d0]">{focusedNode.subtitle}</div>
            </div>
            <button
              type="button"
              onClick={() => navigate(focusedNode.targetDest)}
              className="rounded-lg bg-[#102746] border border-[#39c6ff]/60 px-3 py-1.5 text-[11px] font-semibold text-[#a8e6ff] hover:border-[#39c6ff]"
            >
              Inspect in {focusedNode.targetDest.replace(/_/g, ' ')} →
            </button>
          </div>
        )}
      </div>

      {/* Quick Observatory Portals + Discoveries + Collections */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <ResearchCard title="Quick Environment Transitions" subtitle="Context preserved across worlds">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => navigate('structure_room')}
              className="flex items-center gap-2 rounded-lg border border-cyan-400/35 bg-[#102746]/50 p-2.5 text-xs text-[#a8e6ff]"
            >
              <Activity className="h-4 w-4 text-[#39c6ff]" />
              Structure Room
            </button>
            <button
              type="button"
              onClick={() => navigate('parallel_universes')}
              className="flex items-center gap-2 rounded-lg border border-violet-400/35 bg-[#393b85]/25 p-2.5 text-xs text-violet-100"
            >
              <GitBranch className="h-4 w-4 text-[#8176d9]" />
              Parallel Universes
            </button>
            <button
              type="button"
              onClick={() => navigate('experiment_chamber')}
              className="flex items-center gap-2 rounded-lg border border-amber-400/35 bg-amber-500/10 p-2.5 text-xs text-amber-100"
            >
              <FlaskConical className="h-4 w-4 text-amber-300" />
              Experiments
            </button>
            <button
              type="button"
              onClick={() => navigate('world_graph')}
              className="flex items-center gap-2 rounded-lg border border-indigo-400/35 bg-indigo-500/10 p-2.5 text-xs text-indigo-100"
            >
              <Globe2 className="h-4 w-4 text-indigo-300" />
              World Graph
            </button>
          </div>
        </ResearchCard>

        <ResearchCard title="Important Discoveries & Genomes" subtitle="Click to open Memory Vault genealogy">
          <div className="space-y-2">
            {discoveries.slice(0, 3).map((d) => (
              <button
                key={d.id}
                type="button"
                onClick={() => navigate('memory_vault')}
                className="w-full text-left flex items-center justify-between gap-2 rounded border border-slate-800 bg-[#050b18] px-2.5 py-2 hover:border-emerald-400/40"
              >
                <span className="truncate text-xs text-[#e8f4ff]">{d.title}</span>
                <EpistemicBadge value={d.verification_status} />
              </button>
            ))}
          </div>
        </ResearchCard>

        <ResearchCard title="Global Developments & Collections" subtitle="Local-first links">
          <div className="space-y-2">
            {worldEvents.slice(0, 2).map((we) => (
              <div key={we.id} className="rounded border border-slate-800 bg-[#050b18] px-2.5 py-1.5 text-xs">
                <span className="font-mono text-[10px] text-indigo-300">{we.entity_type}</span> · {we.title}
              </div>
            ))}
            {collections.slice(0, 1).map((c) => (
              <div key={c.id} className="rounded border border-cyan-800/40 bg-[#102746]/40 px-2.5 py-1.5 text-xs text-[#a8e6ff]">
                Collection: {c.title} ({c.items.length} items)
              </div>
            ))}
          </div>
        </ResearchCard>
      </div>
    </div>
  );
};
