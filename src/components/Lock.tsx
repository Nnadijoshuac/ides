"use client";

import { useEffect, useRef } from "react";

export type LockState = "idle" | "checking" | "blocked" | "exposed" | "ready";

const COLS = 64;
const ROWS = 34;
const RAMP = ".,-~:;=!*#$@";
const NOISE = "!<>-_\\/[]{}=+*^?#%&@$";

type Pt = { x: number; y: number; z: number; nx: number; ny: number; nz: number; shackle: boolean };

// Padlock built from surface points with normals, drawn the way donut.c draws its torus.
function build(): Pt[] {
  const pts: Pt[] = [];
  const add = (x: number, y: number, z: number, nx: number, ny: number, nz: number, shackle = false) => pts.push({ x, y, z, nx, ny, nz, shackle });
  const bx = 1.05, y0 = -1.35, y1 = 0, bz = 0.42, st = 0.028;
  const keyhole = (x: number, y: number) => Math.hypot(x, y + 0.5) < 0.17 || (Math.abs(x) < 0.07 && y < -0.5 && y > -0.98);
  for (let x = -bx; x <= bx; x += st)
    for (let y = y0; y <= y1; y += st) {
      if (!keyhole(x, y)) add(x, y, -bz, 0, 0, -1);
      add(x, y, bz, 0, 0, 1);
    }
  for (let z = -bz; z <= bz; z += st) {
    for (let y = y0; y <= y1; y += st) {
      add(-bx, y, z, -1, 0, 0);
      add(bx, y, z, 1, 0, 0);
    }
    for (let x = -bx; x <= bx; x += st) {
      add(x, y1, z, 0, 1, 0);
      add(x, y0, z, 0, -1, 0);
    }
  }
  // The inside of the keyhole, set back from the face so it reads as a hole.
  for (let x = -0.17; x <= 0.17; x += st / 2)
    for (let y = -1.0; y <= -0.33; y += st / 2) if (keyhole(x, y)) add(x, y, -bz + 0.2, 0, 0, 1);
  const R = 0.66, r = 0.15, cy = 0.35;
  const ring = (cx: number, cyy: number, czz: number, n1: [number, number, number], n2: [number, number, number]) => {
    for (let v = 0; v < Math.PI * 2; v += 0.22) {
      const c = Math.cos(v), s = Math.sin(v);
      const nx = c * n1[0] + s * n2[0], ny = c * n1[1] + s * n2[1], nz = c * n1[2] + s * n2[2];
      add(cx + r * nx, cyy + r * ny, czz + r * nz, nx, ny, nz, true);
    }
  };
  for (let t = 0; t <= Math.PI; t += 0.045) ring(R * Math.cos(t), cy + R * Math.sin(t), 0, [Math.cos(t), Math.sin(t), 0], [0, 0, 1]);
  for (let y = -0.05; y <= cy; y += 0.04) {
    ring(-R, y, 0, [1, 0, 0], [0, 0, 1]);
    ring(R, y, 0, [1, 0, 0], [0, 0, 1]);
  }
  return pts;
}

export function Lock({ state }: { state: LockState }) {
  const ref = useRef<HTMLPreElement>(null);
  const stateRef = useRef(state);
  stateRef.current = state;

  useEffect(() => {
    const pts = build();
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const light = (() => {
      const l = [-0.45, 0.75, -0.55];
      const m = Math.hypot(...l);
      return l.map((v) => v / m);
    })();
    let angle = -0.5, lift = 0, swing = 0, speed = 0.5, raf = 0, last = performance.now();
    const born = last;
    const chars = new Array<string>(COLS * ROWS);
    const zbuf = new Float32Array(COLS * ROWS);

    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const s = stateRef.current;
      const open = s === "blocked" ? 1 : s === "exposed" ? 0.35 : 0;
      const easeTo = (v: number, to: number, k: number) => v + (to - v) * Math.min(1, dt * k);
      lift = easeTo(lift, open > 0 ? 0.42 * Math.min(1, open * 2) : 0, 6);
      swing = easeTo(swing, s === "blocked" ? 2.3 : 0, lift > 0.35 ? 3 : 0.8);
      speed = easeTo(speed, s === "checking" ? 3.2 : s === "idle" ? 0.5 : 0.35, 3);
      if (!reduce) angle += speed * dt;

      chars.fill(" ");
      zbuf.fill(0);
      const ca = Math.cos(angle), sa = Math.sin(angle);
      const tilt = -0.28, ct = Math.cos(tilt), stt = Math.sin(tilt);
      const cs = Math.cos(swing), ss = Math.sin(swing), pivot = -0.66;
      for (const p of pts) {
        let { x, y, z, nx, ny, nz } = p;
        if (p.shackle) {
          y += lift;
          const dx = x - pivot;
          [x, z] = [pivot + dx * cs - z * ss, dx * ss + z * cs];
          [nx, nz] = [nx * cs - nz * ss, nx * ss + nz * cs];
        }
        y += 0.45;
        const x1 = x * ca - z * sa, z1 = x * sa + z * ca;
        const nx1 = nx * ca - nz * sa, nz1 = nx * sa + nz * ca;
        const y2 = y * ct - z1 * stt, z2 = y * stt + z1 * ct;
        const ny2 = ny * ct - nz1 * stt, nz2 = ny * stt + nz1 * ct;
        const ooz = 1 / (z2 + 5);
        const px = Math.round(COLS / 2 + x1 * ooz * 82);
        const py = Math.round(ROWS / 2 - y2 * ooz * 40);
        if (px < 0 || px >= COLS || py < 0 || py >= ROWS) continue;
        const i = py * COLS + px;
        if (ooz <= zbuf[i]) continue;
        zbuf[i] = ooz;
        const L = nx1 * light[0] + ny2 * light[1] + nz2 * light[2];
        chars[i] = L > 0 ? RAMP[Math.min(RAMP.length - 1, 1 + Math.floor(L * (RAMP.length - 1)))] : RAMP[0];
      }
      // Noise that settles into the lock on load, and flickers while a check runs.
      const settle = reduce ? 1 : Math.min(1, (now - born) / 1400);
      const flicker = s === "checking" ? 0.04 : 0;
      for (let i = 0; i < chars.length; i++) {
        const lit = chars[i] !== " ";
        if ((lit && Math.random() > settle) || (lit && Math.random() < flicker)) chars[i] = NOISE[(Math.random() * NOISE.length) | 0];
      }
      let out = "";
      for (let r = 0; r < ROWS; r++) out += chars.slice(r * COLS, r * COLS + COLS).join("") + "\n";
      if (ref.current) ref.current.textContent = out;
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, []);

  return <pre ref={ref} className={`lock lock-${state}`} aria-hidden="true" />;
}
