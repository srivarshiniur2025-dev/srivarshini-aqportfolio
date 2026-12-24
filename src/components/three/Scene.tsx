"use client";

import { Canvas } from "@react-three/fiber";
import { PerformanceMonitor } from "@react-three/drei";
import * as THREE from "three";
import { useEffect, useState } from "react";
import { runtime, useApp } from "@/state/store";
import World from "./World";

export default function Scene() {
  const isMobile = useApp((s) => s.isMobile);
  const maxDpr = isMobile ? 1.5 : 2;
  const minDpr = 1;
  const [dpr, setDpr] = useState(() => {
    if (typeof window === "undefined") return 1;
    return Math.min(maxDpr, Math.max(minDpr, window.devicePixelRatio || 1));
  });

  useEffect(() => {
    setDpr(Math.min(maxDpr, Math.max(minDpr, window.devicePixelRatio || 1)));
  }, [maxDpr, minDpr]);

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      runtime.pointer.set((e.clientX / window.innerWidth) * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1);
      runtime.pointerActive = true;
    };
    const onLeave = () => {
      runtime.pointerActive = false;
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    document.addEventListener("pointerleave", onLeave);
    return () => {
      window.removeEventListener("pointermove", onMove);
      document.removeEventListener("pointerleave", onLeave);
    };
  }, []);

  return (
    <Canvas
      dpr={dpr}
      shadows={false}
      gl={{ antialias: true, powerPreference: "high-performance", alpha: false, stencil: false }}
      camera={{ fov: 50, near: 0.1, far: 160, position: [0, 2.6, 12] }}
      onCreated={({ gl, scene }) => {
        gl.setClearColor("#031221");
        gl.outputColorSpace = THREE.SRGBColorSpace;
        scene.fog = new THREE.FogExp2("#062B42", 0.018);
        scene.background = new THREE.Color("#031221");
      }}
    >
      <PerformanceMonitor
        bounds={() => (isMobile ? [26, 50] : [45, 75])}
        flipflops={3}
        onDecline={() => {
          const q = useApp.getState().quality;
          if (q === "high") useApp.getState().set({ quality: "medium" });
          else if (q === "medium") useApp.getState().set({ quality: "low" });
        }}
      />
      <World />
    </Canvas>
  );
}
