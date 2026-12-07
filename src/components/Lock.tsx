"use client";

import { useEffect, useRef } from "react";

export type LockState = "idle" | "checking" | "blocked" | "exposed" | "ready";

const COLS = 76;
const ROWS = 42;
// Each character cell is about 0.6 wide by 1.1 tall, so x steps are shorter than y steps.
const CELL_X = 0.6;
const CELL_Y = 1.1;
const RAMP = " .,:-=+*#%@";
const NOISE = "!<>-_\\/[]{}=+*^?#%&@$";

type V = [number, number, number];

const sdRoundBox = (x: number, y: number, z: number, bx: number, by: number, bz: number, r: number) => {
  const qx = Math.abs(x) - bx + r, qy = Math.abs(y) - by + r, qz = Math.abs(z) - bz + r;
  const ox = Math.max(qx, 0), oy = Math.max(qy, 0), oz = Math.max(qz, 0);
  return Math.hypot(ox, oy, oz) + Math.min(Math.max(qx, qy, qz), 0) - r;
};

// The padlock as a signed distance field: a rounded body with a keyhole, and a shackle that can lift and swing.
function makeScene() {
  let lift = 0, cs = 1, ss = 0;
  const R = 0.62, r = 0.13, cy = 0.28, pivot = -R;
  const scene = (x: number, y: number, z: number) => {
    let body = sdRoundBox(x, y + 0.62, z, 1.0, 0.62, 0.4, 0.14);
    // Keyhole: a round hole and a slot, cut into the front face only.
    const hole = Math.min(Math.hypot(x, y + 0.48) - 0.15, sdRoundBox(x, y + 0.78, z, 0.055, 0.28, 1, 0.01));
    const front = Math.max(hole, -(z + 0.22));
    body = Math.max(body, -front);
    // Shackle, moved into its own frame.
    const sy = y - lift;
    const dx = x - pivot;
    const sx = pivot + dx * cs + z * ss;
    const sz = -dx * ss + z * cs;
    let shackle: number;
    if (sy >= cy) {
      const q = Math.hypot(sx, sy - cy) - R;
      shackle = Math.hypot(q, sz) - r;
    } else {
      const lx = Math.abs(sx) - R;
      const below = Math.max(-0.35 - sy, 0);
      shackle = Math.hypot(lx, below, sz) - r;
    }
    return Math.min(body, shackle);
  };
  return {
    scene,
    set(l: number, swing: number) {
      lift = l;
      cs = Math.cos(swing);
      ss = Math.sin(swing);
    },
  };
}

export function Lock({ state }: { state: LockState }) {
  const ref = useRef<HTMLPreElement>(null);
  const stateRef = useRef(state);
  stateRef.current = state;

  useEffect(() => {
    const { scene, set } = makeScene();
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let angle = -0.55, lift = 0, swing = 0, speed = 0.5, raf = 0, last = performance.now();
    const born = last;
    const out = new Array<string>(ROWS);
    const light: V = (() => {
      const l: V = [-0.55, 0.7, -0.6];
      const m = Math.hypot(...l);
      return [l[0] / m, l[1] / m, l[2] / m];
    })();
    const hx0 = light[0], hy0 = light[1], hz0 = light[2] - 1;
    const hm = Math.hypot(hx0, hy0, hz0);

    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const s = stateRef.current;
      const ease = (v: number, to: number, k: number) => v + (to - v) * Math.min(1, dt * k);
      lift = ease(lift, s === "blocked" ? 0.5 : s === "exposed" ? 0.16 : 0, 5);
      swing = ease(swing, s === "blocked" && lift > 0.38 ? 2.2 : 0, 3);
      speed = ease(speed, s === "checking" ? 3.4 : s === "idle" ? 0.55 : 0.3, 3);
      if (!reduce) angle += speed * dt;
      set(lift, swing);

      const ca = Math.cos(angle), sa = Math.sin(angle);
      const tilt = 0.32, ct = Math.cos(tilt), st = Math.sin(tilt);
      const settle = reduce ? 1 : Math.min(1, (now - born) / 1500);
      const flicker = s === "checking" ? 0.05 : 0;
      const oy = 0.05, oz = -6;
      const scale = 3.1 / ROWS;

      for (let row = 0; row < ROWS; row++) {
        let line = "";
        for (let col = 0; col < COLS; col++) {
          const u = (col - COLS / 2 + 0.5) * CELL_X * scale;
          const v = -(row - ROWS / 2 + 0.5) * CELL_Y * scale;
          let dx = u, dy = v, dz = 4.4;
          const m = Math.hypot(dx, dy, dz);
          dx /= m; dy /= m; dz /= m;
          let t = 3.4, hit = false, px = 0, py = 0, pz = 0;
          for (let i = 0; i < 56 && t < 9; i++) {
            const wx = dx * t, wy = oy + dy * t, wz = oz + dz * t;
            // World to object: undo the tilt, then the spin.
            const y1 = wy * ct - wz * st, z1 = wy * st + wz * ct;
            px = wx * ca + z1 * sa; py = y1; pz = -wx * sa + z1 * ca;
            const d = scene(px, py, pz);
            if (d < 0.004) { hit = true; break; }
            t += d;
          }
          if (!hit) { line += " "; continue; }
          const e = 0.003;
          const nx = scene(px + e, py, pz) - scene(px - e, py, pz);
          const ny = scene(px, py + e, pz) - scene(px, py - e, pz);
          const nz = scene(px, py, pz + e) - scene(px, py, pz - e);
          const nm = Math.hypot(nx, ny, nz) || 1;
          const ax = nx / nm, ay = ny / nm, az = nz / nm;
          const x1 = ax * ca - az * sa, z1 = ax * sa + az * ca;
          const wx = x1, wy = ay * ct + z1 * st, wz = -ay * st + z1 * ct;
          const diff = Math.max(0, wx * light[0] + wy * light[1] + wz * light[2]);
          // A little specular so the curves of the shackle catch the light.
          const spec = Math.pow(Math.max(0, (wx * hx0 + wy * hy0 + wz * hz0) / hm), 24);
          const lum = Math.min(1, 0.08 + diff * 0.78 + spec * 0.5);
          let ch = RAMP[Math.max(1, Math.min(RAMP.length - 1, Math.round(lum * (RAMP.length - 1))))];
          if (Math.random() > settle || Math.random() < flicker) ch = NOISE[(Math.random() * NOISE.length) | 0];
          line += ch;
        }
        out[row] = line;
      }
      if (ref.current) ref.current.textContent = out.join("\n");
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, []);

  return <pre ref={ref} className={`lock lock-${state}`} aria-hidden="true" />;
}
