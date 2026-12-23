import raw from "../../aquarium-portfolio-spec.json";

export type Vec3 = [number, number, number];

export interface Cta {
  label: string;
  action: string;
}
export interface Principle {
  id: string;
  text: string;
  icon: string;
  accent: string;
}
export interface Area {
  id: string;
  title: string;
  icon: string;
  exhibit: string;
  accent: string;
  summary: string | null;
}
export interface ProjectItem {
  id: string;
  number: number;
  title: string;
  summary: string | null;
  stack: string[];
  repoUrl: string | null;
  demoUrl: string | null;
  contentStatus: string;
}
export interface TechCategory {
  id: string;
  title: string;
  icon: string;
  accent: string;
  items: string[];
  contentStatus: string;
}
export interface ContactLink {
  id: string;
  label: string;
  url: string | null;
  status: string;
}
export interface PortfolioContent {
  owner: { name: string; heroWordmark: string; roles: string[] };
  hero: {
    eyebrow: string;
    statement: string[];
    intro: string[];
    currently: string;
    keywords: string[];
    primaryCta: Cta;
    secondaryCta: Cta;
  };
  about: { title: string; subtitle: string; paragraphs: string[]; principles: Principle[] };
  whatIDo: { title: string; areas: Area[] };
  drives: { title: string; items: Principle[] };
  projects: { title: string; subtitle: string; items: ProjectItem[] };
  technologyStack: { title: string; categories: TechCategory[] };
  contact: {
    eyebrow: string;
    headline: string;
    body: string;
    cta: string;
    links: ContactLink[];
    credit: string;
  };
}

export interface CameraShot {
  id: string;
  sceneId: string;
  scroll: [number, number];
  positionStart: Vec3;
  positionEnd: Vec3;
  lookAtStart: Vec3;
  lookAtEnd: Vec3;
  fovDeg: number;
}
export interface Transition {
  id: string;
  from: string;
  to: string;
  scrollRange: [number, number];
  cameraPathWorld: Vec3[];
  tunnelRadiusM: number;
  doorway: { openSec: number; radiusM: number };
}
export interface SceneDef {
  id: string;
  name: string;
  order: number;
  worldOrigin: Vec3;
  scrollRange: [number, number];
  fog: { color: string; density: number };
  keyLightColor: string;
  speciesIds: string[];
}
export interface AtmosphereMode {
  id: ModeId;
  label: string;
  fogDensityMultiplier: number;
  exposure: number;
  emissiveMultiplier: number;
  saturation: number;
  creatureSpeedMultiplier: number;
  notes: string;
}
export type ModeId = "mode.day" | "mode.midnight" | "mode.abyss" | "mode.calm";

export interface NavItem {
  id: string;
  label: string;
  sceneId: string;
  scrollTo: number;
  hash: string;
}
export interface PathDef {
  id: string;
  points: Vec3[];
  cycleSec: number;
  closed: boolean;
}
export interface ExhibitDef {
  id: string;
  title: string;
  tankId: string;
  accent: string;
  diorama: string;
  icon: string;
}
export interface TankDef {
  id: string;
  sceneId: string;
  basePosition: Vec3;
  innerRadiusM: number;
  heightM: number;
  accent: string;
}

const spec = raw as unknown as {
  portfolioContent: PortfolioContent;
  cameraSystem: {
    shots: CameraShot[];
    damping: { positionLambda: number; lookLambda: number };
    pointerParallax: { maxOffsetM: Vec3; lambda: number };
    idleBreathing: { amplitudeM: number; periodSec: number };
    focusShot: { distanceM: number; durationSec: number; returnSec: number };
    mobileFovAddDeg: number;
  };
  scrollSystem: { virtualHeightVh: number; scrubSmoothingSec: number };
  transitionSystem: { transitions: Transition[]; modeSwitchSec: number };
  scenes: SceneDef[];
  atmosphereModes: AtmosphereMode[];
  navigationSystem: { items: NavItem[] };
  marineLifeSystem: { paths: PathDef[] };
  projectExhibits: ExhibitDef[];
  worldConfiguration: { tanks: TankDef[]; roomSpacingM: number; depthStepM: number };
  globalAnimationSystem: { randomSeed: number };
  loadingExperience: { skipAfterSec: number };
  interactionSystem: { selectionRule: string };
};

export const content = spec.portfolioContent;
export const shots = spec.cameraSystem.shots;
export const camera = spec.cameraSystem;
export const scroll = spec.scrollSystem;
export const transitions = spec.transitionSystem.transitions;
export const modeSwitchSec = spec.transitionSystem.modeSwitchSec;
export const scenes = spec.scenes;
export const modes = spec.atmosphereModes;
export const navItems = spec.navigationSystem.items;
export const exhibits = spec.projectExhibits;
export const tanks = spec.worldConfiguration.tanks;
export const randomSeed = spec.globalAnimationSystem.randomSeed;
export const skipAfterSec = spec.loadingExperience.skipAfterSec;

export const paths: Record<string, PathDef> = Object.fromEntries(
  spec.marineLifeSystem.paths.map((p) => [p.id, p]),
);

export function tankById(id: string): TankDef {
  const t = tanks.find((x) => x.id === id);
  if (!t) throw new Error(`Unknown tank ${id}`);
  return t;
}

export function sceneIndex(id: string): number {
  return scenes.findIndex((s) => s.id === id);
}

/** Values that are null, empty strings or empty arrays are hidden everywhere (spec.emptyFieldRule). */
export function present<T>(v: T | null | undefined): v is T {
  if (v === null || v === undefined) return false;
  if (typeof v === "string") return v.trim().length > 0;
  if (Array.isArray(v)) return v.length > 0;
  return true;
}

export const ROOM_COUNT = scenes.length;
