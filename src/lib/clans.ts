import { supabase, configured } from './supabase';

export const MIN_CLAN_MEMBERS = 2;
export const MAX_CLAN_MEMBERS = 10;
export const CLANS_STORAGE_KEY = 'pl_clans_v1';
export const CLANS_CHANGED_EVENT = 'pl_clans_changed';

export interface ClanMember {
  userId: string;
  fullName: string;
  username: string;
  avatarId?: string | null;
  role: 'leader' | 'member';
  xp: number;
  totalPushups: number;
  level: number;
  city?: string | null;
  country?: string | null;
  joinedAt: string;
}

export interface Clan {
  id: string;
  code: string;
  name: string;
  description: string;
  avatarDataUrl: string | null;
  leaderId: string;
  members: ClanMember[];
  createdAt: string;
}

export function isClanActive(clan: Pick<Clan, 'members'>): boolean {
  return clan.members.length >= MIN_CLAN_MEMBERS;
}

export function isClanFull(clan: Pick<Clan, 'members'>): boolean {
  return clan.members.length >= MAX_CLAN_MEMBERS;
}

export function getClanTotals(clan: Clan): { totalXp: number; totalPushups: number } {
  let totalXp = 0;
  let totalPushups = 0;
  for (const m of clan.members) {
    totalXp += m.xp;
    totalPushups += m.totalPushups;
  }
  return { totalXp, totalPushups };
}

function makeClanCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 6; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

function seedClans(): Clan[] {
  const now = new Date().toISOString();
  return [
    {
      id: 'clan_toshkent_temir',
      code: 'TEMIR7',
      name: 'Temir Qo‘llar',
      description: 'Har kuni 100+ push-up va haftalik Raid jamoasi.',
      avatarDataUrl: null,
      leaderId: 'seed_azamat',
      createdAt: now,
      members: [
        { userId: 'seed_azamat', fullName: 'Azamat Q.', username: 'azamat_q', role: 'leader', xp: 9400, totalPushups: 1420, level: 18, city: 'Toshkent', country: 'UZ', joinedAt: now },
        { userId: 'seed_sardor', fullName: 'Sardor M.', username: 'sardor_m', role: 'member', xp: 7100, totalPushups: 1090, level: 15, city: 'Samarqand', country: 'UZ', joinedAt: now },
        { userId: 'seed_nurlan', fullName: 'Nurlan A.', username: 'nurlan_kz', role: 'member', xp: 6200, totalPushups: 980, level: 14, city: 'Almati', country: 'KZ', joinedAt: now },
        { userId: 'seed_bekzod', fullName: 'Bekzod R.', username: 'bekzod_r', role: 'member', xp: 4850, totalPushups: 740, level: 11, city: 'Buxoro', country: 'UZ', joinedAt: now }
      ]
    },
    {
      id: 'clan_osiyo_boylari',
      code: 'OSIYO9',
      name: 'Markaziy Osiyo Bo‘rilari',
      description: 'Kuchli raqobat va toza texnika jangchilari.',
      avatarDataUrl: null,
      leaderId: 'seed_timur',
      createdAt: now,
      members: [
        { userId: 'seed_timur', fullName: 'Timur K.', username: 'timur_k', role: 'leader', xp: 11200, totalPushups: 1780, level: 21, city: 'Ostona', country: 'KZ', joinedAt: now },
        { userId: 'seed_aybek', fullName: 'Aybek T.', username: 'aybek_kg', role: 'member', xp: 8300, totalPushups: 1290, level: 17, city: 'Bishkek', country: 'KG', joinedAt: now },
        { userId: 'seed_farruh', fullName: 'Farruh S.', username: 'farruh_tj', role: 'member', xp: 6900, totalPushups: 1010, level: 15, city: 'Dushanbe', country: 'TJ', joinedAt: now },
        { userId: 'seed_murod', fullName: 'Murod N.', username: 'murod_tm', role: 'member', xp: 5400, totalPushups: 820, level: 12, city: 'Ashxobod', country: 'TM', joinedAt: now },
        { userId: 'seed_zafar', fullName: 'Zafar H.', username: 'zafar_af', role: 'member', xp: 4300, totalPushups: 690, level: 10, city: 'Kobul', country: 'AF', joinedAt: now },
        { userId: 'seed_jasur', fullName: 'Jasur B.', username: 'jasur_b', role: 'member', xp: 3900, totalPushups: 610, level: 9, city: 'Andijon', country: 'UZ', joinedAt: now },
        { userId: 'seed_doston', fullName: 'Doston V.', username: 'doston_v', role: 'member', xp: 3500, totalPushups: 540, level: 9, city: 'Farg‘ona', country: 'UZ', joinedAt: now },
        { userId: 'seed_umid', fullName: 'Umid Y.', username: 'umid_y', role: 'member', xp: 3100, totalPushups: 495, level: 8, city: 'Nukus', country: 'UZ', joinedAt: now },
        { userId: 'seed_kamron', fullName: 'Kamron L.', username: 'kamron_l', role: 'member', xp: 2800, totalPushups: 450, level: 7, city: 'Qarshi', country: 'UZ', joinedAt: now },
        { userId: 'seed_alisher', fullName: 'Alisher G.', username: 'alisher_g', role: 'member', xp: 2450, totalPushups: 410, level: 7, city: 'Termiz', country: 'UZ', joinedAt: now }
      ]
    },
    {
      id: 'clan_samarqand_qalqon',
      code: 'QALQN2',
      name: 'Samarqand Qalqoni',
      description: 'Yangi klan — jamoani faollashtirish uchun 2-jangchi qidirilmoqda.',
      avatarDataUrl: null,
      leaderId: 'seed_nodir',
      createdAt: now,
      members: [
        { userId: 'seed_nodir', fullName: 'Nodir S.', username: 'nodir_s', role: 'leader', xp: 2600, totalPushups: 410, level: 7, city: 'Samarqand', country: 'UZ', joinedAt: now }
      ]
    }
  ];
}

