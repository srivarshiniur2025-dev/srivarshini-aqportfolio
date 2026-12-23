"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useRef } from "react";
import * as THREE from "three";
import gsap from "gsap";
import { camera as camSpec, scenes, shots, tankById } from "@/spec";
import { newRailSample, sampleRail, tunnelFactor } from "@/lib/rail";
import { runtime, useApp, type Selection } from "@/state/store";
import { exhibitFocus } from "@/lib/fx";
import { flashVeil } from "@/lib/nav";

export function tankIdFromSelection(sel: Selection | null): string | null {
  if (!sel || (sel.kind !== "exhibit" && sel.kind !== "area" && sel.kind !== "tech")) return null;
  return sel.id.replace(/^(do|tech|exhibit)\./, "tank.");
}

export function panelSideFor(sel: Selection | null): "left" | "right" {
  const id = tankIdFromSelection(sel);
  if (!id) return "right";
  return tankById(id).basePosition[0] <= 0 ? "right" : "left";
}

const rail = newRailSample();
const pos = new THREE.Vector3();
const look = new THREE.Vector3();
const curLook = new THREE.Vector3(0, 4.2, -8);
const focusPos = new THREE.Vector3();
const focusLook = new THREE.Vector3();
const right = new THREE.Vector3();
const up = new THREE.Vector3(0, 1, 0);
const parallax = new THREE.Vector2();
const tmp = new THREE.Vector3();

