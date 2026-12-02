import React, { useEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls, Html, Line } from '@react-three/drei';
import * as THREE from 'three';
import { useStore } from './store.js';
import { frame, clock, sample } from './sample.js';
import { riskColor } from './colors.js';

const STEPS_PS = 3, NEUTRAL = new THREE.Color('#5b7388'), GOOD = new THREE.Color('#18f0c0'), BAD = new THREE.Color('#ff2d55');
const GREENP = new THREE.Color('#39ff7a'), CYAN = new THREE.Color('#38d4ff'), VIOLET = new THREE.Color('#d946ef'), RED = new THREE.Color('#ff2d55');
const HEIGHT = { tower: 4.6, gnb: 1.8, router: 1.2, switch: 0.9, server: 1.6 };

function colorFor(i, out) {
  if (useStore.getState().view === 'delta') {
    const d = frame.delta[i];
    out.copy(NEUTRAL);
    if (d < -0.02) out.lerp(GOOD, Math.min(1, -d * 3)); else if (d > 0.02) out.lerp(BAD, Math.min(1, d * 3));
    return out;
  }
  return riskColor(frame.risk[i], out);
}

function Driver() {
  const acc = useRef(0);
  useFrame((_, dt) => {
    const s = useStore.getState(), tl = s.tl; if (!tl) return;
    dt = Math.min(dt, 0.1);
    const max = tl.now + tl.H;
    if (s.playing) { clock.t += dt * s.speed * STEPS_PS; if (clock.t >= max) { clock.t = max; useStore.setState({ playing: false }); } }
    else if (s.live) { clock.t += (tl.now - clock.t) * Math.min(1, dt * 3); if (Math.abs(tl.now - clock.t) < 0.002) clock.t = tl.now; }
    clock.t = Math.min(max, Math.max(0, clock.t));
    sample(tl, clock.t, s.view, s.scenario);
    acc.current += dt;
    if (acc.current > 0.1) { acc.current = 0; useStore.setState({ t: clock.t }); }
  });
  return null;
}

function Model({ type, material }) {
  switch (type) {
    case 'tower': return (<group>
      <mesh material={material} position={[0, 2.3, 0]}><cylinderGeometry args={[0.07, 0.34, 4.6, 6]} /></mesh>
      {[0, 2.1, 4.2].map((a) => <mesh key={a} material={material} position={[Math.cos(a) * 0.3, 4.2, Math.sin(a) * 0.3]}><boxGeometry args={[0.16, 0.7, 0.1]} /></mesh>)}
      <mesh material={material} position={[0, 4.75, 0]}><sphereGeometry args={[0.14, 10, 10]} /></mesh></group>);
    case 'gnb': return (<group>
      <mesh material={material} position={[0, 0.5, 0]}><boxGeometry args={[1.5, 1, 1]} /></mesh>
      <mesh material={material} position={[0, 1.3, 0]}><cylinderGeometry args={[0.04, 0.04, 0.8, 6]} /></mesh>
      <mesh material={material} position={[0.5, 1.2, 0]}><sphereGeometry args={[0.2, 10, 8, 0, Math.PI]} /></mesh></group>);
    case 'router': return (<group>
      <mesh material={material} position={[0, 0.3, 0]}><cylinderGeometry args={[0.95, 0.95, 0.5, 10]} /></mesh>
      <mesh material={material} position={[0, 0.85, 0]}><octahedronGeometry args={[0.35]} /></mesh></group>);
    case 'switch': return <mesh material={material} position={[0, 0.25, 0]}><boxGeometry args={[1.8, 0.5, 1]} /></mesh>;
    default: return (<group>{[0, 0.5, 1].map((y) => <mesh key={y} material={material} position={[0, 0.25 + y * 1.0, 0]}><boxGeometry args={[1.1, 0.42, 0.9]} /></mesh>)}</group>);
  }
}

function Tag({ a, i }) {
  useStore((s) => s.t);
  const r = frame.risk[i];
  return <div className="tag"><b>{a.name}</b><span>{Math.round(r * 100)}% risk{frame.iso[i] > 0.5 ? ' · isolated' : ''}</span></div>;
}

