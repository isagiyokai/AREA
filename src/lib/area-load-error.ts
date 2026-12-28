export function throwAreaLoadError(error: unknown, section: string): void {
  if (!error) return;
  console.error("AREA data load failed:", section, error);
  throw new Error(`We couldn't load ${section}. Refresh to try again.`);
}