export default function CameraRig() {
  const { camera, size } = useThree();
  const focus = useRef({ blend: 0 });
  const focusTarget = useRef<{ pos: THREE.Vector3; look: THREE.Vector3 } | null>(null);
  const lastRoom = useRef(0);
  const reducedRoom = useRef(0);
  const initialised = useRef(false);
  useEffect(
    () =>
      useApp.subscribe((s, prev) => {
        if (s.selection === prev.selection) return;
        const id = tankIdFromSelection(s.selection);
        gsap.killTweensOf(focus.current);
        if (id) {
          const t = tankById(id);
          const sc = scenes.find((x) => x.id === t.sceneId)!;
          const shot = shots.find((x) => x.sceneId === t.sceneId)!;
          const origin = new THREE.Vector3(...sc.worldOrigin);
          const base = new THREE.Vector3(...t.basePosition).add(origin);
          const centre = base.clone().add(new THREE.Vector3(0, t.heightM * 0.52, 0));
          if (s.selection?.kind === "exhibit") {
            centre.x = origin.x + exhibitFocus.x;
            centre.z = origin.z + exhibitFocus.z;
          }
          const camRef = new THREE.Vector3(...shot.positionEnd);
          const dir = camRef.sub(new THREE.Vector3(centre.x, centre.y, centre.z)).setY(0).normalize();
          const mobile = useApp.getState().isMobile;
          const exhibit = s.selection?.kind === "exhibit";
          const dist = exhibit
            ? 11 + (mobile ? 2.2 : 0)
            : camSpec.focusShot.distanceM + (mobile ? 3.5 : 0) + t.innerRadiusM;
          const p = centre.clone().addScaledVector(dir, dist).add(new THREE.Vector3(0, 0.7, 0));
          const l = centre.clone();
          l.y += exhibit ? 0.55 : 0;
          if (mobile) l.y -= 1.2;
          else if (exhibit && window.innerWidth / window.innerHeight > 1) {
            const side = panelSideFor(s.selection) === "right" ? 1.35 : -1.35;
            p.x += side;
            l.x += side;
          }
          focusTarget.current = { pos: p, look: l };
          gsap.to(focus.current, { blend: 1, duration: s.reducedMotion ? 0.01 : camSpec.focusShot.durationSec, ease: "power3.inOut" });
        } else {
          gsap.to(focus.current, { blend: 0, duration: s.reducedMotion ? 0.01 : camSpec.focusShot.returnSec, ease: "power3.inOut" });
        }
      }),
    [],
  );

  useFrame((state, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    const { reducedMotion } = useApp.getState();
    runtime.progress = reducedMotion ? runtime.targetProgress : THREE.MathUtils.damp(runtime.progress, runtime.targetProgress, 3.4, dt);
    let p = runtime.progress;

    if (reducedMotion) {
      // camera cuts between rooms with a short fade, no tunnel travel
      let best = 0;
      let bd = Infinity;
      shots.forEach((s, i) => {
        const d = p < s.scroll[0] ? s.scroll[0] - p : p > s.scroll[1] ? p - s.scroll[1] : 0;
        if (d < bd) {
          bd = d;
          best = i;
        }
      });
      if (best !== reducedRoom.current) {
        reducedRoom.current = best;
        flashVeil(0.3);
      }
      const s = shots[best].scroll;
      p = Math.min(s[1], Math.max(s[0], p));
    }

    sampleRail(p, rail);
    pos.copy(rail.pos);
    look.copy(rail.pos).addScaledVector(rail.dir, 18);

    // pointer parallax in camera space
    const pp = camSpec.pointerParallax;
    const k = 1 - Math.exp(-pp.lambda * dt);
    parallax.x += ((reducedMotion ? 0 : runtime.pointer.x) - parallax.x) * k;
    parallax.y += ((reducedMotion ? 0 : runtime.pointer.y) - parallax.y) * k;
    right.crossVectors(rail.dir, up).normalize();
    pos.addScaledVector(right, parallax.x * pp.maxOffsetM[0]).addScaledVector(up, parallax.y * pp.maxOffsetM[1]);

    // idle breathing
    if (!reducedMotion) {
      const ib = camSpec.idleBreathing;
      pos.y += Math.sin((state.clock.elapsedTime / ib.periodSec) * Math.PI * 2) * ib.amplitudeM;
      pos.x += Math.sin((state.clock.elapsedTime / ib.periodSec) * Math.PI * 1.3) * ib.amplitudeM * 0.6;
    }

    // exhibit focus shot
    const fb = focus.current.blend;
    if (fb > 0.0001 && focusTarget.current) {
      focusPos.copy(focusTarget.current.pos);
      focusLook.copy(focusTarget.current.look);
      focusPos.addScaledVector(right, parallax.x * 0.25);
      pos.lerp(focusPos, fb);
      look.lerp(focusLook, fb);
    }

    // damping (snap on first frame / after instant jumps)
    const jump = pos.distanceTo(camera.position) > 25;
    if (!initialised.current || jump || reducedMotion) {
      camera.position.copy(pos);
      curLook.copy(look);
      initialised.current = true;
    } else {
      const focused = focus.current.blend > 0.02;
      const lambda = focused ? 3.4 : 6.2;
      const lookLambda = focused ? 3.4 : 6.2;
      camera.position.x = THREE.MathUtils.damp(camera.position.x, pos.x, lambda, dt);
      camera.position.y = THREE.MathUtils.damp(camera.position.y, pos.y, lambda, dt);
      camera.position.z = THREE.MathUtils.damp(camera.position.z, pos.z, lambda, dt);
      curLook.x = THREE.MathUtils.damp(curLook.x, look.x, lookLambda, dt);
      curLook.y = THREE.MathUtils.damp(curLook.y, look.y, lookLambda, dt);
      curLook.z = THREE.MathUtils.damp(curLook.z, look.z, lookLambda, dt);
    }
    camera.lookAt(curLook);

    // field of view: widen for portrait screens so the room still reads
    const cam = camera as THREE.PerspectiveCamera;
    const aspect = size.width / size.height;
    const exhibitFocus = useApp.getState().selection?.kind === "exhibit";
    let fov = rail.fov * (1 - fb) + (exhibitFocus ? 52 : 46) * fb;
    if (useApp.getState().isMobile) fov += camSpec.mobileFovAddDeg;
    if (aspect < 1.25) {
      const h = 2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(fov) / 2) * 1.5);
      fov = Math.min(95, THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(h / 2) / Math.max(aspect, 0.45))) * 0.92);
    }
    if (Math.abs(cam.fov - fov) > 0.01) {
      cam.fov += (fov - cam.fov) * (1 - Math.exp(-2.6 * dt));
      cam.updateProjectionMatrix();
    }

    runtime.cameraPos.copy(camera.position);
    runtime.roomCoord = reducedMotion ? reducedRoom.current : rail.roomCoord;
    runtime.tunnelFactor = reducedMotion ? 0 : tunnelFactor(rail.roomCoord);
    const room = Math.round(runtime.roomCoord);
    if (room !== lastRoom.current) {
      lastRoom.current = room;
      useApp.getState().set({ activeRoom: room });
    }
    void tmp;
  });

  return null;
}