function AssetNode({ a, i }) {
  const ring = useRef(), shield = useRef();
  const selected = useStore((s) => s.selected === a.id), hovered = useStore((s) => s.hovered === a.id);
  const select = useStore((s) => s.select), hover = useStore((s) => s.hover);
  const tmp = useMemo(() => new THREE.Color(), []);
  const material = useMemo(() => new THREE.MeshStandardMaterial({ color: '#16283a', metalness: 0.55, roughness: 0.45 }), []);
  const h = HEIGHT[a.type];
  useFrame((st) => {
    const r = frame.risk[i]; colorFor(i, tmp);
    material.emissive.copy(tmp); material.emissiveIntensity = 0.3 + 0.9 * r + (selected ? 0.35 : 0);
    material.wireframe = frame.predicted;
    ring.current.material.color.copy(tmp);
    ring.current.material.opacity = (0.35 + 0.55 * r) * (selected ? 1 : 0.8);
    ring.current.scale.setScalar((selected ? 1.25 : 1) * (r > 0.75 ? 1 + 0.12 * Math.sin(st.clock.elapsedTime * 6) : 1));
    shield.current.visible = frame.iso[i] > 0.5;
    shield.current.rotation.y += 0.01;
  });
  return (
    <group position={a.pos}
      onClick={(e) => { e.stopPropagation(); select(a.id); }}
      onPointerOver={(e) => { e.stopPropagation(); hover(a.id); document.body.style.cursor = 'pointer'; }}
      onPointerOut={() => { hover(null); document.body.style.cursor = 'auto'; }}>
      <Model type={a.type} material={material} />
      <mesh ref={ring} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.05, 0]}>
        <ringGeometry args={[1.15, 1.3, 40]} /><meshBasicMaterial transparent depthWrite={false} side={THREE.DoubleSide} toneMapped={false} />
      </mesh>
      <mesh ref={shield} position={[0, h / 2, 0]} visible={false}>
        <icosahedronGeometry args={[Math.max(1.3, h * 0.62), 1]} /><meshBasicMaterial color="#38d4ff" wireframe transparent opacity={0.35} />
      </mesh>
      {(selected || hovered) && <Html position={[0, h + 0.9, 0]} center distanceFactor={16} zIndexRange={[10, 0]} style={{ pointerEvents: 'none' }}><Tag a={a} i={i} /></Html>}
    </group>
  );
}

function Heat() {
  const topo = useStore((s) => s.topo), on = useStore((s) => s.layers.heat);
  const mesh = useRef(), dummy = useMemo(() => new THREE.Object3D(), []), tmp = useMemo(() => new THREE.Color(), []);
  const tex = useMemo(() => {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const g = c.getContext('2d'), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.5, 'rgba(255,255,255,0.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c);
  }, []);
  const n = topo.assets.length;
  useEffect(() => { for (let i = 0; i < n; i++) mesh.current.setColorAt(i, tmp.set('#000')); }, [n, tmp]);
  useFrame(() => {
    mesh.current.visible = on; if (!on) return;
    topo.assets.forEach((a, i) => {
      const r = frame.risk[i], rad = 1.8 + 4.8 * r;
      dummy.position.set(a.pos[0], 0.03, a.pos[2]); dummy.rotation.set(-Math.PI / 2, 0, 0); dummy.scale.setScalar(rad * 2); dummy.updateMatrix();
      mesh.current.setMatrixAt(i, dummy.matrix);
      colorFor(i, tmp).multiplyScalar(0.12 + 0.85 * r); mesh.current.setColorAt(i, tmp);
    });
    mesh.current.instanceMatrix.needsUpdate = true; mesh.current.instanceColor.needsUpdate = true;
  });
  return (<instancedMesh ref={mesh} args={[null, null, n]} frustumCulled={false}>
    <planeGeometry args={[1, 1]} /><meshBasicMaterial map={tex} transparent depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
  </instancedMesh>);
}