function loadClansLocal(): Clan[] {
  try {
    const raw = localStorage.getItem(CLANS_STORAGE_KEY);
    if (!raw) {
      const seeded = seedClans();
      localStorage.setItem(CLANS_STORAGE_KEY, JSON.stringify(seeded));
      return seeded;
    }
    const parsed = JSON.parse(raw) as Clan[];
    return Array.isArray(parsed) ? parsed : seedClans();
  } catch {
    return seedClans();
  }
}

function saveClansLocal(clans: Clan[]): void {
  try {
    localStorage.setItem(CLANS_STORAGE_KEY, JSON.stringify(clans));
  } catch {
    // ignore storage quota errors
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(CLANS_CHANGED_EVENT));
  }
}

export function validateClanName(name: string): { ok: boolean; clean: string; error?: string } {
  const clean = name.trim().replace(/\s+/g, ' ');
  if (clean.length < 3 || clean.length > 32) {
    return { ok: false, clean, error: 'INVALID_NAME' };
  }
  return { ok: true, clean };
}

/** Pure rule helper for tests and UI */
export function canJoinClan(clan: Pick<Clan, 'members'>, userId: string): { ok: boolean; reason?: 'FULL' | 'ALREADY_MEMBER' } {
  if (clan.members.some((m) => m.userId === userId)) return { ok: false, reason: 'ALREADY_MEMBER' };
  if (clan.members.length >= MAX_CLAN_MEMBERS) return { ok: false, reason: 'FULL' };
  return { ok: true };
}

export async function listClans(): Promise<Clan[]> {
  if (!configured) {
    return loadClansLocal();
  }
  try {
    const { data, error } = await supabase.rpc('list_clans');
    if (error || !Array.isArray(data)) return loadClansLocal();
    return data as Clan[];
  } catch {
    return loadClansLocal();
  }
}

