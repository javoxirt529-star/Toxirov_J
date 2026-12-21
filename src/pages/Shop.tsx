import { useEffect, useState } from 'react';
import { Check, Clock, Eye, ShoppingBag, Sparkles, X } from 'lucide-react';
import type { Wallet } from '../lib/wallet';
import {
  RARITIES,
  RARITY_COLORS,
  fetchMyItems,
  fetchShopCatalog,
  purchaseItemChecked,
  equipItem,
  type MyItems,
  type ShopItem
} from '../lib/shop';
import { SkeletonPreview } from '../components/SkeletonPreview';
import { CurrencyIcon } from '../components/CurrencyIcon';
import { EmptyState } from '../components/EmptyState';
import { useToast } from '../components/Toast';
import { useT } from '../i18n';

interface Props {
  wallet: Wallet | null;
  refresh: () => Promise<void>;
  onCurrencyGain: (n: number) => void;
}

function formatTimeLeft(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const diff = Date.parse(iso) - Date.now();
  if (Number.isNaN(diff)) return null;
  if (diff <= 0) return 'Tugagan';
  const days = Math.floor(diff / 86400000);
  const hours = Math.floor((diff % 86400000) / 3600000);
  if (days > 0) return `${days} kun ${hours} soat`;
  const mins = Math.floor((diff % 3600000) / 60000);
  return `${hours} soat ${mins} daq`;
}

function rarityLabel(rarity: string, t: (k: string) => string): string {
  const key = rarity.toLowerCase();
  if (key === 'oddiy') return t('rarity.oddiy');
  if (key === 'noyob') return t('rarity.noyob');
  if (key === 'epik') return t('rarity.epik');
  if (key === 'afsonaviy') return t('rarity.afsonaviy');
  if (key === 'mythic') return 'Mythic';
  if (key === 'limited') return 'Limited';
  return rarity;
}

