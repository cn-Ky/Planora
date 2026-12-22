"use client";
import { Canvas, useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import * as THREE from "three";
import { BUILDINGS, type Building, type State } from "@/lib/game";

const R = 3;
const DIRS = Array.from({ length: 24 }, (_, i) => {
  const y = 1 - ((i + 0.5) / 24) * 2, r = Math.sqrt(1 - y * y), a = i * 2.39996;
  return new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r);
});

function Planet() {
  const geo = useMemo(() => {
    const g = new THREE.IcosahedronGeometry(R, 24), p = g.attributes.position, c: number[] = [];
    const v = new THREE.Vector3(), col = new THREE.Color();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).normalize();
      const n = Math.sin(v.x * 4 + Math.sin(v.y * 6)) + Math.sin(v.z * 5 + v.x * 3) * 0.7 + Math.sin(v.y * 13 + v.z * 11) * 0.3;
      col.set(n > 0.9 ? "#8d7b68" : n > 0.1 ? "#4f7d4a" : n > -0.1 ? "#c2ad7f" : "#1d5c83");
      c.push(col.r, col.g, col.b);
      v.multiplyScalar(R + Math.max(0, n) * 0.05);
      p.setXYZ(i, v.x, v.y, v.z);
    }
    g.setAttribute("color", new THREE.Float32BufferAttribute(c, 3));
    g.computeVertexNormals();
    return g;
  }, []);
  return <mesh geometry={geo}><meshStandardMaterial vertexColors roughness={0.85} /></mesh>;
}

function Model({ b }: { b: Building }) {
  const spin = useRef<THREE.Group>(null);
  useFrame(({ clock }, d) => {
    if (!spin.current) return;
    if (b.doneAt) spin.current.scale.setScalar(0.75 + Math.sin(clock.elapsedTime * 3) * 0.08);
    else { spin.current.scale.setScalar(1); if (b.kind === "turret" || b.kind === "shield") spin.current.rotation.y += d; }
  });
  const color = BUILDINGS[b.kind].color, h = 0.22 + b.level * 0.06;
  const mat = <meshStandardMaterial color={color} metalness={0.5} roughness={0.35} wireframe={!!b.doneAt} />;
  return (
    <group ref={spin}>
      <mesh position-y={0.04}><cylinderGeometry args={[0.32, 0.36, 0.08, 8]} /><meshStandardMaterial color="#39414f" /></mesh>
      {b.kind === "solar" && [-0.14, 0.14].map((x) => <mesh key={x} position={[x, 0.2, 0]} rotation-x={-0.6}><boxGeometry args={[0.24, 0.02, 0.36]} />{mat}</mesh>)}
      {b.kind === "mine" && <><mesh position-y={h / 2}><coneGeometry args={[0.22, h, 4]} />{mat}</mesh><mesh position={[0.2, 0.14, 0]}><dodecahedronGeometry args={[0.1]} />{mat}</mesh></>}
      {(b.kind === "farm" || b.kind === "habitat") && <mesh position-y={0.08}><sphereGeometry args={[0.26, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2]} /><meshStandardMaterial color={color} transparent opacity={0.8} metalness={0.3} roughness={0.1} wireframe={!!b.doneAt} /></mesh>}
      {b.kind === "lab" && <><mesh position-y={h / 2}><cylinderGeometry args={[0.13, 0.18, h, 16]} />{mat}</mesh><mesh position-y={h + 0.08} rotation-x={1.3}><torusGeometry args={[0.15, 0.025, 8, 24]} />{mat}</mesh></>}
      {b.kind === "turret" && <><mesh position-y={h / 2}><boxGeometry args={[0.18, h, 0.18]} />{mat}</mesh><mesh position={[0, h, 0.14]} rotation-x={Math.PI / 2}><cylinderGeometry args={[0.04, 0.04, 0.36]} />{mat}</mesh></>}
      {b.kind === "shield" && <><mesh position-y={h}><octahedronGeometry args={[0.16]} />{mat}</mesh><mesh position-y={0.1}><sphereGeometry args={[0.42, 16, 12]} /><meshBasicMaterial color={color} transparent opacity={0.14} depthWrite={false} /></mesh></>}
    </group>
  );
}

function Meteors() {
  const g = useRef<THREE.Group>(null);
  useFrame(({ clock }) => g.current?.children.forEach((m, i) => {
    const k = (clock.elapsedTime * 0.5 + i / 8) % 1;
    m.position.copy(DIRS[(i * 3) % 24]).multiplyScalar(R + (1 - k) * 4);
    m.scale.setScalar(0.4 + k);
  }));
  return <group ref={g}>{Array.from({ length: 8 }, (_, i) => <mesh key={i}><icosahedronGeometry args={[0.07]} /><meshBasicMaterial color="#ff8a3d" /></mesh>)}</group>;
}

function World({ state, selected, onSelect, danger }: Props) {
  const world = useRef<THREE.Group>(null);
  const drag = useRef<{ x: number; y: number } | null>(null);
  useFrame((_, d) => { if (world.current && !drag.current && selected === null) world.current.rotation.y += d * 0.04; });
  return (
    <>
      <mesh
        onPointerDown={(e) => { (e.target as Element).setPointerCapture(e.pointerId); drag.current = { x: e.clientX, y: e.clientY }; }}
        onPointerMove={(e) => {
          if (!drag.current || !world.current) return;
          world.current.rotation.y += (e.clientX - drag.current.x) * 0.008;
          world.current.rotation.x = THREE.MathUtils.clamp(world.current.rotation.x + (e.clientY - drag.current.y) * 0.005, -1, 1);
          drag.current = { x: e.clientX, y: e.clientY };
        }}
        onPointerUp={() => (drag.current = null)} onPointerCancel={() => (drag.current = null)}>
        <sphereGeometry args={[R + 1.5, 16, 16]} /><meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>
      <group ref={world}>
        <Planet />
        {DIRS.map((n, i) => {
          const b = state.slots[i];
          return (
            <group key={i} position={n.clone().multiplyScalar(R + 0.07)} quaternion={new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), n)}
              onClick={(e) => { e.stopPropagation(); if (e.delta < 8) onSelect(i); }}>
              {b ? <Model b={b} /> : <mesh><cylinderGeometry args={[0.24, 0.24, 0.04, 6]} /><meshBasicMaterial color="#cfe8ff" transparent opacity={0.3} /></mesh>}
              {selected === i && <mesh position-y={0.06} rotation-x={-Math.PI / 2}><ringGeometry args={[0.38, 0.46, 32]} /><meshBasicMaterial color="#ffd166" /></mesh>}
            </group>
          );
        })}
      </group>
      <mesh scale={1.12}><sphereGeometry args={[R, 48, 48]} /><meshBasicMaterial color="#5ab0ff" transparent opacity={0.13} side={THREE.BackSide} /></mesh>
      {danger && <Meteors />}
    </>
  );
}

type Props = { state: State; selected: number | null; onSelect: (i: number) => void; danger: boolean };
export default function Scene(props: Props) {
  return (
    <Canvas orthographic dpr={[1, 2]} style={{ touchAction: "none" }}
      camera={{ position: [10, 8.2, 10], zoom: 50, near: 0.1, far: 100 }}
      onCreated={({ camera, size }) => { camera.lookAt(0, 0, 0); (camera as THREE.OrthographicCamera).zoom = Math.min(size.width, size.height) / 8; camera.updateProjectionMatrix(); }}>
      <ambientLight intensity={0.5} />
      <directionalLight position={[8, 6, 2]} intensity={2.4} color="#fff1d6" />
      <World {...props} />
    </Canvas>
  );
}
