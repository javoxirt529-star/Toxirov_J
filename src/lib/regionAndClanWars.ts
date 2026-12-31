import { supabase, configured } from './supabase';
import { getCountryByCode } from './centralAsia';
import type { Profile } from '../App';

/* =========================================================
 * #3  WEEKLY CLAN WARS
 * ========================================================= */
export interface ClanWarRow {
  clan_id: string;
  name: string;
  avatar_url?: string | null;
  members_count: number;
  weekly_pushups: number;
  total_xp: number;
  is_mine?: boolean;
}

/* =========================================================
 * #4  CENTRAL ASIA CITY & COUNTRY WARS
 * ========================================================= */
export interface RegionWarRow {
  key: string;
  country_code: string;
  country_flag: string;
  country_name: string;
  city?: string | null;
  players_count: number;
  total_pushups: number;
  total_xp: number;
  is_mine?: boolean;
}

const DEMO_CLAN_WARS: ClanWarRow[] = [
  { clan_id: 'c1', name: 'Temir Qo‘shin', members_count: 10, weekly_pushups: 4280, total_xp: 28400 },
  { clan_id: 'c2', name: 'Olovli Bo‘rilar', members_count: 8, weekly_pushups: 3610, total_xp: 24100 },
  { clan_id: 'c3', name: 'Samarqand Titanlari', members_count: 9, weekly_pushups: 3190, total_xp: 21500 },
  { clan_id: 'c4', name: 'Almati Qalqoni', members_count: 6, weekly_pushups: 2440, total_xp: 16200 },
  { clan_id: 'c5', name: 'Tog‘ Burgutlari', members_count: 4, weekly_pushups: 1520, total_xp: 10400 }
];

const DEMO_PLAYERS_REGION: { country: string; city: string; players: number; pushups: number; xp: number }[] = [
  { country: 'UZ', city: 'Toshkent', players: 38, pushups: 18420, xp: 124500 },
  { country: 'KZ', city: 'Almati', players: 24, pushups: 12650, xp: 84200 },
  { country: 'UZ', city: 'Samarqand', players: 21, pushups: 10940, xp: 71800 },
  { country: 'KG', city: 'Bishkek', players: 16, pushups: 8320, xp: 55100 },
  { country: 'TJ', city: 'Dushanbe', players: 13, pushups: 6810, xp: 45400 },
  { country: 'UZ', city: 'Buxoro', players: 11, pushups: 5640, xp: 37200 },
  { country: 'KZ', city: 'Ostona', players: 12, pushups: 6180, xp: 41600 },
  { country: 'TM', city: 'Ashxobod', players: 8, pushups: 3920, xp: 26300 },
  { country: 'AF', city: 'Qobul', players: 6, pushups: 2740, xp: 18100 }
];

export async function fetchClanWars(myClanId?: string | null): Promise<ClanWarRow[]> {
  if (!configured) {
    return DEMO_CLAN_WARS.map((c) => ({ ...c, is_mine: Boolean(myClanId && c.clan_id === myClanId) }));
  }

  try {
    const { data, error } = await supabase.rpc('get_clan_wars_leaderboard');
    if (error || !Array.isArray(data)) {
      return DEMO_CLAN_WARS.map((c) => ({ ...c, is_mine: Boolean(myClanId && c.clan_id === myClanId) }));
    }
    return (data as ClanWarRow[]).map((r) => ({
      ...r,
      members_count: Number(r.members_count) || 0,
      weekly_pushups: Number(r.weekly_pushups) || 0,
      total_xp: Number(r.total_xp) || 0,
      is_mine: Boolean(myClanId && r.clan_id === myClanId)
    }));
  } catch {
    return DEMO_CLAN_WARS.map((c) => ({ ...c, is_mine: Boolean(myClanId && c.clan_id === myClanId) }));
  }
}

export async function fetchRegionWars(
  mode: 'city' | 'country',
  profile: Profile,
  lang: 'uz' | 'ru' | 'en'
): Promise<RegionWarRow[]> {
  const buildFromDemo = (): RegionWarRow[] => {
    const myCountry = profile.country || 'UZ';
    const myCity = profile.city || 'Toshkent';

    if (mode === 'country') {
      const map = new Map<string, RegionWarRow>();
      for (const item of DEMO_PLAYERS_REGION) {
        const meta = getCountryByCode(item.country);
        const existing = map.get(item.country);
        if (existing) {
          existing.players_count += item.players;
          existing.total_pushups += item.pushups;
          existing.total_xp += item.xp;
        } else {
          map.set(item.country, {
            key: item.country,
            country_code: item.country,
            country_flag: meta?.flag ?? '🏳️',
            country_name: meta?.names[lang] ?? item.country,
            players_count: item.players,
            total_pushups: item.pushups,
            total_xp: item.xp,
            is_mine: item.country === myCountry
          });
        }
      }
      const myRow = map.get(myCountry);
      if (myRow) {
        myRow.total_pushups += profile.pushups;
        myRow.total_xp += profile.xp;
      }
      return Array.from(map.values()).sort((a, b) => b.total_pushups - a.total_pushups);
    }

    return DEMO_PLAYERS_REGION.map((item) => {
      const meta = getCountryByCode(item.country);
      const isMine = item.country === myCountry && item.city.toLowerCase() === myCity.toLowerCase();
      return {
        key: `${item.country}:${item.city}`,
        country_code: item.country,
        country_flag: meta?.flag ?? '🏳️',
        country_name: meta?.names[lang] ?? item.country,
        city: item.city,
        players_count: item.players,
        total_pushups: item.pushups + (isMine ? profile.pushups : 0),
        total_xp: item.xp + (isMine ? profile.xp : 0),
        is_mine: isMine
      };
    }).sort((a, b) => b.total_pushups - a.total_pushups);
  };

  if (!configured) return buildFromDemo();

  try {
    const { data, error } = await supabase.rpc('get_region_wars_leaderboard', { p_mode: mode });
    if (error || !Array.isArray(data) || data.length === 0) {
      return buildFromDemo();
    }
    return (data as {
      country_code: string;
      city?: string | null;
      players_count: number;
      total_pushups: number;
      total_xp: number;
    }[]).map((r) => {
      const meta = getCountryByCode(r.country_code);
      const isMine =
        mode === 'country'
          ? r.country_code === profile.country
          : r.country_code === profile.country && (r.city ?? '').toLowerCase() === (profile.city ?? '').toLowerCase();
      return {
        key: mode === 'country' ? r.country_code : `${r.country_code}:${r.city ?? ''}`,
        country_code: r.country_code,
        country_flag: meta?.flag ?? '🏳️',
        country_name: meta?.names[lang] ?? r.country_code,
        city: r.city ?? null,
        players_count: Number(r.players_count) || 0,
        total_pushups: Number(r.total_pushups) || 0,
        total_xp: Number(r.total_xp) || 0,
        is_mine: isMine
      };
    });
  } catch {
    return buildFromDemo();
  }
}
