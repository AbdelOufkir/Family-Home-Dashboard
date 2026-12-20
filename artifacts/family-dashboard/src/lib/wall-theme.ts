export const wallThemeKey = "sakina-wall-theme";
export type WallTheme = "system" | "light" | "dark";

export function readWallTheme(): WallTheme {
  try {
    const saved = localStorage.getItem(wallThemeKey);
    if (saved === "light" || saved === "dark") return saved;
  } catch { /* Kiosks may disable storage. */ }
  return "system";
}

export function followWallTheme(mode: WallTheme, media: MediaQueryList, root: HTMLElement) {
  const previousDark = root.classList.contains("dark");
  const previousScheme = root.style.colorScheme;
  const apply = () => {
    const dark = mode === "system" ? media.matches : mode === "dark";
    root.classList.toggle("dark", dark);
    root.style.colorScheme = dark ? "dark" : "light";
  };
  apply();
  if (mode === "system") media.addEventListener("change", apply);
  return () => {
    media.removeEventListener("change", apply);
    root.classList.toggle("dark", previousDark);
    root.style.colorScheme = previousScheme;
  };
}
