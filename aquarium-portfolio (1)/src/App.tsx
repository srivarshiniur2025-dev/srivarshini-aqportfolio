'use client';
import { useEffect, useRef, useState } from 'react';
import { byId, content, modes, nav, scenes, spec } from './data';
import Recruiter from './Recruiter';
import { activate, scrollTo } from './room';
import { live, useStore } from './store';
import World from './world';

function useAmbience(on: boolean) {
  const ref = useRef<{ ctx: AudioContext; gain: GainNode } | null>(null);
  useEffect(() => {
    if (on && !ref.current) {
      const ctx = new AudioContext(), buf = ctx.createBuffer(1, ctx.sampleRate * 6, ctx.sampleRate), d = buf.getChannelData(0);
      let last = 0; for (let i = 0; i < d.length; i++) { last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02; d[i] = last * 3; }
      const src = ctx.createBufferSource(), lp = ctx.createBiquadFilter(), gain = ctx.createGain();
      src.buffer = buf; src.loop = true; lp.frequency.value = 420; gain.gain.value = 0; src.connect(lp).connect(gain).connect(ctx.destination); src.start();
      ref.current = { ctx, gain };
    }
    const a = ref.current; if (!a) return;
    if (on) a.ctx.resume(); a.gain.gain.setTargetAtTime(on ? 0.35 : 0, a.ctx.currentTime, 0.5);
  }, [on]);
  useEffect(() => () => { ref.current?.ctx.close(); ref.current = null; }, []);
}

function Panel() {
  const id = useStore((s) => s.selected), set = useStore((s) => s.set);
  const btn = useRef<HTMLButtonElement>(null);
  useEffect(() => { if (id) btn.current?.focus({ preventScroll: true }); }, [id]);
  if (!id) return null;
  const item = byId[id];
  const eyebrow = id.startsWith('exhibit.') ? `Exhibit 0${item.number}` : id.startsWith('do.') ? content.whatIDo.title : id.startsWith('tech.') ? content.technologyStack.title : 'Link';
  const items: string[] = item.items ?? item.stack ?? [];
  const pending = id.startsWith('exhibit.') ? !item.summary : id.startsWith('tech.') ? !items.length : id.startsWith('link.');
  return (
    <aside className="panel" role="dialog" aria-label={item.title ?? item.label} style={{ borderColor: item.accent }} key={id}>
      <button ref={btn} className="close" onClick={() => set({ selected: null })} aria-label="Close">×</button>
      <p className="eyebrow">{eyebrow}</p>
      <h2>{item.title ?? item.label}</h2>
      {item.summary && <p>{item.summary}</p>}
      {items.length > 0 && <ul>{items.map((x) => <li key={x}>{x}</li>)}</ul>}
      {item.repoUrl && <a href={item.repoUrl} target="_blank" rel="noopener">View code</a>}
      {item.demoUrl && <a href={item.demoUrl} target="_blank" rel="noopener">Live demo</a>}
      {pending && <p className="muted">{id.startsWith('link.') ? 'This link has not been added yet.' : 'Details coming soon.'}</p>}
    </aside>
  );
}

export default function App() {
  const s = useStore();
  const [webgl, setWebgl] = useState<boolean | null>(null);
  useAmbience(s.sound);
  useEffect(() => {
    const c = document.createElement('canvas'); setWebgl(!!c.getContext('webgl2'));
    const rm = matchMedia('(prefers-reduced-motion: reduce)');
    const resize = () => useStore.getState().set({ tier: innerWidth <= 767 ? 'mobile' : innerWidth <= 1199 ? 'tablet' : 'desktop', reduced: rm.matches });
    const scroll = () => {
      if (useStore.getState().recruiter) return;
      const p = scrollY / Math.max(1, document.documentElement.scrollHeight - innerHeight);
      if (Math.abs(p - live.scroll) > 0.02 && useStore.getState().selected) useStore.getState().set({ selected: null });
      live.scroll = p;
    };
    const move = (e: PointerEvent) => { live.pointer.x = (e.clientX / innerWidth) * 2 - 1; live.pointer.y = 1 - (e.clientY / innerHeight) * 2; live.pointerActive = e.pointerType === 'mouse'; };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') useStore.getState().set({ selected: null }); };
    resize(); scroll();
    if (new URLSearchParams(location.search).get('view') === 'recruiter') useStore.getState().set({ recruiter: true });
    addEventListener('resize', resize); addEventListener('scroll', scroll, { passive: true }); addEventListener('pointermove', move); addEventListener('keydown', key);
    return () => { removeEventListener('resize', resize); removeEventListener('scroll', scroll); removeEventListener('pointermove', move); removeEventListener('keydown', key); };
  }, []);

  if (s.recruiter || webgl === false) return (
    <div className="recruiter">
      {webgl !== false && <button onClick={() => { s.set({ recruiter: false, ready: false }); scrollTo(0); }}>← Back to the aquarium</button>}
      <Recruiter />
    </div>
  );
  if (webgl === null) return <div className="loader"><i /><p>{content.owner.name}</p></div>;

  const scene = scenes[s.room];
  const actions = scene.objects.filter((o: any) => /Cta$|^(link|do|tech|exhibit)\./.test(o.contentRef ?? '') && o.type !== 'console');
  const refs: string[] = [...new Set<string>(actions.map((o: any) => o.contentRef))];
  const label = (r: string) => r.endsWith('primaryCta') ? content.hero.primaryCta.label : r.endsWith('secondaryCta') ? content.hero.secondaryCta.label : byId[r].title ?? byId[r].label;

  return (
    <>
      <World />
      <div className="track" style={{ height: `${spec.scrollSystem.virtualHeightVh}vh` }} />
      {!s.ready && <div className="loader"><i /><p>{content.owner.name}</p></div>}
      <header className="top">
        <button className="brand" onClick={() => scrollTo(0)}>{content.owner.name}</button>
        <div>
          <button aria-pressed={s.sound} onClick={() => s.set({ sound: !s.sound })}>Sound {s.sound ? 'on' : 'off'}</button>
          <select aria-label="Atmosphere" value={s.mode} onChange={(e) => s.set({ mode: e.target.value })}>{modes.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}</select>
          <button aria-pressed={s.paused} onClick={() => s.set({ paused: !s.paused })}>{s.paused ? 'Resume' : 'Pause'} motion</button>
          <button onClick={() => { s.set({ recruiter: true, selected: null }); window.scrollTo(0, 0); }}>Recruiter view</button>
        </div>
      </header>
      <nav className="depth" aria-label="Rooms">{nav.map((n, i) => <button key={n.id} aria-current={s.room === i} onClick={() => scrollTo(n.scrollTo)}><span>{n.label}</span><b /></button>)}</nav>
      <div className={s.room === 0 || s.room === 5 ? 'actions quiet' : 'actions'}>{refs.map((r) => <button key={r} className={s.selected === r ? 'on' : ''} onClick={() => activate(r)}>{label(r)}</button>)}</div>
      <Panel />
      <div className="sr-only"><Recruiter /></div>
    </>
  );
}
