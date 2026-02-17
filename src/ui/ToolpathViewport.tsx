import { useMemo } from "react";
import { Canvas } from "@react-three/fiber";
import { Grid, Line, OrbitControls } from "@react-three/drei";
import { ToolpathSegment, Vec3 } from "../types/macro";

interface ToolpathViewportProps {
  segments: ToolpathSegment[];
}

interface SegmentPolyline {
  points: [number, number, number][];
  color: string;
  key: string;
}

function normalizeAngle(angle: number): number {
  let out = angle;
  while (out < 0) {
    out += Math.PI * 2;
  }
  while (out >= Math.PI * 2) {
    out -= Math.PI * 2;
  }
  return out;
}

function arcPoints(segment: ToolpathSegment): Vec3[] {
  if (!segment.center) {
    return [segment.from, segment.to];
  }

  const center = segment.center;
  const radius = Math.hypot(segment.from.x - center.x, segment.from.y - center.y);
  if (radius < 1e-9) {
    return [segment.from, segment.to];
  }

  let start = normalizeAngle(Math.atan2(segment.from.y - center.y, segment.from.x - center.x));
  let end = normalizeAngle(Math.atan2(segment.to.y - center.y, segment.to.x - center.x));
  let sweep = end - start;

  if (segment.type === "arc_cw") {
    if (sweep >= 0) {
      sweep -= Math.PI * 2;
    }
  } else {
    if (sweep <= 0) {
      sweep += Math.PI * 2;
    }
  }

  const count = Math.max(8, Math.ceil((Math.abs(sweep) * radius) / 0.5));
  const points: Vec3[] = [];

  for (let i = 0; i <= count; i += 1) {
    const t = i / count;
    const angle = start + sweep * t;
    const z = segment.from.z + (segment.to.z - segment.from.z) * t;
    points.push({
      x: center.x + Math.cos(angle) * radius,
      y: center.y + Math.sin(angle) * radius,
      z
    });
  }

  return points;
}

function segmentColor(type: ToolpathSegment["type"]): string {
  switch (type) {
    case "rapid":
      return "#3a8dff";
    case "machine_rapid":
      return "#6ee7ff";
    case "linear":
      return "#9be15d";
    case "skip":
      return "#ffd166";
    case "arc_cw":
      return "#ff8f5c";
    case "arc_ccw":
      return "#ff6d6d";
  }
}

function buildPolylines(segments: ToolpathSegment[]): SegmentPolyline[] {
  return segments.map((segment, index) => {
    const raw = segment.type === "arc_cw" || segment.type === "arc_ccw" ? arcPoints(segment) : [segment.from, segment.to];
    const points = raw.map((point) => [point.x, point.y, point.z] as [number, number, number]);
    return {
      key: `${index}-${segment.sourceRef.file}-${segment.sourceRef.line}`,
      points,
      color: segmentColor(segment.type)
    };
  });
}

export default function ToolpathViewport({ segments }: ToolpathViewportProps): JSX.Element {
  const lines = useMemo(() => buildPolylines(segments), [segments]);

  return (
    <section className="panel viewport-panel">
      <h2>3D Toolpath</h2>
      <div className="viewport-shell">
        <Canvas camera={{ position: [20, 20, 20], fov: 50 }}>
          <color attach="background" args={["#0a1118"]} />
          <ambientLight intensity={0.6} />
          <directionalLight position={[15, 15, 20]} intensity={0.8} />
          <Grid args={[100, 100]} cellColor="#2f3846" sectionColor="#455164" />
          <axesHelper args={[10]} />
          {lines.map((line) => (
            <Line key={line.key} points={line.points} color={line.color} lineWidth={1.5} />
          ))}
          <OrbitControls makeDefault />
        </Canvas>
      </div>
    </section>
  );
}