function Links() {
  const topo = useStore((s) => s.topo), traffic = useStore((s) => s.layers.traffic);
  const { links, assets } = topo, L = links.length, PER = 6;
  const P = useMemo(() => assets.map((a) => new THREE.Vector3(a.pos[0], 0.8, a.pos[2])), [assets]);
  const geo = useMemo(() => {
    const g = new THREE.BufferGeometry(), pos = new Float32Array(L * 6);
    links.forEach((l, k) => { P[l.ai].toArray(pos, k * 6); P[l.bi].toArray(pos, k * 6 + 3); });
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(L * 6), 3)); return g;
  }, [links, P, L]);
  const parts = useRef(), dummy = useMemo(() => new THREE.Object3D(), []), c = useMemo(() => new THREE.Color(), []), c2 = useMemo(() => new THREE.Color(), []);
  const v = useMemo(() => new THREE.Vector3(), []);
  useEffect(() => { for (let k = 0; k < L * PER; k++) parts.current.setColorAt(k, c.set('#fff')); }, [L, c]);
  useFrame((st) => {
    const time = st.clock.elapsedTime, col = geo.attributes.color, red = true, baseP = red ? GREENP : CYAN; let k = 0;
    for (let l = 0; l < L; l++) {
      const e = links[l], ra = frame.risk[e.ai], rb = frame.risk[e.bi], hi = Math.max(ra, rb), lo = Math.min(ra, rb);
      const iso = frame.iso[e.ai] > 0.5 || frame.iso[e.bi] > 0.5;
      const atk = !iso && hi > 0.45 && (lo > 0.2 || hi - lo > 0.25), fromA = ra >= rb;
      const atkCol = frame.predicted ? VIOLET : RED;
      if (iso) c.set('#26324a'); else if (atk) c.copy(atkCol).multiplyScalar(0.55 + 0.45 * Math.sin(time * 5 + l)); else { c.set(red ? '#7a2020' : '#1d7f9c'); riskColor(hi, c2); c.lerp(c2, Math.min(1, hi * 1.4)); }
      col.setXYZ(l * 2, c.r, c.g, c.b); col.setXYZ(l * 2 + 1, c.r, c.g, c.b);
      const sz = Math.sqrt(e.base / 8000), nN = traffic && !iso ? Math.max(1, Math.min(4, Math.round(1 + 3 * sz))) : 0, speed = 0.12 + 0.25 * sz + 0.25 * hi;
      for (let p = 0; p < 4; p++, k++) {
        if (p < nN) { let u = (time * speed + p / nN + l * 0.13) % 1; if (p % 2) u = 1 - u; v.lerpVectors(P[e.ai], P[e.bi], u); dummy.position.copy(v); dummy.scale.setScalar(0.9); c.copy(baseP).lerp(riskColor(hi, c2), Math.min(1, hi)); }
        else dummy.scale.setScalar(0);
        dummy.updateMatrix(); parts.current.setMatrixAt(k, dummy.matrix); parts.current.setColorAt(k, c);
      }
      for (let p = 0; p < 2; p++, k++) {
        if (atk && traffic) { const u = (time * (0.5 + hi * 0.6) + p * 0.5 + l * 0.07) % 1; v.lerpVectors(P[fromA ? e.ai : e.bi], P[fromA ? e.bi : e.ai], u); dummy.position.copy(v); dummy.scale.setScalar(1.5); c.copy(atkCol); }
        else dummy.scale.setScalar(0);
        dummy.updateMatrix(); parts.current.setMatrixAt(k, dummy.matrix); parts.current.setColorAt(k, c);
      }
    }
    col.needsUpdate = true; parts.current.instanceMatrix.needsUpdate = true; parts.current.instanceColor.needsUpdate = true;
  });
  return (<>
    <lineSegments geometry={geo}><lineBasicMaterial vertexColors transparent opacity={0.9} toneMapped={false} /></lineSegments>
    <instancedMesh ref={parts} args={[null, null, L * PER]} frustumCulled={false}>
      <sphereGeometry args={[0.1, 6, 6]} /><meshBasicMaterial toneMapped={false} />
    </instancedMesh>
  </>);
}

