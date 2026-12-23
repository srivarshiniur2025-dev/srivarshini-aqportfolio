"use client";

import { Suspense } from "react";
import { tunnels } from "@/lib/rail";
import Tunnel from "./arch/Tunnel";
import RoomShell from "./arch/RoomShell";
import CameraRig from "./CameraRig";
import Director from "./Director";
import Effects from "./Effects";
import Lights from "./Lights";
import Room from "./Room";
import { Backdrop, MarineSnow, WaterSurface } from "./env/Ocean";
import { Kelp, Rocks, Seabed } from "./env/Seabed";
import AboutRoom from "./rooms/AboutRoom";
import ContactRoom from "./rooms/ContactRoom";
import HeroRoom from "./rooms/HeroRoom";
import ProjectsRoom from "./rooms/ProjectsRoom";
import TechRoom from "./rooms/TechRoom";
import WhatRoom from "./rooms/WhatRoom";

const ROOMS = [HeroRoom, AboutRoom, WhatRoom, ProjectsRoom, TechRoom, ContactRoom];

/** The whole aquarium: one continuous descending canyon with six glass chambers joined by tunnels. */
export default function World() {
  return (
    <>
      <Director />
      <CameraRig />
      <Lights />

      <Backdrop />
      <WaterSurface />
      <Seabed />
      <Rocks />
      <Kelp />
      <MarineSnow />

      {ROOMS.map((Content, i) => (
        <Room key={i} index={i}>
          <RoomShell index={i} />
          <Suspense fallback={null}>
            <Content />
          </Suspense>
        </Room>
      ))}

      {tunnels.map((t, i) => (
        <Tunnel key={i} def={t} />
      ))}

      <Effects />
    </>
  );
}
