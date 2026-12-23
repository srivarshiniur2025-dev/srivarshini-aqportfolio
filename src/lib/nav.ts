import gsap from "gsap";
import { navItems, shots } from "@/spec";
import { runtime, useApp } from "@/state/store";

function maxScroll() {
  return Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
}

export function progressToY(p: number) {
  return p * maxScroll();
}

function roomOf(p: number) {
  let best = 0;
  let bd = Infinity;
  shots.forEach((s, i) => {
    const c = (s.scroll[0] + s.scroll[1]) / 2;
    const d = Math.abs(c - p);
    if (d < bd) {
      bd = d;
      best = i;
    }
  });
  return best;
}

let veil: HTMLElement | null = null;
export function registerVeil(el: HTMLElement | null) {
  veil = el;
}

const scrollProxy = { y: 0 };

/** Short fade to fog, used for reduced-motion camera cuts. */
export function flashVeil(sec: number) {
  if (!veil) return;
  gsap.killTweensOf(veil);
  gsap.fromTo(veil, { opacity: 1 }, { opacity: 0, duration: sec, ease: "power1.out" });
}

/** Travel to a scroll position. Neighbouring rooms glide; farther jumps fade to fog, reposition, fade in. */
export function travelTo(p: number) {
  const { reducedMotion } = useApp.getState();
  useApp.getState().select(null);
  const from = roomOf(runtime.targetProgress);
  const to = roomOf(p);
  const y = progressToY(p);
  gsap.killTweensOf(scrollProxy);
  if (reducedMotion || Math.abs(to - from) > 1) {
    const tl = gsap.timeline();
    tl.to(veil, { opacity: 1, duration: reducedMotion ? 0.15 : 0.4, ease: "power2.in" });
    tl.add(() => {
      window.scrollTo({ top: y, behavior: "instant" as ScrollBehavior });
      runtime.progress = p;
      runtime.targetProgress = p;
    });
    tl.to(veil, { opacity: 0, duration: reducedMotion ? 0.15 : 0.9, ease: "power2.out", delay: 0.15 });
    return;
  }
  scrollProxy.y = window.scrollY;
  gsap.to(scrollProxy, {
    y,
    duration: 2.1,
    ease: "power2.inOut",
    onUpdate: () => window.scrollTo({ top: scrollProxy.y, behavior: "instant" as ScrollBehavior }),
  });
}

export function travelToNav(id: string) {
  const item = navItems.find((n) => n.id === id || n.sceneId === id || n.hash === id);
  if (!item) return;
  travelTo(item.scrollTo);
  if (history.replaceState) history.replaceState(null, "", item.hash);
}

export function travelToRoom(index: number) {
  const item = navItems[index];
  if (item) travelToNav(item.id);
}