export function findUserClan(clans: Clan[], userId: string): Clan | null {
  return clans.find((c) => c.members.some((m) => m.userId === userId)) ?? null;
}

export function sortClansByStrength(clans: Clan[]): Clan[] {
  return [...clans].sort((a, b) => {
    const activeDiff = Number(isClanActive(b)) - Number(isClanActive(a));
    if (activeDiff !== 0) return activeDiff;
    const ta = getClanTotals(a);
    const tb = getClanTotals(b);
    if (tb.totalXp !== ta.totalXp) return tb.totalXp - ta.totalXp;
    return tb.totalPushups - ta.totalPushups;
  });
}

export interface CreateClanInput {
  name: string;
  description?: string;
  avatarDataUrl?: string | null;
  creator: Omit<ClanMember, 'role' | 'joinedAt'>;
}

export async function createClan(input: CreateClanInput): Promise<Clan> {
  const checked = validateClanName(input.name);
  if (!checked.ok) throw new Error('Klan nomi 3–32 ta belgidan iborat bo‘lishi kerak');
  const desc = (input.description ?? '').trim().slice(0, 140);

  if (configured) {
    const { data, error } = await supabase.rpc('create_clan', {
      p_name: checked.clean,
      p_description: desc,
      p_avatar_data_url: input.avatarDataUrl ?? null
    });
    if (!error && data) return data as Clan;
    if (error && !/function|schema|does not exist/i.test(error.message)) {
      throw new Error(error.message);
    }
  }

  const clans = loadClansLocal();
  if (findUserClan(clans, input.creator.userId)) {
    throw new Error('Siz allaqachon boshqa klanda a’zosiz');
  }
  const now = new Date().toISOString();
  const created: Clan = {
    id: `clan_${Date.now()}`,
    code: makeClanCode(),
    name: checked.clean,
    description: desc,
    avatarDataUrl: input.avatarDataUrl ?? null,
    leaderId: input.creator.userId,
    createdAt: now,
    members: [{ ...input.creator, role: 'leader', joinedAt: now }]
  };
  clans.unshift(created);
  saveClansLocal(clans);
  return created;
}

export async function joinClan(clanId: string, member: Omit<ClanMember, 'role' | 'joinedAt'>): Promise<Clan> {
  if (configured) {
    const { data, error } = await supabase.rpc('join_clan', { p_clan_id: clanId });
    if (!error && data) return data as Clan;
    if (error && !/function|schema|does not exist/i.test(error.message)) {
      throw new Error(error.message);
    }
  }

  const clans = loadClansLocal();
  if (findUserClan(clans, member.userId)) {
    throw new Error('Avval joriy klaningizdan chiqing');
  }
  const clan = clans.find((c) => c.id === clanId);
  if (!clan) throw new Error('Klan topilmadi');
  const guard = canJoinClan(clan, member.userId);
  if (!guard.ok) {
    throw new Error(guard.reason === 'FULL' ? `Klan to‘la (max ${MAX_CLAN_MEMBERS})` : 'Siz allaqachon a’zosiz');
  }
  clan.members.push({ ...member, role: 'member', joinedAt: new Date().toISOString() });
  saveClansLocal(clans);
  return clan;
}

export async function joinClanByCode(code: string, member: Omit<ClanMember, 'role' | 'joinedAt'>): Promise<Clan> {
  const cleanCode = code.trim().toUpperCase();
  if (!cleanCode) throw new Error('Klan kodini kiriting');
  const clans = await listClans();
  const target = clans.find((c) => c.code.toUpperCase() === cleanCode);
  if (!target) throw new Error('Bu kod bilan klan topilmadi');
  return joinClan(target.id, member);
}

