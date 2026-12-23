"use client";

import { Text } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import gsap from "gsap";
import { useEffect, useRef } from "react";
import * as THREE from "three";
import { travelToNav } from "@/lib/nav";
import { content, present } from "@/spec";
import { useApp } from "@/state/store";
import FishSchool, { FISH_VARIANTS, type SchoolDef } from "../creatures/FishSchool";
import Mantas from "../creatures/Manta";
import Whale from "../creatures/Whale";
import { GodRays } from "../env/Ocean";
import Reef from "../env/Reef";
import { Console, Planter, Sofa } from "../props/Furniture";
import { FONTS, Label, Plaque, TEXT } from "../ui/Plaque";

const hero = content.hero;
const owner = content.owner;

const SCHOOLS: SchoolDef[] = [
  { variant: FISH_VARIANTS.yellowTang, size: 0.34, count: 46 },
  { variant: FISH_VARIANTS.blueTang, size: 0.36, count: 40 },
  { variant: FISH_VARIANTS.anthias, size: 0.22, count: 60 },
  { variant: FISH_VARIANTS.chromis, size: 0.2, count: 50 },
  { variant: FISH_VARIANTS.idol, size: 0.32, count: 24 },
];
const FISH_MIN: [number, number, number] = [-40, -2, -45];
const FISH_MAX: [number, number, number] = [40, 16, -11.5];

/** anim.title.emerge: rises 0.6 m, comes forward 2 m and un-blurs once the loader hands over. */
function EmergingTitle() {
  const group = useRef<THREE.Group>(null);
  const text = useRef<THREE.Mesh & { fillOpacity: number; outlineBlur: number | string; outlineOpacity: number }>(null);
  const st = useRef({ y: -0.6, z: -2, o: 0, blur: 1 });
  const ready = useApp((s) => s.ready);

  useEffect(() => {
    if (!ready) return;
    const s = st.current;
    if (useApp.getState().reducedMotion) {
      Object.assign(s, { y: 0, z: 0, o: 1, blur: 0 });
      return;
    }
    const tw = gsap.to(s, { y: 0, z: 0, o: 1, blur: 0, duration: 1.8, delay: 0.3, ease: "power3.out" });
    return () => void tw.kill();
  }, [ready]);

  useFrame(() => {
    const s = st.current;
    if (group.current) group.current.position.set(0, 1.56 + s.y, s.z);
    if (text.current) {
      text.current.fillOpacity = s.o;
      text.current.outlineBlur = 0.05 + s.blur * 0.35;
      text.current.outlineOpacity = 0.35 * s.o + s.blur * 0.4 * s.o;
    }
  });

  return (
    <group ref={group} position={[0, 1.56, 0]}>
      <Text
        ref={text}
        font={FONTS.display}
        fontSize={1.02}
        letterSpacing={0.04}
        color={TEXT.primary}
        anchorX="center"
        anchorY="middle"
        maxWidth={13.2}
        outlineWidth={0.02}
        outlineColor={TEXT.cyan}
        outlineBlur={0.4}
        outlineOpacity={0}
        fillOpacity={0}
        renderOrder={7}
      >
        {owner.heroWordmark}
      </Text>
    </group>
  );
}

export default function HeroRoom() {
  return (
    <group>
      <Reef seed={11} />
      <GodRays seed={1} />
      <FishSchool schools={SCHOOLS} min={FISH_MIN} max={FISH_MAX} seed={1} />
      <Whale phase={0.21} />
      <Mantas count={2} />

      <group position={[0, 5.2, -7]}>
        {present(hero.eyebrow) && (
          <Label font="ui" size={0.32} spacing={0.22} color={TEXT.primary} position={[0, 2.58, 0]} glow={0.2}>
            {hero.eyebrow.toUpperCase()}
          </Label>
        )}
        <EmergingTitle />
        {present(owner.roles) && (
          <Label font="ui" size={0.28} spacing={0.04} color={TEXT.cool} position={[0, 0.58, 0]} maxWidth={13.2}>
            {owner.roles.join("  ·  ").toUpperCase()}
          </Label>
        )}
        {present(hero.statement) && (
          <Label font="displayItalic" size={0.69} color={TEXT.primary} position={[0, -0.84, 0]} lineHeight={1.22} maxWidth={12.4}>
            {hero.statement.join("\n")}
          </Label>
        )}
        {present(hero.currently) && (
          <Label font="ui" size={0.26} spacing={0.03} color={TEXT.cool} position={[0, -2.58, 0]} maxWidth={13.4}>
            {hero.currently}
          </Label>
        )}
      </group>

      <Plaque id="hero.ctaEnter" position={[-2.2, 1.72, -6]} size={[4.4, 0.86]} radius={0.4} accent="#E8B978" onActivate={() => travelToNav(hero.primaryCta.action)}>
        <Label font="uiBold" size={0.26} spacing={0.06} color={TEXT.primary}>
          {hero.primaryCta.label.toUpperCase()}
        </Label>
      </Plaque>
      <Plaque id="hero.ctaConnect" position={[2.3, 1.72, -6]} size={[3.6, 0.86]} radius={0.4} variant="frost" accent="#7FE6FF" onActivate={() => travelToNav(hero.secondaryCta.action)}>
        <Label font="uiBold" size={0.26} spacing={0.06} color={TEXT.primary}>
          {hero.secondaryCta.label.toUpperCase()}
        </Label>
      </Plaque>

      <Sofa position={[-9.4, 0, 1.6]} rotationDeg={28} />
      <Console id="hero.kiosk" position={[9.2, 0, 2.2]} rotationDeg={-28} screen="map" onActivate={() => useApp.getState().select({ kind: "map", id: "map" })} />
      <Planter position={[-11.4, 0, 6.4]} scale={1.2} />
      <Planter position={[11.2, 0, 6.8]} scale={1.05} />
    </group>
  );
}
