// Visual QA: drives headless Chrome over CDP, scrolls to chambers and saves screenshots + console errors.
// usage: node scripts/shoot.mjs [url] [progress,progress,...] [outDir] [extraJsPerShot]
import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const url = process.argv[2] ?? "http://localhost:3100/";
const points = (process.argv[3] ?? "0.06").split(",").map(Number);
const out = process.argv[4] ?? "shots";
const extra = process.argv[5] ?? "";
const W = 1440;
const H = 900;
mkdirSync(out, { recursive: true });

const chrome = "C:/Program Files/Google/Chrome/Application/chrome.exe";
const port = 9333;
const proc = spawn(chrome, [
  "--headless=new",
  `--remote-debugging-port=${port}`,
  `--window-size=${W},${H}`,
  "--enable-gpu",
  "--use-angle=d3d11",
  "--ignore-gpu-blocklist",
  "--enable-unsafe-swiftshader",
  "--autoplay-policy=no-user-gesture-required",
  `--user-data-dir=${join(process.env.TEMP ?? ".", "aq-shoot-profile")}`,
  "about:blank",
]);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ws;
for (let i = 0; i < 40; i++) {
  try {
    const list = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
    const page = list.find((t) => t.type === "page");
    if (page) {
      ws = new WebSocket(page.webSocketDebuggerUrl);
      break;
    }
  } catch {}
  await sleep(250);
}
await new Promise((r) => ws.addEventListener("open", r));
let id = 0;
const pending = new Map();
const logs = [];
ws.addEventListener("message", (ev) => {
  const msg = JSON.parse(ev.data);
  if (msg.id && pending.has(msg.id)) {
    pending.get(msg.id)(msg);
    pending.delete(msg.id);
  } else if (msg.method === "Runtime.consoleAPICalled" && ["error", "warning"].includes(msg.params.type)) {
    logs.push(`${msg.params.type}: ${msg.params.args.map((a) => a.value ?? a.description ?? "").join(" ").slice(0, 1200)}`);
  } else if (msg.method === "Runtime.exceptionThrown") {
    logs.push(`exception: ${msg.params.exceptionDetails.exception?.description ?? msg.params.exceptionDetails.text}`.slice(0, 1200));
  }
});
const send = (method, params = {}) =>
  new Promise((r) => {
    const i = ++id;
    pending.set(i, r);
    ws.send(JSON.stringify({ id: i, method, params }));
  });
const evaluate = async (expression) => (await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true })).result?.result?.value;

await send("Runtime.enable");
await send("Page.enable");
await send("Emulation.setDeviceMetricsOverride", { width: W, height: H, deviceScaleFactor: 1, mobile: false });
await send("Page.navigate", { url });
for (let i = 0; i < 120; i++) {
  await sleep(500);
  if (await evaluate(`!document.querySelector('.loader') && !!document.querySelector('canvas')`)) break;
}
await sleep(4000);
const info = await evaluate(
  `(() => { const c = document.querySelector('canvas'); const gl = c && (c.getContext('webgl2')); const dbg = gl && gl.getExtension('WEBGL_debug_renderer_info'); return JSON.stringify({ canvas: !!c, renderer: dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : null, loader: !!document.querySelector('.loader') }); })()`,
);
console.log("info", info);

for (const p of points) {
  await evaluate(`(() => { const H = document.documentElement.scrollHeight - innerHeight; scrollTo(0, ${p} * H); })()`);
  await sleep(p === points[0] ? 3000 : 7000);
  if (extra) {
    await evaluate(extra);
    await sleep(4000);
  }
  const fps = await evaluate(`new Promise(r => { let n = 0; const t0 = performance.now(); const f = () => { n++; if (performance.now() - t0 < 1000) requestAnimationFrame(f); else r(n); }; requestAnimationFrame(f); })`);
  const shot = await send("Page.captureScreenshot", { format: "png" });
  const file = join(out, `p${String(p).replace(".", "_")}.png`);
  writeFileSync(file, Buffer.from(shot.result.data, "base64"));
  console.log("saved", file, "fps", fps);
}
console.log("LOGS", JSON.stringify(logs.slice(0, 40), null, 1));
ws.close();
proc.kill();
process.exit(0);