export function Shop({ wallet, refresh }: Props) {
  const { t } = useT();
  const toast = useToast();
  const [items, setItems] = useState<ShopItem[]>([]);
  const [mine, setMine] = useState<MyItems>({ owned: [], equipped: {} });
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'shop' | 'inventory'>('shop');
  const [rarityFilter, setRarityFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [visibleLimit, setVisibleLimit] = useState(24);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [tryItem, setTryItem] = useState<ShopItem | null>(null);

  async function load() {
    setLoading(true);
    try {
      const [cat, my] = await Promise.all([fetchShopCatalog(), fetchMyItems()]);
      setItems(cat);
      setMine(my);
    } catch {
      toast('Do‘kon yuklanmadi', 'error');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleBuy(item: ShopItem) {
    setBusyId(item.id);
    try {
      await purchaseItemChecked(item.id);
      toast(`${item.name} sotib olindi`, 'success');
      await Promise.all([load(), refresh()]);
    } catch (e) {
      toast((e as Error).message || 'Xarid amalga oshmadi', 'error');
    } finally {
      setBusyId(null);
    }
  }

  async function handleEquip(item: ShopItem) {
    setBusyId(item.id);
    try {
      await equipItem(item.id);
      toast(`${item.name} kiyildi`, 'success');
      await Promise.all([load(), refresh()]);
    } catch (e) {
      toast((e as Error).message || 'Kiyib bo‘lmadi', 'error');
    } finally {
      setBusyId(null);
    }
  }

  const equippedId = mine.equipped['skeleton_skin'];
  const filtered = items
    .filter((item) => (tab === 'inventory' ? mine.owned.includes(item.id) : true))
    .filter((item) => (rarityFilter === 'all' ? true : item.rarity === rarityFilter))
    .filter(
      (item) =>
        !searchQuery.trim() ||
        item.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        item.description.toLowerCase().includes(searchQuery.toLowerCase())
    );
  const visible = filtered.slice(0, visibleLimit);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-5xl font-extrabold uppercase text-[#F5F2EB] leading-none">
            {t('shop.title')}
          </h1>
          <p className="text-sm text-[#9398A6] mt-2 font-mono tabular-nums">
            {items.length} ta skelet skini · {mine.owned.length} ta mavjud
          </p>
        </div>

        <div className="flex items-center gap-3 px-4 py-2.5 rounded-xl bg-[#111318] border border-white/[0.08]">
          <CurrencyIcon size={20} />
          <div className="leading-none">
            <div className="text-[10px] font-mono text-[#9398A6] tracking-wider">BALANS</div>
            <div className="font-mono text-lg font-bold text-[#F5F2EB] tabular-nums mt-0.5">
              {(wallet?.balance ?? 0).toLocaleString()} <span className="text-xs text-[#9398A6]">YADRO</span>
            </div>
          </div>
        </div>
      </div>

      {/* Tabs + Search + Rarity Filter */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex p-1 rounded-lg bg-[#111318] border border-white/[0.08] w-fit">
            <button
              type="button"
              onClick={() => { setTab('shop'); setVisibleLimit(24); }}
              className={`px-4 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                tab === 'shop' ? 'bg-[#FF5C1A] text-[#09090B]' : 'text-[#9398A6] hover:text-[#F5F2EB]'
              }`}
            >
              Katalog ({items.length})
            </button>
            <button
              type="button"
              onClick={() => { setTab('inventory'); setVisibleLimit(48); }}
              className={`px-4 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                tab === 'inventory' ? 'bg-[#FF5C1A] text-[#09090B]' : 'text-[#9398A6] hover:text-[#F5F2EB]'
              }`}
            >
              Mening skinlarim ({mine.owned.length})
            </button>
          </div>

          <input
            type="text"
            value={searchQuery}
            onChange={(e) => { setSearchQuery(e.target.value); setVisibleLimit(24); }}
            placeholder="Skin qidirish..."
            className="px-3.5 py-2 rounded-lg bg-[#111318] border border-white/[0.08] focus:border-[#FF5C1A] outline-none text-xs text-[#F5F2EB] placeholder:text-[#6E7382] w-48"
          />
        </div>

        <div className="flex items-center gap-1 p-1 rounded-lg bg-[#111318] border border-white/[0.08] overflow-x-auto">
          <button
            type="button"
            onClick={() => { setRarityFilter('all'); setVisibleLimit(24); }}
            className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap transition-colors ${
              rarityFilter === 'all' ? 'bg-white/10 text-[#F5F2EB]' : 'text-[#9398A6] hover:text-[#F5F2EB]'
            }`}
          >
            Barchasi
          </button>
          {RARITIES.map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => { setRarityFilter(r); setVisibleLimit(24); }}
              className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap transition-colors ${
                rarityFilter === r ? 'bg-white/10 text-[#F5F2EB]' : 'text-[#9398A6] hover:text-[#F5F2EB]'
              }`}
              style={rarityFilter === r ? { color: RARITY_COLORS[r] } : undefined}
            >
              {rarityLabel(r, t)}
            </button>
          ))}
        </div>
      </div>

      {/* Grid */}
      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="h-[340px] rounded-xl bg-[#111318] border border-white/[0.07] animate-pulse" />
          ))}
        </div>
      ) : visible.length === 0 ? (
        <div className="bg-[#111318] border border-white/[0.08] rounded-xl">
          <EmptyState
            icon={<ShoppingBag className="w-5 h-5" />}
            title={tab === 'inventory' ? 'Hozircha skin yo‘q' : 'Bu toifada skin topilmadi'}
            sub={tab === 'inventory' ? 'Katalogdan birinchi skiningizni sotib oling.' : 'Boshqa nodirlik toifasini tanlang.'}
          />
        </div>
      ) : (
        <>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
          {visible.map((item) => {
            const owned = mine.owned.includes(item.id);
            const equipped = equippedId === item.id;
            const color = RARITY_COLORS[item.rarity] ?? '#9CA3AF';
            const left = formatTimeLeft(item.available_until);
            const expired = left === 'Tugagan';
            const canAfford = (wallet?.balance ?? 0) >= item.price;

            return (
              <div
                key={item.id}
                className="flex flex-col rounded-xl bg-[#111318] border overflow-hidden transition-colors"
                style={{ borderColor: equipped ? '#FF5C1A' : 'rgba(255,255,255,0.08)' }}
              >
                {/* Pedestal Preview */}
                <div className="relative h-[180px] flex items-center justify-center bg-[#0B0C10] surface-grid overflow-hidden">
                  <div
                    className="absolute w-32 h-32 rounded-full blur-2xl opacity-20"
                    style={{ backgroundColor: color }}
                  />
                  <div className="relative z-10">
                    <SkeletonPreview config={item.config} size={146} />
                  </div>

                  {/* Top metadata */}
                  <div className="absolute top-3 inset-x-3 flex items-center justify-between text-[11px] font-mono">
                    <span className="font-semibold uppercase tracking-wider" style={{ color }}>
                      {rarityLabel(item.rarity, t)}
                    </span>
                    <button
                      type="button"
                      onClick={() => setTryItem(item)}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[#09090B]/80 border border-white/10 text-[#C4C8D4] hover:text-[#F5F2EB] transition-colors"
                      aria-label="Sinab ko‘rish"
                    >
                      <Eye className="w-3 h-3" />
                      Ko‘rish
                    </button>
                  </div>

                  {left && (
                    <div className="absolute bottom-2.5 left-3 inline-flex items-center gap-1 text-[11px] font-mono text-[#FCA5A5] bg-[#09090B]/85 px-2 py-0.5 rounded border border-[#EF4444]/30">
                      <Clock className="w-3 h-3" />
                      {left}
                    </div>
                  )}
                </div>

                {/* Details */}
                <div className="p-4 flex flex-col flex-1">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-display text-2xl font-bold uppercase text-[#F5F2EB] leading-tight">
                      {item.name}
                    </h3>
                    {equipped && (
                      <Check className="w-4 h-4 text-[#FF5C1A] shrink-0 mt-1" />
                    )}
                  </div>
                  <p className="text-xs text-[#9398A6] mt-1 line-clamp-2 flex-1">
                    {item.description}
                  </p>

                  <div className="mt-4 pt-3 border-t border-white/[0.06] flex items-center justify-between gap-3">
                    <div className="flex items-center gap-1.5 font-mono text-sm font-bold text-[#F5F2EB] tabular-nums">
                      <CurrencyIcon size={16} />
                      {item.price === 0 ? 'Bepul' : item.price.toLocaleString()}
                    </div>

                    {equipped ? (
                      <span className="px-3 py-1.5 rounded-lg bg-[#FF5C1A]/15 text-[#FF8047] text-xs font-bold uppercase tracking-wider">
                        Kiyilgan
                      </span>
                    ) : owned ? (
                      <button
                        type="button"
                        disabled={busyId === item.id}
                        onClick={() => handleEquip(item)}
                        className="px-3.5 py-1.5 rounded-lg border border-white/15 text-[#F5F2EB] hover:bg-white/[0.05] text-xs font-semibold transition-colors"
                      >
                        {busyId === item.id ? '...' : 'Kiyish'}
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={busyId === item.id || expired || !canAfford}
                        onClick={() => handleBuy(item)}
                        className={`px-3.5 py-1.5 rounded-lg text-xs font-bold uppercase tracking-wider transition-colors ${
                          expired || !canAfford
                            ? 'bg-white/[0.06] text-[#6E7382] cursor-not-allowed'
                            : 'bg-[#FF5C1A] hover:bg-[#FF7036] text-[#09090B]'
                        }`}
                      >
                        {busyId === item.id ? '...' : expired ? 'Tugagan' : 'Olish'}
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
        {filtered.length > visible.length && (
          <div className="flex justify-center pt-2">
            <button
              type="button"
              onClick={() => setVisibleLimit((n) => n + 24)}
              className="px-6 py-3 rounded-xl bg-[#111318] border border-white/[0.12] hover:border-[#FF5C1A] text-sm font-semibold text-[#F5F2EB] transition-colors font-mono tabular-nums"
            >
              Yana ko‘rsatish ({filtered.length - visible.length} ta qoldi)
            </button>
          </div>
        )}
        </>
      )}

      {/* Try-on Modal */}
      {tryItem && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4" onClick={() => setTryItem(null)}>
          <div
            className="w-full max-w-md bg-[#111318] border border-white/12 rounded-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-4 border-b border-white/[0.07]">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4" style={{ color: RARITY_COLORS[tryItem.rarity] ?? '#FF5C1A' }} />
                <span className="font-display text-2xl font-bold uppercase text-[#F5F2EB]">{tryItem.name}</span>
              </div>
              <button
                type="button"
                aria-label="Yopish"
                onClick={() => setTryItem(null)}
                className="p-1.5 rounded-lg text-[#9398A6] hover:text-[#F5F2EB] hover:bg-white/[0.06]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="bg-[#09090B] surface-grid flex items-center justify-center py-6">
              <SkeletonPreview config={tryItem.config} large />
            </div>
            <div className="p-5 space-y-4">
              <div className="flex items-center justify-between font-mono text-xs">
                <span style={{ color: RARITY_COLORS[tryItem.rarity] ?? '#9CA3AF' }} className="uppercase font-semibold">
                  {rarityLabel(tryItem.rarity, t)}
                </span>
                <span className="inline-flex items-center gap-1.5 text-[#F5F2EB] font-bold text-sm tabular-nums">
                  <CurrencyIcon size={16} />
                  {tryItem.price === 0 ? 'Bepul' : `${tryItem.price.toLocaleString()} YADRO`}
                </span>
              </div>
              <p className="text-sm text-[#9398A6]">{tryItem.description}</p>
              <button
                type="button"
                onClick={() => {
                  const owned = mine.owned.includes(tryItem.id);
                  if (owned) handleEquip(tryItem);
                  else handleBuy(tryItem);
                  setTryItem(null);
                }}
                disabled={
                  equippedId === tryItem.id ||
                  (!mine.owned.includes(tryItem.id) && (wallet?.balance ?? 0) < tryItem.price)
                }
                className="w-full py-3 rounded-lg bg-[#FF5C1A] hover:bg-[#FF7036] disabled:bg-white/[0.08] disabled:text-[#6E7382] text-[#09090B] text-sm font-bold uppercase tracking-wider transition-colors"
              >
                {equippedId === tryItem.id
                  ? 'Hozir kiyilgan'
                  : mine.owned.includes(tryItem.id)
                  ? 'Ushbu skinni kiyish'
                  : 'Sotib olish'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