export async function leaveClan(clanId: string, userId: string): Promise<void> {
  if (configured) {
    const { error } = await supabase.rpc('leave_clan', { p_clan_id: clanId });
    if (!error) return;
    if (!/function|schema|does not exist/i.test(error.message)) {
      throw new Error(error.message);
    }
  }

  const clans = loadClansLocal();
  const idx = clans.findIndex((c) => c.id === clanId);
  if (idx === -1) return;
  const clan = clans[idx];
  clan.members = clan.members.filter((m) => m.userId !== userId);
  if (clan.members.length === 0) {
    clans.splice(idx, 1);
  } else if (clan.leaderId === userId) {
    clan.leaderId = clan.members[0].userId;
    clan.members[0].role = 'leader';
  }
  saveClansLocal(clans);
}

export async function kickClanMember(clanId: string, actorId: string, targetUserId: string): Promise<void> {
  if (actorId === targetUserId) throw new Error('O‘zingizni chiqarib yubora olmaysiz');
  if (configured) {
    const { error } = await supabase.rpc('kick_clan_member', {
      p_clan_id: clanId,
      p_target_user_id: targetUserId
    });
    if (!error) return;
    if (!/function|schema|does not exist/i.test(error.message)) {
      throw new Error(error.message);
    }
  }

  const clans = loadClansLocal();
  const clan = clans.find((c) => c.id === clanId);
  if (!clan) throw new Error('Klan topilmadi');
  if (clan.leaderId !== actorId) throw new Error('Faqat klan sardori chiqara oladi');
  clan.members = clan.members.filter((m) => m.userId !== targetUserId);
  saveClansLocal(clans);
}

export async function updateClan(
  clanId: string,
  actorId: string,
  patch: { name?: string; description?: string; avatarDataUrl?: string | null }
): Promise<Clan> {
  const nextName = patch.name !== undefined ? validateClanName(patch.name) : null;
  if (nextName && !nextName.ok) throw new Error('Klan nomi 3–32 ta belgidan iborat bo‘lishi kerak');
  const nextDesc = patch.description !== undefined ? patch.description.trim().slice(0, 140) : undefined;

  if (configured) {
    const { data, error } = await supabase.rpc('update_clan', {
      p_clan_id: clanId,
      p_name: nextName?.clean ?? null,
      p_description: nextDesc ?? null,
      p_avatar_data_url: patch.avatarDataUrl === undefined ? null : patch.avatarDataUrl
    });
    if (!error && data) return data as Clan;
    if (error && !/function|schema|does not exist/i.test(error.message)) {
      throw new Error(error.message);
    }
  }

  const clans = loadClansLocal();
  const clan = clans.find((c) => c.id === clanId);
  if (!clan) throw new Error('Klan topilmadi');
  if (clan.leaderId !== actorId) throw new Error('Faqat klan sardori tahrirlashi mumkin');
  if (nextName) clan.name = nextName.clean;
  if (nextDesc !== undefined) clan.description = nextDesc;
  if (patch.avatarDataUrl !== undefined) clan.avatarDataUrl = patch.avatarDataUrl;
  saveClansLocal(clans);
  return clan;
}

/** Safely resizes and center-crops a user gallery image into a 256×256 JPEG data URL. */
export async function processClanAvatarFile(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Faqat rasm faylini tanlang (JPG, PNG, WEBP)');
  }
  if (file.type === 'image/svg+xml') {
    throw new Error('SVG qo‘llab-quvvatlanmaydi — JPG, PNG yoki WEBP tanlang');
  }
  const MAX_BYTES = 8 * 1024 * 1024;
  if (file.size > MAX_BYTES) {
    throw new Error('Rasm hajmi 8 MB dan kichik bo‘lishi kerak');
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Rasmni o‘qib bo‘lmadi'));
      el.src = objectUrl;
    });

    const size = 256;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Rasmni qayta ishlashda xatolik');

    const minSide = Math.min(img.naturalWidth || img.width, img.naturalHeight || img.height);
    const sx = ((img.naturalWidth || img.width) - minSide) / 2;
    const sy = ((img.naturalHeight || img.height) - minSide) / 2;

    ctx.fillStyle = '#09090B';
    ctx.fillRect(0, 0, size, size);
    ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);

    return canvas.toDataURL('image/jpeg', 0.78);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
