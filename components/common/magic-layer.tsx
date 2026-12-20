"use client";

import { useEffect, useRef } from "react";
import { NEON_SLOTS } from "@/lib/theme";

/* ---------- 魔法特效層：背景漂浮光點、旋轉魔法陣、點擊火花、魔杖游標光點 ---------- */
const MAGIC_MOTES = Array.from({ length: 22 }, (_, index) => ({
  left: (index * 37 + 11) % 100,
  delay: -((index * 1.7) % 18),
  duration: 14 + ((index * 5) % 12),
  size: 2 + ((index * 3) % 4),
  slot: (index % NEON_SLOTS) + 1,
  sway: ((index * 13) % 40) - 20,
}));

export function MagicLayer() {
  const layerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const layer = layerRef.current;
    if (!layer) return;
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduceMotion) return;
    const finePointer = window.matchMedia("(pointer: fine)").matches;

    const spawn = (className: string, x: number, y: number, style: Record<string, string>, lifetime: number) => {
      const node = document.createElement("span");
      node.className = className;
      node.style.left = `${x}px`;
      node.style.top = `${y}px`;
      Object.entries(style).forEach(([key, value]) => node.style.setProperty(key, value));
      layer.appendChild(node);
      window.setTimeout(() => node.remove(), lifetime);
    };

    const onPointerDown = (event: PointerEvent) => {
      const { clientX: x, clientY: y } = event;
      const target = event.target instanceof Element ? event.target : null;
      // 點到行程卡片時，用那張卡片的螢光色施法
      const card = target?.closest<HTMLElement>(".event-card, .month-event, .upcoming-item");
      const color = card ? getComputedStyle(card).getPropertyValue("--neon").trim() : "";
      const tint = color || "var(--neon-1)";
      spawn("magic-ring", x, y, { "--spark": tint }, 700);
      spawn("magic-ring magic-ring-late", x, y, { "--spark": tint }, 900);
      const count = 12;
      for (let index = 0; index < count; index += 1) {
        const angle = (Math.PI * 2 * index) / count + Math.random() * 0.4;
        const distance = 34 + Math.random() * 46;
        spawn("magic-spark", x, y, {
          "--dx": `${Math.cos(angle) * distance}px`,
          "--dy": `${Math.sin(angle) * distance}px`,
          "--spark": index % 3 === 0 ? "var(--neon-1)" : tint,
        }, 800);
      }
      if (card) {
        card.classList.remove("is-casting");
        void card.offsetWidth;
        card.classList.add("is-casting");
        window.setTimeout(() => card.classList.remove("is-casting"), 650);
      }
    };

    let lastTrail = 0;
    const onPointerMove = (event: PointerEvent) => {
      const now = performance.now();
      if (now - lastTrail < 45) return;
      lastTrail = now;
      spawn("magic-trail", event.clientX, event.clientY, {
        "--spark": `var(--neon-${(Math.floor(now / 90) % NEON_SLOTS) + 1})`,
        "--drift": `${(Math.random() - 0.5) * 18}px`,
      }, 900);
    };

    window.addEventListener("pointerdown", onPointerDown);
    if (finePointer) window.addEventListener("pointermove", onPointerMove);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("pointermove", onPointerMove);
    };
  }, []);

  return (
    <>
    <div className="magic-fx" ref={layerRef} aria-hidden="true" />
    <div className="magic-backdrop" aria-hidden="true">
      <svg className="magic-circle" viewBox="0 0 400 400">
        <circle cx="200" cy="200" r="190" />
        <circle cx="200" cy="200" r="172" strokeDasharray="2 9" />
        <circle cx="200" cy="200" r="120" />
        <polygon points="200,30 347,285 53,285" />
        <polygon points="200,370 53,115 347,115" />
        <circle cx="200" cy="200" r="58" strokeDasharray="14 6" />
        <text>
          <textPath href="#magic-rune-path" startOffset="0">
            ᚠ ᚢ ᚦ ᚨ ᚱ ᚲ ᚷ ᚹ ᚺ ᚾ ᛁ ᛃ ᛇ ᛈ ᛉ ᛊ ᛏ ᛒ ᛖ ᛗ ᛚ ᛜ ᛞ ᛟ ✦ ᚠ ᚢ ᚦ ᚨ ᚱ ᚲ ᚷ ᚹ ᚺ ᚾ ᛁ ᛃ ᛇ ᛈ ✦
          </textPath>
        </text>
        <defs>
          <path id="magic-rune-path" d="M200,19 a181,181 0 1,1 -0.1,0" />
        </defs>
      </svg>
      {MAGIC_MOTES.map((mote, index) => (
        <span
          key={index}
          className="magic-mote"
          style={{
            left: `${mote.left}%`,
            width: mote.size,
            height: mote.size,
            animationDelay: `${mote.delay}s`,
            animationDuration: `${mote.duration}s`,
            ["--spark" as string]: `var(--neon-${mote.slot})`,
            ["--sway" as string]: `${mote.sway}px`,
          }}
        />
      ))}
    </div>
    </>
  );
}
