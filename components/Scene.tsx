"use client";
import { Canvas, useFrame, useThree, ThreeEvent } from "@react-three/fiber";
import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { CELLS, N, SURFACES } from "@/lib/game";

const R = 3;
// Her köşe bir arazi hücresi
const DIRS: THREE.Vector3[] = [];
const INDEX: number[] = [];
const AXES = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
AXES.forEach((a, f) => {
  const n = new THREE.Vector3(...a), u = new THREE.Vector3(a[1], a[2], a[0]), v = new THREE.Vector3().crossVectors(n, u);
  for (let y = 0; y <= N; y++) for (let x = 0; x <= N; x++) {
    DIRS.push(n.clone().addScaledVector(u, (x / N) * 2 - 1).addScaledVector(v, (y / N) * 2 - 1).normalize());
    if (x < N && y < N) {
      const i = f * (N + 1) * (N + 1) + y * (N + 1) + x, j = i + N + 1;
      INDEX.push(i, i + 1, j, i + 1, j + 1, j);
    }
  }
});

type Props = { mat: string; high: string; zoom: number; paint: boolean; onPaint: (cells: number[]) => void; brush: number };

const radius = (mat: string, high: string, i: number) => {
  if (mat[i] === "1") return R - 0.03;
  const d = DIRS[i];
  return R + (Number(high[i]) - 4) * 0.06 + Math.sin(d.x * 61) * Math.sin(d.y * 53) * Math.sin(d.z * 47) * 0.025;
};

function Props3D({ mat, high, code }: { mat: string; high: string; code: "5" | "6" }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const m = ref.current!, o = new THREE.Object3D(), up = new THREE.Vector3(0, 1, 0);
    let n = 0;
    for (let i = 0; i < CELLS; i++) {
      if (mat[i] !== code) continue;
      o.position.copy(DIRS[i]).multiplyScalar(radius(mat, high, i) + 0.04);
      o.quaternion.setFromUnitVectors(up, DIRS[i]);
      o.scale.set(1, code === "6" ? 0.6 + (i % 5) * 0.35 : 0.8 + (i % 3) * 0.2, 1);
      o.updateMatrix();
      m.setMatrixAt(n++, o.matrix);
    }
    m.count = n;
    m.instanceMatrix.needsUpdate = true;
  }, [mat, high, code]);
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, CELLS]} frustumCulled={false} raycast={() => null}>
      {code === "5" ? <coneGeometry args={[0.04, 0.11, 6]} /> : <boxGeometry args={[0.05, 0.1, 0.05]} />}
      <meshStandardMaterial color={code === "5" ? "#2c6b37" : "#e8ecf5"} emissive={code === "6" ? "#5a4a20" : "#000000"} />
    </instancedMesh>
  );
}

function World({ mat, high, zoom, paint, onPaint, brush }: Props) {
  const group = useRef<THREE.Group>(null);
  const last = useRef<{ x: number; y: number } | null>(null);
  const camera = useThree((t) => t.camera);
  const geo = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setIndex(INDEX);
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(CELLS * 3), 3));
    g.setAttribute("color", new THREE.BufferAttribute(new Float32Array(CELLS * 3), 3));
    return g;
  }, []);
  useEffect(() => {
    const p = geo.attributes.position, c = geo.attributes.color, col = new THREE.Color();
    DIRS.forEach((d, i) => {
      const r = radius(mat, high, i);
      p.setXYZ(i, d.x * r, d.y * r, d.z * r);
      col.set(SURFACES[Number(mat[i])].color).multiplyScalar(0.92 + ((i * 37) % 17) / 100);
      c.setXYZ(i, col.r, col.g, col.b);
    });
    p.needsUpdate = c.needsUpdate = true;
    geo.computeVertexNormals();
    geo.computeBoundingSphere();
  }, [geo, mat, high]);

  // zoom 0 = yörünge, 1 = yüzeye yakın eğik bakış
  useFrame((_, dt) => {
    const k = Math.min(1, dt * 6), dist = THREE.MathUtils.lerp(19, 1.6, Math.sqrt(zoom)), tilt = zoom * 0.95;
    const want = new THREE.Vector3(0, -Math.sin(tilt) * dist, R * zoom + Math.cos(tilt) * dist);
    camera.position.lerp(want, k);
    camera.lookAt(0, 0, R * zoom);
  });

  const apply = (e: ThreeEvent<PointerEvent>) => {
    const hit = group.current!.worldToLocal(e.point.clone()).normalize(), min = Math.cos(brush);
    onPaint(DIRS.flatMap((d, i) => (d.dot(hit) > min ? [i] : [])));
  };
  return (
    <group ref={group}>
      <mesh geometry={geo}
        onPointerDown={(e) => { (e.target as Element).setPointerCapture(e.pointerId); last.current = { x: e.clientX, y: e.clientY }; if (paint && e.isPrimary) apply(e); }}
        onPointerMove={(e) => {
          if (!last.current || !e.isPrimary) return;
          if (paint) return apply(e);
          const speed = 0.008 * (1 - zoom * 0.8), g = group.current!;
          g.rotateOnWorldAxis(new THREE.Vector3(0, 1, 0), (e.clientX - last.current.x) * speed);
          g.rotateOnWorldAxis(new THREE.Vector3(1, 0, 0), (e.clientY - last.current.y) * speed);
          last.current = { x: e.clientX, y: e.clientY };
        }}
        onPointerUp={() => (last.current = null)} onPointerCancel={() => (last.current = null)}>
        <meshStandardMaterial vertexColors flatShading roughness={0.8} />
      </mesh>
      <Props3D mat={mat} high={high} code="5" />
      <Props3D mat={mat} high={high} code="6" />
    </group>
  );
}

export default function Scene(props: Props) {
  return (
    <Canvas dpr={[1, 2]} style={{ touchAction: "none" }} camera={{ fov: 28, position: [0, 0, 19] }}>
      <ambientLight intensity={0.6} />
      <directionalLight position={[6, 5, 8]} intensity={2.2} color="#fff1d6" />
      <World {...props} />
    </Canvas>
  );
}
