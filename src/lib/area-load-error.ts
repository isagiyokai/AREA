export function isExpectedNoSessionError(error: unknown): boolean {
  return !!error && typeof error === "object" && "name" in error && error.name === "AuthSessionMissingError";
}

export function throwAreaLoadError(error: unknown, section: string): void {
  if (!error || isExpectedNoSessionError(error)) return;
  console.error("AREA data load failed:", section, error);
  throw new Error(`We couldn't load ${section}. Refresh to try again.`);
}
