# Beneath the Surface

Aquarium portfolio for Srivarshini U R. Next.js (static export), React Three Fiber, GLSL.

    npm install
    npm run dev      # http://localhost:3000
    npm run build    # static site in ./out, deployable to any static host

## Add your content
Edit `portfolioContent` in `src/spec.json`:

- `projects.items[]`: `summary`, `stack` (list), `repoUrl`, `demoUrl`
- `technologyStack.categories[].items`: list of technologies
- `contact.links[].url`: GitHub, LinkedIn, `mailto:` address, resume URL

Empty fields are hidden or shown as "coming soon".

## Layout
- `src/world.tsx` camera, scroll rail, tunnels
- `src/room.tsx` rooms, tanks, exhibits
- `src/creatures.tsx`, `src/geo.ts` marine life
- `src/env.tsx` water, caustics, light rays, particles
- `src/App.tsx` controls and panels, `src/Recruiter.tsx` plain view

## Differences from the specification
- Creatures and props are procedural stand-ins; no 3D model files yet.
- GSAP, Framer Motion and Howler are not used. Scrolling is damped in the render loop,
  panels use CSS, and the single ambient sound is synthesised with Web Audio.
- Some spec behaviour is not implemented: whale close-pass event and shadow, most creature
  state machines, tech icon orbit, level of detail, automatic quality tiers, jellyfish
  boundary checks, and the mobile swipe-between-exhibits camera.
- `src/spec.json` is read at runtime for content, layout, camera and paths. Not every
  value in it drives the code.