function ZoneLabel({ z }) {
  useStore((s) => s.t);
  const risks = z.ids.map((i) => frame.risk[i]), avg = risks.reduce((a, b) => a + b, 0) / risks.length;
  return <div className="zlabel" style={{ color: z.color }}>{z.label}<span>{Math.round(avg * 100)}% avg risk</span></div>;
}
function Zones() {
  const topo = useStore((s) => s.topo), on = useStore((s) => s.layers.zones);
  const zs = useMemo(() => Object.entries(topo.zones).map(([key, z]) => {
    const m = topo.assets.filter((a) => a.zone === key), xs = m.map((a) => a.pos[0]), zz = m.map((a) => a.pos[2]), pad = 2.6;
    const x0 = Math.min(...xs) - pad, x1 = Math.max(...xs) + pad, z0 = Math.min(...zz) - pad, z1 = Math.max(...zz) + pad, h = 5.4;
    return { key, ...z, ids: m.map((a) => a.index), c: [(x0 + x1) / 2, h / 2, (z0 + z1) / 2], size: [x1 - x0, h, z1 - z0], top: [x0, h, z0] };
  }), [topo]);
  if (!on) return null;
  return zs.map((z) => (
    <group key={z.key} position={z.c}>
      <mesh><boxGeometry args={z.size} /><meshBasicMaterial color={z.color} transparent opacity={0.035} depthWrite={false} /></mesh>
      <lineSegments><edgesGeometry args={[new THREE.BoxGeometry(...z.size)]} /><lineBasicMaterial color={z.color} transparent opacity={0.4} /></lineSegments>
      <Html position={[-z.size[0] / 2, z.size[1] / 2, -z.size[2] / 2]} distanceFactor={38} zIndexRange={[10, 0]} style={{ pointerEvents: 'none' }}><ZoneLabel z={z} /></Html>
    </group>));
}

function AttackPath() {
  const red = useStore((s) => s.red), mode = useStore((s) => s.mode), topo = useStore((s) => s.topo), refs = useRef([]);
  useFrame((_, dt) => { refs.current.forEach((l) => { if (l && l.material) l.material.dashOffset -= dt * 1.6; }); });
  if (mode !== 'red' || !red) return null;
  const pos = (id) => { const a = topo.assets.find((x) => x.id === id); return [a.pos[0], 1.7, a.pos[2]]; };
  return red.paths.filter((p) => p.path && p.path.length > 1 && !p.compromised).map((p, k) => (
    <group key={p.target}>
      <Line ref={(el) => { refs.current[k] = el; }} points={p.path.map(pos)} color={red.predicted ? '#e879f9' : '#ffe14d'} lineWidth={2.5} dashed dashSize={0.5} gapSize={0.3} />
      <Html position={pos(p.target)} center distanceFactor={18} zIndexRange={[10, 0]} style={{ pointerEvents: 'none' }}><div className="tag"><b>{p.name}</b><span>{Math.round(p.probability * 100)}% path likelihood</span></div></Html>
    </group>));
}

function Rig() {
  const controls = useRef(), selected = useStore((s) => s.selected), topo = useStore((s) => s.topo), until = useRef(0);
  const { clock: c } = useThree();
  useEffect(() => { until.current = c.elapsedTime + 1.2; }, [selected, c]);
  useFrame((st) => {
    if (!controls.current) return;
    const a = selected && topo.assets.find((x) => x.id === selected);
    if (a && st.clock.elapsedTime < until.current) controls.current.target.lerp(new THREE.Vector3(a.pos[0], 1, a.pos[2]), 0.08);
  });
  return <OrbitControls ref={controls} enableDamping dampingFactor={0.08} maxPolarAngle={Math.PI / 2.05} minDistance={8} maxDistance={80} target={[-3, 0, -1]} />;
}

export default function Scene() {
  const topo = useStore((s) => s.topo), red = true; // red hat skin is the default template
  return (
    <Canvas dpr={[1, 1.75]} camera={{ position: [4, 27, 42], fov: 48 }} gl={{ antialias: true, powerPreference: 'high-performance' }} onPointerMissed={() => useStore.getState().select(null)}>
      <color attach="background" args={[red ? '#090102' : '#050d16']} />
      <fog attach="fog" args={[red ? '#090102' : '#050d16', 38, 95]} />
      <ambientLight intensity={0.55} /><directionalLight position={[10, 20, 8]} intensity={0.9} />
      <gridHelper key={red ? 'r' : 'b'} args={[80, 80, red ? '#5a1414' : '#17405c', red ? '#2a0a0a' : '#0c2234']} position={[0, 0, 0]} />
      <Driver /><Zones /><Heat /><Links /><AttackPath />
      {topo.assets.map((a, i) => <AssetNode key={a.id} a={a} i={i} />)}
      <Rig />
    </Canvas>
  );
}
