"use client";

import { useEffect, useState } from "react";
import { DEADLINE } from "@/lib/deadline.ts";

const pad = (n: number) => String(n).padStart(2, "0");

// A clock that ticks every second. Watching it move does more than any sentence about urgency.
export function Countdown() {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  const left = Math.max(0, DEADLINE - (now ?? DEADLINE - 97 * 86_400_000));
  const d = Math.floor(left / 86_400_000);
  const h = Math.floor((left / 3_600_000) % 24);
  const m = Math.floor((left / 60_000) % 60);
  const s = Math.floor((left / 1000) % 60);
  return (
    <span suppressHydrationWarning>
      <span className="r">
        {d}d {pad(h)}:{pad(m)}:{pad(s)}
      </span>{" "}
      until Chrome starts blocking
    </span>
  );
}
