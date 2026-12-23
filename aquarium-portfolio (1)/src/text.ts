import * as THREE from 'three';
import { byId, content } from './data';
const SERIF = '"Cormorant Garamond", Georgia, serif';
const SANS = 'Montserrat, system-ui, sans-serif';
type Ctx = CanvasRenderingContext2D;
function wrap(c: Ctx, text: string, max: number) {
  const out: string[] = []; let line = '';
  for (const w of text.split(' ')) { const t = line ? line + ' ' + w : w; if (c.measureText(t).width > max && line) { out.push(line); line = w; } else line = t; }
  out.push(line); return out;
}
function write(c: Ctx, text: string, y: number, size: number, o: { font?: string; weight?: number; color?: string; space?: number; italic?: boolean; max?: number; glow?: number } = {}) {
  const W = c.canvas.width;
  c.font = `${o.italic ? 'italic ' : ''}${o.weight ?? 600} ${size}px ${o.font ?? SERIF}`;
  (c as any).letterSpacing = `${(o.space ?? 0) * size}px`;
  c.fillStyle = o.color ?? '#F4F1EA'; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.shadowColor = 'rgba(80,200,240,.75)'; c.shadowBlur = o.glow ?? 10;
  const lines = wrap(c, text, o.max ?? W * 0.92);
  lines.forEach((l, i) => c.fillText(l, W / 2 + ((o.space ?? 0) * size) / 2, y + i * size * 1.12, W * 0.96));
  return y + lines.length * size * 1.12;
}
function panel(c: Ctx, fill: string, stroke: string, r: number) {
  const { width: w, height: h } = c.canvas;
  c.beginPath(); c.roundRect(5, 5, w - 10, h - 10, r); c.fillStyle = fill; c.fill(); c.lineWidth = 4; c.strokeStyle = stroke; c.stroke();
}
/** Draws the text for a plaque. w/h are metres. */
export function textTexture(ref: string, w: number, h: number) {
  const ppm = ref === 'portfolioContent.hero' ? 140 : w < 1.5 ? 220 : 170;
  const cv = document.createElement('canvas'); cv.width = Math.round(w * ppm); cv.height = Math.round(h * ppm);
  const c = cv.getContext('2d')!; const W = cv.width, H = cv.height;
  const hero = content.hero, item = byId[ref];
  if (ref === 'portfolioContent.hero') {
    const g = c.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, W / 2);
    g.addColorStop(0, 'rgba(2,20,36,.55)'); g.addColorStop(1, 'rgba(2,20,36,0)'); c.fillStyle = g; c.fillRect(0, 0, W, H);
    write(c, hero.eyebrow.toUpperCase(), H * 0.07, H * 0.045, { font: SANS, weight: 500, space: 0.3 });
    write(c, content.owner.heroWordmark, H * 0.24, H * 0.17, { space: 0.42, glow: 24 });
    write(c, content.owner.roles.join('  ·  ').toUpperCase(), H * 0.39, H * 0.036, { font: SANS, weight: 500, space: 0.14, color: '#C4DCE8' });
    hero.statement.forEach((s: string, i: number) => write(c, s, H * (0.57 + i * 0.14), H * 0.115, { italic: true, weight: 500 }));
    write(c, hero.keywords.join('  '), H * 0.91, H * 0.037, { font: SANS, weight: 500, space: 0.14, color: '#C4DCE8' });
  } else if (ref.endsWith('Cta')) {
    const primary = ref.endsWith('primaryCta');
    panel(c, 'rgba(5,40,65,.75)', primary ? '#7FE6FF' : 'rgba(220,240,255,.6)', H / 2);
    write(c, (primary ? hero.primaryCta.label + '  →' : hero.secondaryCta.label).toUpperCase(), H / 2, H * 0.27, { font: SANS, space: 0.08 });
  } else if (ref === 'portfolioContent.about') {
    panel(c, 'rgba(20,80,125,.45)', 'rgba(170,230,255,.6)', 50);
    write(c, content.about.title.toUpperCase(), H * 0.38, H * 0.34, { space: 0.06 });
    write(c, content.about.subtitle, H * 0.74, H * 0.13, { weight: 500 });
  } else if (ref.startsWith('about.')) {
    panel(c, 'rgba(30,95,140,.32)', item.accent, 40);
    write(c, item.text, H * 0.17, W * 0.12, { max: W * 0.82 });
  } else if (ref.startsWith('exhibit.')) {
    panel(c, 'rgba(4,16,30,.92)', '#E8B978', 40);
    write(c, `EXHIBIT 0${item.number}`, H * 0.2, H * 0.13, { font: SANS, space: 0.14, color: '#FFD9A0' });
    c.font = `600 ${H * 0.21}px ${SERIF}`; const n = wrap(c, item.title, W * 0.9).length;
    write(c, item.title, H * (n > 1 ? 0.48 : 0.62), H * 0.21);
  } else if (ref.startsWith('do.') || ref.startsWith('tech.')) {
    panel(c, 'rgba(4,16,34,.82)', ref.startsWith('do.') ? '#E8B978' : item.accent, 36);
    const s = Math.min(H * 0.22, W * 0.135);
    c.font = `600 ${s}px ${SERIF}`; const n = wrap(c, item.title, W * 0.88).length;
    write(c, item.title, H / 2 - ((n - 1) * s * 1.12) / 2, s, { max: W * 0.88 });
  } else if (ref.startsWith('link.')) {
    panel(c, 'rgba(6,45,70,.8)', '#7FE6FF', 30);
    write(c, ({ GitHub: 'GH', LinkedIn: 'in', Email: '✉', Resume: 'CV' } as any)[item.label], H * 0.45, H * 0.36, { font: SANS, color: item.url ? '#F4F1EA' : '#8fb4c6' });
    write(c, item.label, H * 0.78, H * 0.14, { font: SANS, weight: 500, color: '#C4DCE8' });
  } else if (ref === 'portfolioContent.contact') {
    const k = content.contact;
    panel(c, 'rgba(3,22,40,.55)', 'rgba(170,230,255,.35)', 60);
    write(c, k.eyebrow.toUpperCase(), H * 0.11, H * 0.052, { font: SANS, space: 0.22 });
    write(c, k.headline, H * 0.29, H * 0.14);
    write(c, k.body, H * 0.48, H * 0.066, { weight: 500, max: W * 0.66, color: '#C4DCE8' });
    write(c, k.cta, H * 0.75, H * 0.095);
    write(c, k.credit, H * 0.91, H * 0.045, { weight: 500, color: '#C4DCE8' });
  } else if (ref === 'portfolioContent.projects') {
    write(c, content.projects.title.toUpperCase(), H * 0.4, H * 0.12, { space: 0.08 });
    write(c, content.projects.subtitle.toUpperCase(), H * 0.6, H * 0.045, { weight: 500, space: 0.06, max: W * 0.7 });
  } else {
    const t = ref.includes('whatIDo') ? content.whatIDo.title : content.technologyStack.title;
    write(c, t.toUpperCase(), H / 2, H * 0.55, { space: 0.1, glow: 24, max: Infinity });
  }
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8; return tex;
}
