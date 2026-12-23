import * as THREE from "three";
import {
  AppWindow,
  BookOpen,
  Brain,
  Code,
  Database,
  Film,
  FlaskConical,
  Layers,
  Lightbulb,
  Monitor,
  Palette,
  PersonStanding,
  ShieldAlert,
  Target,
  TrendingUp,
  Users,
  type IconNode,
} from "lucide";

const ICONS: Record<string, IconNode> = {
  "app-window": AppWindow,
  "book-open": BookOpen,
  brain: Brain,
  code: Code,
  database: Database,
  film: Film,
  "flask-conical": FlaskConical,
  layers: Layers,
  lightbulb: Lightbulb,
  monitor: Monitor,
  palette: Palette,
  "person-standing": PersonStanding,
  "shield-alert": ShieldAlert,
  target: Target,
  "trending-up": TrendingUp,
  users: Users,
};

export function iconSvg(name: string, color = "#ffffff", stroke = 1.6) {
  const node = ICONS[name] ?? Code;
  const inner = node
    .map(([tag, attrs]) => `<${tag} ${Object.entries(attrs as Record<string, string | number>).map(([k, v]) => `${k}="${v}"`).join(" ")}/>`)
    .join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="${stroke}" stroke-linecap="round" stroke-linejoin="round">${inner}</svg>`;
}

const cache = new Map<string, THREE.Texture>();

/** White line icon rasterised to a texture (tinted in the material), with a soft glow halo. */
export function iconTexture(name: string) {
  const hit = cache.get(name);
  if (hit) return hit;
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const img = new Image();
  img.onload = () => {
    const ctx = canvas.getContext("2d")!;
    ctx.clearRect(0, 0, size, size);
    ctx.filter = "blur(6px)";
    ctx.globalAlpha = 0.55;
    ctx.drawImage(img, 24, 24, size - 48, size - 48);
    ctx.filter = "none";
    ctx.globalAlpha = 1;
    ctx.drawImage(img, 24, 24, size - 48, size - 48);
    tex.needsUpdate = true;
  };
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(iconSvg(name))}`;
  cache.set(name, tex);
  return tex;
}
