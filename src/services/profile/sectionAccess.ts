// Pure decision rules for which profile sections a visitor sees. The server
// decides access (can_view_profile_section); the page only displays the result.
export type SectionAccessMap = Record<string, boolean>;

export interface SectionAccessResult {
  section: string;
  allowed: unknown;
  failed: boolean;
}

/** A failed or non-true answer hides the section: never fall back to public. */
export function resolveSectionAccess(results: SectionAccessResult[]): SectionAccessMap {
  const map: SectionAccessMap = {};
  for (const result of results) map[result.section] = !result.failed && result.allowed === true;
  return map;
}

/** Owners always see their own sections; visitors see only what the server allowed. */
export function isSectionShown(
  viewingOwnProfile: boolean,
  access: SectionAccessMap | undefined,
  section: string,
): boolean {
  if (viewingOwnProfile) return true;
  if (!access) return false;
  return access[section] === true;
}
