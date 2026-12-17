import React, { useMemo, useRef } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { Html, Line, OrbitControls } from '@react-three/drei';
import type * as THREE from 'three';
import type { WorldEvent } from '../../types/null';

function latLonToVec3(lat: number, lon: number, radius: number): [number, number, number] {
  const phi = (90 - lat) * (Math.PI / 180);
  const theta = (lon + 180) * (Math.PI / 180);
  const x = -radius * Math.sin(phi) * Math.cos(theta);
  const z = radius * Math.sin(phi) * Math.sin(theta);
  const y = radius * Math.cos(phi);
  return [x, y, z];
}

const GlobeMesh: React.FC<{
  events: WorldEvent[];
  selectedId: string | null;
  onSelect: (ev: WorldEvent) => void;
}> = ({ events, selectedId, onSelect }) => {
  const groupRef = useRef<THREE.Group | null>(null);

  useFrame((_, delta) => {
    if (groupRef.current) {
      groupRef.current.rotation.y += delta * 0.045;
    }
  });

  const geolocated = useMemo(
    () => events.filter((e) => typeof e.latitude === 'number' && typeof e.longitude === 'number'),
    [events]
  );

  const markers = useMemo(
    () =>
      geolocated.map((ev) => ({
        ev,
        pos: latLonToVec3(ev.latitude!, ev.longitude!, 2.06),
      })),
    [geolocated]
  );

  const arcs = useMemo(() => {
    const list: Array<[[number, number, number], [number, number, number]]> = [];
    for (let i = 0; i < markers.length - 1 && i < 6; i++) {
      list.push([markers[i].pos, markers[i + 1].pos]);
    }
    return list;
  }, [markers]);

  return (
    <group ref={groupRef}>
      {/* Dark Blue Earth Core */}
      <mesh>
        <sphereGeometry args={[2.0, 28, 28]} />
        <meshStandardMaterial color="#07152e" roughness={0.75} metalness={0.2} />
      </mesh>
      {/* Latitude/Longitude Wireframe Grid */}
      <mesh>
        <sphereGeometry args={[2.012, 24, 18]} />
        <meshBasicMaterial color="#1d4ed8" wireframe transparent opacity={0.22} />
      </mesh>
      {/* Subtle Cyan Orbital Ring */}
      <mesh rotation={[Math.PI / 2.2, 0.2, 0]}>
        <torusGeometry args={[2.55, 0.008, 8, 64]} />
        <meshBasicMaterial color="#22d3ee" transparent opacity={0.35} />
      </mesh>

      {arcs.map(([p1, p2], idx) => (
        <Line key={`arc-${idx}`} points={[p1, p2]} color="#38bdf8" transparent opacity={0.35} lineWidth={1} />
      ))}

      {markers.map(({ ev, pos }) => {
        const isSelected = ev.id === selectedId;
        const color =
          ev.source_kind === 'primary_source' ? '#10b981' : ev.entity_type === 'publication' ? '#22d3ee' : '#a78bfa';
        return (
          <group key={ev.id} position={pos}>
            <mesh
              onClick={(e) => {
                e.stopPropagation();
                onSelect(ev);
              }}
            >
              <sphereGeometry args={[isSelected ? 0.08 : 0.055, 10, 10]} />
              <meshStandardMaterial color={color} emissive={color} emissiveIntensity={isSelected ? 1.4 : 0.8} />
            </mesh>
            <Html distanceFactor={8} position={[0, 0.12, 0]} center>
              <button
                type="button"
                onClick={() => onSelect(ev)}
                className={`whitespace-nowrap rounded border px-1.5 py-0.5 text-[10px] font-mono backdrop-blur ${
                  isSelected
                    ? 'border-cyan-300 bg-cyan-950/90 text-cyan-100'
                    : 'border-slate-700/80 bg-[#050914]/85 text-[#c8d6ee] hover:border-cyan-400/60'
                }`}
              >
                {ev.organization || ev.country || ev.title.slice(0, 18)}
              </button>
            </Html>
          </group>
        );
      })}
    </group>
  );
};

class GlobeWebGLBoundary extends React.Component<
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

export const WorldGlobe3D: React.FC<{
  events: WorldEvent[];
  selectedId: string | null;
  onSelect: (ev: WorldEvent) => void;
  dpr: [number, number];
}> = ({ events, selectedId, onSelect, dpr }) => {
  const geolocated = events.filter((e) => typeof e.latitude === 'number' && typeof e.longitude === 'number');
  const abstractOnly = events.filter((e) => typeof e.latitude !== 'number' || typeof e.longitude !== 'number');

  const fallback2D = (
    <div className="h-full w-full p-4 overflow-auto bg-[#060c1c] grid grid-cols-1 sm:grid-cols-2 gap-2.5 content-start">
      {geolocated.map((ev) => (
        <button
          key={ev.id}
          type="button"
          onClick={() => onSelect(ev)}
          className="text-left rounded border border-cyan-400/35 bg-[#0b1326] p-2.5 text-xs"
        >
          <div className="font-mono text-[10px] text-cyan-300">
            {ev.country || ev.organization} ({ev.latitude?.toFixed(2)}, {ev.longitude?.toFixed(2)})
          </div>
          <div className="mt-0.5 font-semibold text-[#eef4ff]">{ev.title}</div>
        </button>
      ))}
    </div>
  );

  return (
    <div className="grid grid-cols-1 lg:grid-cols-4 gap-3">
      <div className="lg:col-span-3 null-card overflow-hidden relative h-[410px]">
        <GlobeWebGLBoundary fallback={fallback2D}>
          <Canvas dpr={dpr} camera={{ position: [0, 1.4, 5.2], fov: 45 }}>
            <color attach="background" args={['#030712']} />
            <ambientLight intensity={0.85} />
            <pointLight position={[5, 5, 5]} intensity={1.3} color="#38bdf8" />
            <pointLight position={[-5, -3, -4]} intensity={0.7} color="#6366f1" />
            <GlobeMesh events={events} selectedId={selectedId} onSelect={onSelect} />
            <OrbitControls enableDamping dampingFactor={0.08} maxDistance={9} minDistance={3.0} />
          </Canvas>
        </GlobeWebGLBoundary>
        <div className="absolute top-3 left-3 rounded border border-cyan-400/30 bg-[#050914]/85 px-2.5 py-1 text-[10px] font-mono text-cyan-200 backdrop-blur">
          Geolocated Markers: {geolocated.length} · Non-Geographic Abstract Nodes: {abstractOnly.length}
        </div>
      </div>

      <div className="null-card p-3 flex flex-col h-[410px]">
        <div className="text-[11px] font-mono uppercase tracking-wider text-indigo-300">
          Non-Geographic Knowledge Nodes
        </div>
        <p className="mt-1 text-[11px] text-[#9fb0cc]">
          Events without verified geographic coordinates stay in abstract mode rather than receiving invented locations.
        </p>
        <div className="mt-2.5 flex-1 overflow-y-auto space-y-2">
          {abstractOnly.map((ev) => (
            <button
              key={ev.id}
              type="button"
              onClick={() => onSelect(ev)}
              className={`w-full text-left rounded border p-2 text-xs transition ${
                selectedId === ev.id
                  ? 'border-cyan-400 bg-cyan-500/15'
                  : 'border-slate-800 bg-[#070d1d] hover:border-indigo-400/50'
              }`}
            >
              <div className="font-mono text-[10px] text-indigo-300">{ev.entity_type} · {ev.source_kind}</div>
              <div className="mt-0.5 font-medium text-[#eef4ff] line-clamp-2">{ev.title}</div>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
