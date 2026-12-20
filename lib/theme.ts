import type { Category, ScheduleItem } from "./schedules/types";

export type PaletteScheme = "pink" | "blue";

export const categoryPalette = ["#6c9f91", "#82a99a", "#8ba7b7", "#a5b5aa", "#beb9a8", "#c8b39d", "#a9a7b5"];
export const pinkMemberPalette = ["#84a5d7", "#95a3da", "#a89fda", "#ba9fd5", "#cd9fcb", "#dba0c2", "#e5afc5"];

export function getPaletteScheme(): PaletteScheme {
  return document.documentElement.getAttribute("data-palette") === "blue" ? "blue" : "pink";
}

export function getServerPaletteScheme(): PaletteScheme {
  return "pink";
}

export function subscribeToPaletteScheme(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-palette"] });
  return () => observer.disconnect();
}

/* 各學院的螢光色（與 globals.css 的 --neon-1 … --neon-7 相同），
   直接寫在這裡，讓選色圓點和類別小點不依賴 CSS 也一定看得到顏色 */
export type House = "gryffindor" | "ravenclaw" | "hufflepuff" | "slytherin";

export const NEON_PALETTES: Record<House, string[]> = {
  gryffindor: ["#ffc83d", "#ff5a3c", "#ff4fa3", "#ff9a1f", "#fff36b", "#ff7cf2", "#6bf0ff"],
  ravenclaw: ["#4fd8ff", "#ffc77a", "#8a8dff", "#3dffe0", "#c68bff", "#a8f0ff", "#ff8fd0"],
  hufflepuff: ["#ffe14a", "#ffb03a", "#b8ff57", "#ff8a4c", "#fff6a8", "#7dffb3", "#ff9ec7"],
  slytherin: ["#3dff8a", "#dfe9ff", "#00ffc8", "#b0ff3a", "#7cefff", "#c7b5ff", "#fff27a"],
};

export function getHouse(): House {
  const root = document.documentElement;
  const dark = root.getAttribute("data-theme") === "dark";
  const blue = root.getAttribute("data-palette") === "blue";
  if (dark) return blue ? "slytherin" : "hufflepuff";
  return blue ? "ravenclaw" : "gryffindor";
}

export function getServerHouse(): House {
  return "gryffindor";
}

export function subscribeToHouse(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme", "data-palette"] });
  return () => observer.disconnect();
}

export function itemColor(item: ScheduleItem, categories: Category[], memberColors: Record<string, string> = {}) {
  if (item.masked) {
    const color = memberColors[item.ownerId ?? ""] ?? "#c2c0b7";
    return { color, softColor: `${color}33` };
  }
  if (item.group) return { color: "#dfc1bf", softColor: "#f8eff0" };
  return categories.find((category) => category.name === item.category) ?? {
    color: "#6bbd9f",
    softColor: "#eaf5ef",
  };
}

/* ---------- 螢光字色：每個學院 7 種亮色（定義在 globals.css 的 --neon-1 … --neon-7） ----------
   類別原本選的色票（categoryPalette 第 N 個）對應到目前學院的第 N 個螢光色，
   所以切換學院時同一類別會換成該學院的亮色，但不同類別仍保持不同顏色。 */
export const NEON_SLOTS = 7;

export function neonSlotForCategory(category: { name: string; color: string } | undefined, fallbackName: string) {
  const paletteIndex = category ? categoryPalette.indexOf(category.color.toLowerCase()) : -1;
  if (paletteIndex >= 0) return paletteIndex + 1;
  const seed = category?.name ?? fallbackName;
  let hash = 0;
  for (const char of seed) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return (hash % NEON_SLOTS) + 1;
}

export const NEON_GROUP: Record<House, string> = {
  gryffindor: "#ffd86b",
  ravenclaw: "#ffc77a",
  hufflepuff: "#ffe14a",
  slytherin: "#dfe9ff",
};
export const NEON_MUTED = "#b8ac8f";

/* 小組成員的螢光色：同樣跟學院配色協調，但刻意避開類別用的 7 種顏色 */
export const MEMBER_NEON_PALETTES: Record<House, string[]> = {
  gryffindor: ["#ff2e63", "#ffb3c6", "#e8ff4a", "#ff6b00", "#c792ff", "#ffe0a3", "#4dffc3"],
  ravenclaw: ["#2f7bff", "#e0e8ff", "#ff5a7a", "#5effa0", "#ffde59", "#e8ff5a", "#ff9f6b"],
  hufflepuff: ["#ff6f61", "#e6ff6b", "#4dd9ff", "#ff5ce1", "#c9a6ff", "#3d8bff", "#ff4d88"],
  slytherin: ["#39b8ff", "#a0ffd0", "#e2ff8a", "#ff6bd6", "#ffb84d", "#8f7bff", "#ff5c7a"],
};

// 成員存的是原本色票的色碼，依它在色票中的位置換成目前學院的成員螢光色
export function memberNeon(stored: string | undefined, house: House) {
  const palette = MEMBER_NEON_PALETTES[house];
  if (!stored) return palette[0];
  const value = stored.toLowerCase();
  let index = pinkMemberPalette.indexOf(value);
  if (index < 0) index = categoryPalette.indexOf(value);
  if (index < 0) {
    let hash = 0;
    for (const char of value) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
    index = hash % palette.length;
  }
  return palette[index % palette.length];
}

// 回傳實際的螢光色色碼（不依賴 CSS 變數）
export function neonColor(item: Pick<ScheduleItem, "category" | "group" | "masked">, categories: Category[], house: House) {
  if (item.masked) return NEON_MUTED;
  if (item.group) return NEON_GROUP[house];
  const category = categories.find((entry) => entry.name === item.category);
  return NEON_PALETTES[house][neonSlotForCategory(category, item.category) - 1];
}

// 行程卡片：iOS 風格的玻璃透明感（毛玻璃 + 淡淡類別色 + 上緣高光），不發光
export function neonCardStyle(neon: string) {
  return {
    ["--neon" as string]: neon,
    color: `color-mix(in srgb, ${neon} 72%, #fff)`,
    border: "1px solid rgba(255, 255, 255, 0.16)",
    borderTopColor: "rgba(255, 255, 255, 0.34)",
    borderRadius: 12,
    background: `linear-gradient(160deg, rgba(255, 255, 255, 0.16) 0%, ${neon}1f 38%, ${neon}0d 100%)`,
    backdropFilter: "blur(16px) saturate(170%)",
    WebkitBackdropFilter: "blur(16px) saturate(170%)",
    boxShadow: `inset 0 1px 0 rgba(255, 255, 255, 0.28), inset 0 -1px 0 rgba(255, 255, 255, 0.05), inset 3px 0 0 ${neon}cc, 0 8px 24px rgba(0, 0, 0, 0.35)`,
    textShadow: "0 1px 2px rgba(0, 0, 0, 0.45)",
    filter: "none",
  };
}
