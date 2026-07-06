"use client";

import { Html, OrbitControls, useProgress, useTexture } from "@react-three/drei";
import { Canvas, useFrame } from "@react-three/fiber";
import { Suspense, useEffect, useRef } from "react";
import * as THREE from "three";

/* ─── TYPES ─────────────────────────────────────────── */
export interface HotspotDef {
  id: string;
  lon: number;
  lat: number;
  label: string;
  isNav?: boolean;
  onClick: () => void;
}

export interface PanoCanvasProps {
  curIdx: number;
  pendingIdx: number;
  onTransitionDone: () => void;
  hotspots: HotspotDef[];
  autoRotate?: boolean;
  roomUrls?: string[];
}

/* ─── CONSTANTS ─────────────────────────────────────── */
export const DEFAULT_ROOM_URLS = [
  "/panoramas/salon.jpg",
  "/panoramas/cuisine.jpg",
  "/panoramas/suite.jpg",
  "/panoramas/terrasse.jpg",
  "/panoramas/lobby.jpg",
];
const DEG = Math.PI / 180;

function lonLatToVec(lon: number, lat: number, r = 480): [number, number, number] {
  const phi = lat * DEG;
  const theta = lon * DEG;
  return [
    r * Math.cos(phi) * Math.sin(theta),
    r * Math.sin(phi),
    -r * Math.cos(phi) * Math.cos(theta),
  ];
}

function easeInOut(t: number) {
  return t < 0.5 ? 2 * t * t : -1 + (4 - 2 * t) * t;
}

/* ─── PANORAMA SCENE ─────────────────────────────────── */
function PanoScene({
  curIdx,
  pendingIdx,
  onTransitionDone,
  hotspots,
  autoRotate = false,
  roomUrls = DEFAULT_ROOM_URLS,
}: PanoCanvasProps) {
  const textures = useTexture(roomUrls);

  useEffect(() => {
    textures.forEach((t) => {
      t.colorSpace = THREE.SRGBColorSpace;
      t.generateMipmaps = false;
      t.minFilter = THREE.LinearFilter;
      t.needsUpdate = true;
    });
  }, [textures]);

  const matARef = useRef<THREE.MeshBasicMaterial>(null);
  const matBRef = useRef<THREE.MeshBasicMaterial>(null);
  const progress = useRef(0);

  // Réinitialise la progression de fondu à chaque changement de cible.
  // (Reset dans un effet plutôt qu'en cours de render — la frame de transition
  // est pilotée par useFrame, exécutée après le commit : comportement équivalent.)
  useEffect(() => {
    progress.current = 0;
  }, [pendingIdx]);

  const transitioning = pendingIdx >= 0 && pendingIdx !== curIdx;

  useFrame((_, delta) => {
    if (!transitioning) {
      if (matARef.current) matARef.current.opacity = 1;
      if (matBRef.current) matBRef.current.opacity = 0;
      return;
    }
    progress.current = Math.min(1, progress.current + delta * 2.0);
    const t = easeInOut(progress.current);
    if (matARef.current) matARef.current.opacity = 1 - t;
    if (matBRef.current) matBRef.current.opacity = t;
    if (progress.current >= 1) onTransitionDone();
  });

  return (
    <>
      {/* Current room */}
      <mesh renderOrder={0}>
        <sphereGeometry args={[500, 64, 40]} />
        <meshBasicMaterial
          ref={matARef}
          map={textures[curIdx]}
          side={THREE.BackSide}
          transparent
          depthWrite={false}
        />
      </mesh>

      {/* Next room (cross-fade target) */}
      <mesh renderOrder={1}>
        <sphereGeometry args={[499, 64, 40]} />
        <meshBasicMaterial
          ref={matBRef}
          map={transitioning ? textures[pendingIdx] : textures[curIdx]}
          side={THREE.BackSide}
          transparent
          opacity={0}
          depthWrite={false}
        />
      </mesh>

      {/* Hotspot markers */}
      {hotspots.map((hs) => (
        <Html
          key={hs.id}
          position={lonLatToVec(hs.lon, hs.lat)}
          center
          distanceFactor={350}
          zIndexRange={[100, 0]}
        >
          <div
            className={`hs3d ${hs.isNav ? "hs3d-nav" : ""}`}
            onClick={(e) => { e.stopPropagation(); hs.onClick(); }}
          >
            <div className="hs3d-ring">
              <div className="hs3d-core" />
            </div>
            <div className="hs3d-lbl">{hs.label}</div>
          </div>
        </Html>
      ))}

      <OrbitControls
        enableZoom={false}
        enablePan={false}
        rotateSpeed={-0.4}
        minPolarAngle={Math.PI * 0.18}
        maxPolarAngle={Math.PI * 0.82}
        autoRotate={autoRotate}
        autoRotateSpeed={0.4}
        makeDefault
      />
    </>
  );
}

/* ─── LOADER HUD ─────────────────────────────────────── */
function LoaderHUD() {
  const { progress } = useProgress();
  return (
    <Html center>
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          gap: "14px",
          pointerEvents: "none",
        }}
      >
        <div
          style={{
            width: "48px",
            height: "48px",
            borderRadius: "50%",
            background: "linear-gradient(135deg, #9B7A3D, #7A6030)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            fontFamily: "Georgia, serif",
            fontSize: "20px",
            color: "#F9F6F0",
          }}
        >
          IV
        </div>
        <div
          style={{
            width: "180px",
            height: "2px",
            background: "rgba(255,255,255,0.15)",
            borderRadius: "1px",
            overflow: "hidden",
          }}
        >
          <div
            style={{
              height: "100%",
              width: `${progress}%`,
              background: "linear-gradient(90deg, #9B7A3D, #C4A96A)",
              borderRadius: "1px",
              transition: "width 0.3s ease",
            }}
          />
        </div>
        <div
          style={{
            fontSize: "11px",
            color: "rgba(255,255,255,0.6)",
            fontFamily: "system-ui",
            letterSpacing: "0.08em",
            textTransform: "uppercase",
          }}
        >
          Chargement panoramas · {Math.round(progress)}%
        </div>
      </div>
    </Html>
  );
}

/* ─── EXPORTED CANVAS ────────────────────────────────── */
export default function PanoCanvas(props: PanoCanvasProps) {
  return (
    <Canvas
      camera={{ fov: 75, near: 0.1, far: 1200 }}
      gl={{ antialias: true, powerPreference: "high-performance" }}
      style={{ background: "#F7F5F1" }}
    >
      <Suspense fallback={<LoaderHUD />}>
        <PanoScene {...props} roomUrls={props.roomUrls ?? DEFAULT_ROOM_URLS} />
      </Suspense>
    </Canvas>
  );
}
