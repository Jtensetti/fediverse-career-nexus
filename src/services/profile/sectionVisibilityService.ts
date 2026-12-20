import { supabase } from "@/lib/supabase";
import { resolveSectionAccess, type SectionAccessMap } from "./sectionAccess";

export type SectionVisibility = 'everyone' | 'logged_in' | 'connections';

export const PROFILE_SECTIONS = [
  'experience', 'education', 'skills', 'articles', 'activity', 'connections'
] as const;

export type ProfileSection = typeof PROFILE_SECTIONS[number];

export interface SectionVisibilityMap {
  [section: string]: SectionVisibility;
}

const DEFAULT_VISIBILITY: SectionVisibility = 'everyone';

export async function getSectionVisibility(userId: string): Promise<SectionVisibilityMap> {
  const { data, error } = await supabase
    .from('profile_section_visibility')
    .select('section, visibility')
    .eq('user_id', userId);

  if (error) {
    console.error('Error fetching section visibility:', error);
    return {};
  }

  const map: SectionVisibilityMap = {};
  for (const row of data || []) {
    map[row.section] = row.visibility as SectionVisibility;
  }
  return map;
}

/**
 * Asks the server which sections the current visitor may see on someone
 * else's profile. Visitors never read the owner's privacy choices themselves.
 */
export async function getSectionAccess(userId: string): Promise<SectionAccessMap> {
  const results = await Promise.all(PROFILE_SECTIONS.map(async (section) => {
    try {
      const { data, error } = await supabase.rpc('can_view_profile_section', {
        owner_id: userId,
        section_name: section,
      });
      return { section, allowed: data, failed: !!error };
    } catch {
      return { section, allowed: false, failed: true };
    }
  }));
  return resolveSectionAccess(results);
}

export async function updateSectionVisibility(
  section: ProfileSection,
  visibility: SectionVisibility
): Promise<boolean> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return false;

  const { error } = await supabase
    .from('profile_section_visibility')
    .upsert(
      { user_id: user.id, section, visibility, updated_at: new Date().toISOString() },
      { onConflict: 'user_id,section' }
    );

  if (error) {
    console.error('Error updating section visibility:', error);
    return false;
  }
  return true;
}

export function canViewSection(
  sectionVisibility: SectionVisibility | undefined,
  isAuthenticated: boolean,
  isConnected: boolean
): boolean {
  const visibility = sectionVisibility || DEFAULT_VISIBILITY;
  
  switch (visibility) {
    case 'everyone':
      return true;
    case 'logged_in':
      return isAuthenticated;
    case 'connections':
      return isConnected;
    default:
      return true;
  }
}
