import { hasRecordId } from "@/lib/records";
import { supabase } from "@/lib/supabase";
import { profileSearchFilter } from "@/lib/searchQuery";

export interface AdvancedSearchFilters {
  query?: string;
  location?: string;
  company?: string;
  institution?: string;
  homeInstance?: string;
}

export interface AdvancedProfileResult {
  id: string;
  username: string | null;
  fullname: string | null;
  headline: string | null;
  avatar_url: string | null;
  location: string | null;
  home_instance: string | null;
}

export const advancedSearchService = {
  async searchPeople(filters: AdvancedSearchFilters, limit = 50): Promise<AdvancedProfileResult[]> {
    let query = supabase
      .from('public_profiles')
      .select('id, username, fullname, headline, avatar_url, location, home_instance')
      .limit(limit);
    
    if (filters.query && filters.query.trim()) {
      const filter = profileSearchFilter(filters.query);
      if (!filter) return [];
      query = query.or(filter);
    }
    
    if (filters.location && filters.location.trim()) {
      query = query.ilike('location', `%${filters.location.trim()}%`);
    }
    
    if (filters.homeInstance && filters.homeInstance.trim() && filters.homeInstance.trim() !== 'all') {
      const instance = filters.homeInstance.trim().replace('@', '');
      if (instance.toLowerCase() === 'local') {
        query = query.is('home_instance', null);
      } else {
        query = query.ilike('home_instance', `%${instance}%`);
      }
    }

    // Apply CV filters in addition to name, location and instance, not instead.
    if (filters.company?.trim()) {
      const { data, error } = await supabase.from('public_experiences').select('user_id')
        .ilike('company', `%${filters.company.trim()}%`);
      if (error) throw new Error('Company search failed');
      const userIds = [...new Set((data || []).map(row => row.user_id))];
      if (!userIds.length) return [];
      query = query.in('id', userIds);
    }
    if (filters.institution?.trim()) {
      const { data, error } = await supabase.from('public_education').select('user_id')
        .ilike('institution', `%${filters.institution.trim()}%`);
      if (error) throw new Error('Education search failed');
      const userIds = [...new Set((data || []).map(row => row.user_id))];
      if (!userIds.length) return [];
      query = query.in('id', userIds);
    }
    
    const { data, error } = await query;
    
    if (error) {
      throw new Error('Profile search failed');
    }
    
    return (data || []).filter(hasRecordId);
  },

  async getFilterOptions() {
    // Get unique locations
    const { data: locations } = await supabase
      .from('public_profiles')
      .select('location')
      .not('location', 'is', null)
      .limit(100);
    
    // Get unique instances
    const { data: instances } = await supabase
      .from('public_profiles')
      .select('home_instance')
      .not('home_instance', 'is', null)
      .limit(50);
    
    const uniqueLocations = [...new Set(locations?.map(l => l.location).filter(Boolean) || [])];
    const uniqueInstances = [...new Set(instances?.map(i => i.home_instance).filter(Boolean) || [])];
    
    return {
      locations: uniqueLocations as string[],
      instances: ['local', ...uniqueInstances] as string[],
    };
  },
};
