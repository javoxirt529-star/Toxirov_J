import { supabase, configured } from './supabase';
import type { SkinConfig } from './skinRender';
import { FULL_SKIN_CATALOG, DEFAULT_SKIN_CONFIG } from './skinCatalog';
import { loadDemoState, mutateDemo, pushDemoLedger } from './demoStore';
import { applySalePrice } from './saleConfig';

export type { SkinConfig };

export interface ShopItem {
  id: number;
  kind: 'skeleton_skin' | 'profile_frame' | 'counter_style' | 'sound';
  name: string;
  description: string;
  rarity: string;
  price: number;
  config: SkinConfig;
  active?: boolean;
  available_until?: string | null;
  created_at?: string | null;
  sort_order?: number;
}

export interface MyItems {
  owned: number[];
  equipped: Record<string, number>;
}

export const RARITIES = ['Oddiy', 'Noyob', 'Epik', 'Afsonaviy', 'mythic', 'limited'];

export const RARITY_COLORS: Record<string, string> = {
  Oddiy: '#9CA3AF',
  Noyob: '#3B82F6',
  Epik: '#A855F7',
  Afsonaviy: '#EAB308',
  mythic: '#EC4899',
  limited: '#EF4444'
};

export const DEFAULT_SKIN: SkinConfig = DEFAULT_SKIN_CONFIG;

/** Merge 100-skin base catalog with any skins created/edited by the Admin in Demo Mode */
export function getDemoSkins(): ShopItem[] {
  const custom = loadDemoState().customSkins;
  if (!custom || custom.length === 0) return FULL_SKIN_CATALOG;
  const map = new Map<number, ShopItem>();
  for (const item of FULL_SKIN_CATALOG) map.set(item.id, item);
  for (const item of custom) map.set(item.id, item);
  return Array.from(map.values())
    .filter((i) => i.active !== false)
    .sort((a, b) => (a.sort_order ?? a.id) - (b.sort_order ?? b.id));
}

export function getAllDemoSkinsIncludingInactive(): ShopItem[] {
  const custom = loadDemoState().customSkins;
  const map = new Map<number, ShopItem>();
  for (const item of FULL_SKIN_CATALOG) map.set(item.id, item);
  for (const item of custom) map.set(item.id, item);
  return Array.from(map.values()).sort((a, b) => (a.sort_order ?? a.id) - (b.sort_order ?? b.id));
}

export async function fetchShopCatalog(): Promise<ShopItem[]> {
  if (!configured) return getDemoSkins();
  const { data } = await supabase
    .from('shop_items')
    .select('*')
    .eq('active', true)
    .order('sort_order', { ascending: true });
  return (data as ShopItem[] | null) ?? [];
}

export async function fetchMyItems(): Promise<MyItems> {
  if (!configured) {
    const s = loadDemoState();
    return { owned: [...s.ownedItems], equipped: { skeleton_skin: s.equippedSkinId } };
  }
  const { data: userData } = await supabase.auth.getUser();
  const uid = userData.user?.id;
  if (!uid) return { owned: [], equipped: {} };

  const [{ data: ownedRows }, { data: eqRows }] = await Promise.all([
    supabase.from('user_items').select('item_id').eq('user_id', uid),
    supabase.from('user_equipped').select('kind, item_id').eq('user_id', uid)
  ]);

  const equipped: Record<string, number> = {};
  (eqRows as { kind: string; item_id: number }[] | null)?.forEach((r) => {
    equipped[r.kind] = r.item_id;
  });
  return {
    owned: (ownedRows as { item_id: number }[] | null)?.map((r) => r.item_id) ?? [],
    equipped
  };
}

export async function purchaseItemChecked(itemId: number): Promise<unknown> {
  if (!configured) {
    const item = getDemoSkins().find((s) => s.id === itemId);
    if (!item) throw new Error('Skin topilmadi');
    mutateDemo((s) => {
      if (s.ownedItems.includes(itemId)) return;
      const finalPrice = applySalePrice(item.price, 'skins');
      if (s.balance < finalPrice) throw new Error('YADRO yetarli emas');
      if (finalPrice > 0) pushDemoLedger(s, -finalPrice, 'purchase', `item_${itemId}`);
      s.ownedItems.push(itemId);
    });
    return { ok: true };
  }
  const { data, error } = await supabase.rpc('purchase_item_checked', { p_item_id: itemId });
  if (error) throw new Error(error.message);
  return data;
}

export async function equipItem(itemId: number): Promise<void> {
  if (!configured) {
    mutateDemo((s) => {
      if (!s.ownedItems.includes(itemId)) throw new Error('Skin mavjud emas');
      s.equippedSkinId = itemId;
    });
    return;
  }
  const { error } = await supabase.rpc('equip_item', { p_item_id: itemId });
  if (error) throw new Error(error.message);
}

export async function fetchEquippedSkin(): Promise<SkinConfig> {
  if (!configured) {
    const id = loadDemoState().equippedSkinId;
    return getDemoSkins().find((s) => s.id === id)?.config ?? DEFAULT_SKIN;
  }
  try {
    const my = await fetchMyItems();
    const id = my.equipped['skeleton_skin'];
    if (!id) return DEFAULT_SKIN;
    const { data } = await supabase.from('shop_items').select('config').eq('id', id).maybeSingle();
    return ((data as { config?: SkinConfig } | null)?.config) ?? DEFAULT_SKIN;
  } catch {
    return DEFAULT_SKIN;
  }
}
