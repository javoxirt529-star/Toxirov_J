import { useEffect, useState } from 'react';
import {
  Check,
  Clock,
  Coins,
  CreditCard,
  Crown,
  Eye,
  Flame,
  Gem,
  Info,
  Package,
  ShoppingBag,
  Sparkles,
  X,
  Zap
} from 'lucide-react';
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
import {
  DROP_RARITIES,
  computeRarityOdds,
  fetchDropCatalog,
  fetchMyDropData,
  generateIdempotencyKey,
  openDrop,
  type DropConfig,
  type DropOpenResult,
  type MyDropData
} from '../lib/drops';
import { getDropChestImage } from '../lib/dropArt';
import {
  SHOP_CATEGORIES,
  SHOP_CATEGORY_LABELS,
  computeDiscountedMinor,
  fetchShopProducts,
  formatMinorMoney,
  getProductBaseMinor,
  type ShopCategory,
  type ShopProduct
} from '../lib/payments';
import { SkeletonPreview } from '../components/SkeletonPreview';
import { CurrencyIcon } from '../components/CurrencyIcon';
import { EmptyState } from '../components/EmptyState';
import { DropOpeningModal } from '../components/DropOpeningModal';
import { DropOddsModal } from '../components/DropOddsModal';
import { RealMoneyCheckoutModal } from '../components/RealMoneyCheckoutModal';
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

function ProductCategoryIcon({ category }: { category: ShopCategory }) {
  const cls = 'w-8 h-8 text-[#FF8047]';
  switch (category) {
    case 'coins':
      return <Coins className={cls} />;
    case 'premium_currency':
      return <Flame className={cls} />;
    case 'skins':
      return <Sparkles className={cls} />;
    case 'cores':
      return <Gem className={cls} />;
    case 'special_items':
      return <Zap className={cls} />;
    case 'bundles':
      return <Package className={cls} />;
    case 'vip_premium':
      return <Crown className="w-8 h-8 text-[#FBBF24]" />;
  }
}

export function Shop({ wallet, refresh }: Props) {
  const { t } = useT();
  const toast = useToast();
  const [items, setItems] = useState<ShopItem[]>([]);
  const [products, setProducts] = useState<ShopProduct[]>([]);
  const [drops, setDrops] = useState<DropConfig[]>([]);
  const [myDropData, setMyDropData] = useState<MyDropData>({
    coins_balance: 0,
    vip_until: null,
    history: [],
    inventory: []
  });
  const [mine, setMine] = useState<MyItems>({ owned: [], equipped: {} });
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'shop' | 'products' | 'drops' | 'inventory'>('drops');
  const [rarityFilter, setRarityFilter] = useState<string>('all');
  const [productCat, setProductCat] = useState<ShopCategory | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [visibleLimit, setVisibleLimit] = useState(24);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [tryItem, setTryItem] = useState<ShopItem | null>(null);

  // Drop & Real-Money Modal State
  const [oddsChest, setOddsChest] = useState<DropConfig | null>(null);
  const [openingChest, setOpeningChest] = useState<DropConfig | null>(null);
  const [openingPayWith, setOpeningPayWith] = useState<'yadro' | 'coins'>('yadro');
  const [dropResult, setDropResult] = useState<DropOpenResult | null>(null);
  const [dropError, setDropError] = useState<string | null>(null);
  const [checkoutProduct, setCheckoutProduct] = useState<ShopProduct | null>(null);

  async function load() {
    setLoading(true);
    try {
      const [cat, my, prods, dropCat, dropMine] = await Promise.all([
        fetchShopCatalog(),
        fetchMyItems(),
        fetchShopProducts('all'),
        fetchDropCatalog(),
        fetchMyDropData()
      ]);
      setItems(cat);
      setMine(my);
      setProducts(prods);
      setDrops(dropCat);
      setMyDropData(dropMine);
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

  const equippedId = mine.equipped['skeleton_skin'];
  const yadroBalance = wallet?.balance ?? 0;
  const coinsBalance = myDropData.coins_balance ?? wallet?.coins_balance ?? 0;

  function redirectToTopUp(kind: 'yadro' | 'coins') {
    setOpeningChest(null);
    setDropResult(null);
    setDropError(null);
    setTryItem(null);
    setTab('products');
    setProductCat(kind === 'yadro' ? 'premium_currency' : 'coins');
    toast(
      kind === 'yadro'
        ? 'YADRO yetarli emas — Do‘kon bo‘limiga yo‘naltirildi'
        : 'Tanga yetarli emas — Do‘kon bo‘limiga yo‘naltirildi',
      'error'
    );
  }

  async function handleBuy(item: ShopItem) {
    if (yadroBalance < item.price) {
      redirectToTopUp('yadro');
      return;
    }
    setBusyId(item.id);
    try {
      await purchaseItemChecked(item.id);
      toast(`${item.name} sotib olindi`, 'success');
      await Promise.all([load(), refresh()]);
    } catch (e) {
      const msg = (e as Error).message || 'Xarid amalga oshmadi';
      if (/yetarli emas|insufficient/i.test(msg)) {
        redirectToTopUp('yadro');
      } else {
        toast(msg, 'error');
      }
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

  async function handleOpenDrop(chest: DropConfig, payWith: 'yadro' | 'coins') {
    if (payWith === 'coins') {
      if (chest.cost_coins != null && coinsBalance < chest.cost_coins) {
        redirectToTopUp('coins');
        return;
      }
    } else if (chest.cost_yadro != null && yadroBalance < chest.cost_yadro) {
      redirectToTopUp('yadro');
      return;
    }
    setOpeningChest(chest);
    setOpeningPayWith(payWith);
    setDropResult(null);
    setDropError(null);
    try {
      const res = await openDrop(chest.id, payWith, generateIdempotencyKey('open'));
      setDropResult(res);
      await Promise.all([load(), refresh()]);
    } catch (e) {
      const msg = (e as Error).message || 'Sanduq ochib bo‘lmadi';
      if (/yetarli emas|insufficient/i.test(msg)) {
        redirectToTopUp(payWith);
      } else {
        setDropError(msg);
      }
    }
  }

  const filteredSkins = items
    .filter((item) => (tab === 'inventory' ? mine.owned.includes(item.id) : true))
    .filter((item) => (rarityFilter === 'all' ? true : item.rarity === rarityFilter))
    .filter(
      (item) =>
        !searchQuery.trim() ||
        item.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        item.description.toLowerCase().includes(searchQuery.toLowerCase())
    );
  const visibleSkins = filteredSkins.slice(0, visibleLimit);

  const filteredProducts = products.filter(
    (p) => productCat === 'all' || p.category === productCat
  );

  return (
    <div className="space-y-5 sm:space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 sm:gap-4">
        <div>
          <h1 className="font-display text-3xl sm:text-5xl font-extrabold uppercase text-[#F5F2EB] leading-none">
            {t('shop.title')}
          </h1>
          <p className="text-xs sm:text-sm text-[#9398A6] mt-1.5 font-mono tabular-nums">
            {drops.length} sanduq · {products.length} mahsulot · {items.length} skelet skini
          </p>
        </div>

        <div className="grid grid-cols-2 sm:flex items-center gap-2.5 sm:gap-3">
          <div className="flex items-center gap-2 px-3 sm:px-4 py-2 sm:py-2.5 rounded-xl bg-[#111318] border border-white/[0.08]">
            <CurrencyIcon size={17} />
            <div className="leading-none min-w-0">
              <div className="text-[10px] font-mono text-[#9398A6]">YADRO</div>
              <div className="font-mono text-sm sm:text-base font-bold text-[#F5F2EB] tabular-nums mt-0.5 truncate">
                {yadroBalance.toLocaleString()}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 px-3 sm:px-4 py-2 sm:py-2.5 rounded-xl bg-[#111318] border border-white/[0.08]">
            <Coins className="w-4 h-4 text-[#FBBF24] shrink-0" />
            <div className="leading-none min-w-0">
              <div className="text-[10px] font-mono text-[#9398A6]">TANGA</div>
              <div className="font-mono text-sm sm:text-base font-bold text-[#F5F2EB] tabular-nums mt-0.5 truncate">
                {coinsBalance.toLocaleString()}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Primary Section Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 sm:gap-3">
        <div className="inline-flex p-1 rounded-lg bg-[#111318] border border-white/[0.08] overflow-x-auto no-scrollbar max-w-full">
          {([
            { id: 'drops', label: `Droplar (${drops.length})` },
            { id: 'products', label: `Do‘kon (${products.length})` },
            { id: 'shop', label: `Skinlar (${items.length})` },
            { id: 'inventory', label: `Inventar (${mine.owned.length + myDropData.inventory.length})` }
          ] as const).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setTab(item.id);
                setVisibleLimit(item.id === 'inventory' ? 48 : 24);
              }}
              className={`px-3 sm:px-4 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                tab === item.id ? 'bg-[#FF5C1A] text-[#09090B]' : 'text-[#9398A6] hover:text-[#F5F2EB]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {(tab === 'shop' || tab === 'inventory') && (
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => { setSearchQuery(e.target.value); setVisibleLimit(24); }}
            placeholder="Skin qidirish..."
            className="w-full sm:w-48 px-3.5 py-2 rounded-lg bg-[#111318] border border-white/[0.08] focus:border-[#FF5C1A] outline-none text-xs text-[#F5F2EB] placeholder:text-[#6E7382]"
          />
        )}
      </div>

      {/* DROP SYSTEM TAB */}
      {tab === 'drops' && (
        <div className="space-y-6">
          {/* Fair Play & Direct Purchase Notice */}
          <div className="rounded-xl bg-[#111318] border border-white/[0.08] px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-[#9398A6]">
            <span>
              Barcha ehtimolliklar ochiq ko‘rsatiladi. Natija faqat serverda kriptografik RNG orqali aniqlanadi. (18+ / 16+ ruxsat bilan)
            </span>
            <button
              type="button"
              onClick={() => setTab('products')}
              className="text-[#FF8047] font-semibold hover:underline whitespace-nowrap text-left sm:text-right"
            >
              To‘g‘ridan-to‘g‘ri xaridga o‘tish
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {drops.map((chest) => {
              const odds = computeRarityOdds(chest.rarity_weights, chest.rewards);
              const left = formatTimeLeft(chest.ends_at);
              const canYadro = chest.cost_yadro != null && yadroBalance >= chest.cost_yadro;
              const canCoins = chest.cost_coins != null && coinsBalance >= chest.cost_coins;
              const highlightColor =
                chest.image_key === 'mythic'
                  ? '#F43F5E'
                  : chest.image_key === 'elite'
                  ? '#C084FC'
                  : '#FBBF24';

              return (
                <div
                  key={chest.id}
                  className="flex flex-col rounded-2xl bg-[#111318] border border-white/[0.08] overflow-hidden"
                >
                  <div className="relative h-44 sm:h-56 bg-[#09090B] overflow-hidden">
                    <img
                      src={getDropChestImage(chest.image_key)}
                      alt={chest.name}
                      className="w-full h-full object-cover"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#111318] via-transparent to-black/30" />
                    <div className="absolute top-3 inset-x-3 flex items-center justify-between text-[11px] font-mono">
                      <span
                        className="px-2.5 py-1 rounded-md bg-black/75 border border-white/10 font-bold uppercase tracking-wider"
                        style={{ color: highlightColor }}
                      >
                        {chest.is_event ? 'Event Sanduq' : 'Standart'}
                      </span>
                      <button
                        type="button"
                        onClick={() => setOddsChest(chest)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-black/75 border border-white/15 text-[#F5F2EB] hover:bg-black transition-colors"
                      >
                        <Info className="w-3 h-3" /> Ehtimollik
                      </button>
                    </div>
                    {left && (
                      <div className="absolute bottom-3 left-4 inline-flex items-center gap-1.5 text-[11px] font-mono text-[#FDE047]">
                        <Clock className="w-3.5 h-3.5" /> {left}
                      </div>
                    )}
                  </div>

                  <div className="p-5 flex flex-col flex-1 space-y-4">
                    <div>
                      <h2 className="font-display text-3xl font-extrabold uppercase text-[#F5F2EB] leading-none">
                        {chest.name}
                      </h2>
                      <p className="text-xs text-[#9398A6] mt-2 leading-relaxed">
                        {chest.description}
                      </p>
                    </div>

                    {/* Compact transparent odds strip */}
                    <div className="flex flex-wrap gap-x-3 gap-y-1 font-mono text-[11px] tabular-nums pt-3 border-t border-white/[0.06]">
                      {(['D', 'C', 'B', 'A', 'S', 'SS'] as const).map((tier) => {
                        if (odds[tier] <= 0) return null;
                        return (
                          <span key={tier} style={{ color: DROP_RARITIES[tier].color }}>
                            {tier} {odds[tier]}%
                          </span>
                        );
                      })}
                    </div>

                    {/* Open Actions (auto-redirects to Do‘kon if balance is short) */}
                    <div className="mt-auto space-y-2 pt-2">
                      {chest.cost_yadro != null && (
                        <button
                          type="button"
                          onClick={() => handleOpenDrop(chest, 'yadro')}
                          className={`w-full py-2.5 rounded-lg text-xs font-extrabold uppercase tracking-wider transition-colors flex items-center justify-center gap-2 cursor-pointer ${
                            canYadro
                              ? 'bg-[#FF5C1A] hover:bg-[#FF7036] text-[#09090B]'
                              : 'bg-[#FF5C1A]/20 hover:bg-[#FF5C1A]/30 border border-[#FF5C1A]/45 text-[#FDBA74]'
                          }`}
                        >
                          <Flame className="w-4 h-4" />
                          {canYadro ? `Ochish · ${chest.cost_yadro} YADRO` : `YADRO olish · ${chest.cost_yadro}`}
                        </button>
                      )}
                      {chest.cost_coins != null && (
                        <button
                          type="button"
                          onClick={() => handleOpenDrop(chest, 'coins')}
                          className={`w-full py-2.5 rounded-lg text-xs font-bold uppercase tracking-wider transition-colors flex items-center justify-center gap-2 cursor-pointer ${
                            canCoins
                              ? 'bg-white/[0.08] hover:bg-white/[0.14] text-[#F5F2EB]'
                              : 'bg-[#FBBF24]/10 hover:bg-[#FBBF24]/20 border border-[#FBBF24]/35 text-[#FDE68A]'
                          }`}
                        >
                          <Coins className="w-4 h-4 text-[#FBBF24]" />
                          {canCoins ? `Ochish · ${chest.cost_coins} Tanga` : `Tanga olish · ${chest.cost_coins}`}
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* MULTI-CATEGORY REAL MONEY SHOP TAB */}
      {tab === 'products' && (
        <div className="space-y-5">
          <div className="rounded-xl bg-[#111318] border border-white/[0.08] px-4 py-3 flex items-center gap-3 text-xs text-[#C4C8D4]">
            <CreditCard className="w-4 h-4 text-[#FBBF24] shrink-0" />
            <span>
              Payme, Click, Uzum Pay va Stripe integratsiyasi tayyorlangan (Sandbox rejimi — jonli merchant kalitlari ulanmaguncha kartadan pul yechilmaydi).
            </span>
          </div>

          <div className="flex items-center gap-1 p-1 rounded-lg bg-[#111318] border border-white/[0.08] overflow-x-auto no-scrollbar">
            <button
              type="button"
              onClick={() => setProductCat('all')}
              className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap transition-colors ${
                productCat === 'all' ? 'bg-white/10 text-[#F5F2EB]' : 'text-[#9398A6] hover:text-[#F5F2EB]'
              }`}
            >
              Barchasi
            </button>
            {SHOP_CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setProductCat(cat)}
                className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap transition-colors ${
                  productCat === cat ? 'bg-white/10 text-[#F5F2EB]' : 'text-[#9398A6] hover:text-[#F5F2EB]'
                }`}
              >
                {SHOP_CATEGORY_LABELS[cat]}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
            {filteredProducts.map((prod) => {
              const baseUzs = getProductBaseMinor(prod, 'UZS');
              const finalUzs = computeDiscountedMinor(baseUzs, prod.discount_percent);
              const finalUsd = computeDiscountedMinor(getProductBaseMinor(prod, 'USD'), prod.discount_percent);
              return (
                <div
                  key={prod.id}
                  className="flex flex-col rounded-xl bg-[#111318] border border-white/[0.08] p-5 space-y-4"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="w-12 h-12 rounded-xl bg-[#0D0E12] border border-white/[0.07] flex items-center justify-center shrink-0">
                      <ProductCategoryIcon category={prod.category} />
                    </div>
                    <div className="text-right font-mono text-[11px]">
                      <div className="text-[#9398A6]">{SHOP_CATEGORY_LABELS[prod.category]}</div>
                      {prod.discount_percent > 0 && (
                        <div className="text-[#4ADE80] font-bold mt-0.5">-{prod.discount_percent}%</div>
                      )}
                    </div>
                  </div>

                  <div className="flex-1">
                    <h3 className="font-display text-2xl font-bold uppercase text-[#F5F2EB] leading-tight">
                      {prod.title}
                    </h3>
                    <p className="text-xs text-[#9398A6] mt-1.5 leading-relaxed">
                      {prod.description}
                    </p>
                  </div>

                  <div className="pt-3 border-t border-white/[0.06] space-y-3">
                    <div className="flex items-end justify-between gap-2 font-mono tabular-nums">
                      <div>
                        {prod.discount_percent > 0 && (
                          <div className="text-[11px] text-[#6E7382] line-through">
                            {formatMinorMoney(baseUzs, 'UZS')}
                          </div>
                        )}
                        <div className="text-base font-bold text-[#F5F2EB]">
                          {formatMinorMoney(finalUzs, 'UZS')}
                        </div>
                      </div>
                      <span className="text-xs text-[#9398A6]">
                        {formatMinorMoney(finalUsd, 'USD')}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => setCheckoutProduct(prod)}
                      className="w-full py-2.5 rounded-lg bg-[#FF5C1A] hover:bg-[#FF7036] text-[#09090B] text-xs font-extrabold uppercase tracking-wider transition-colors"
                    >
                      Sotib olish
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* EXISTING 100 SKELETON SKINS TAB */}
      {tab === 'shop' && (
        <>
          <div className="flex items-center gap-1 p-1 rounded-lg bg-[#111318] border border-white/[0.08] overflow-x-auto no-scrollbar">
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

          {loading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
              {Array.from({ length: 8 }).map((_, i) => (
                <div key={i} className="h-[340px] rounded-xl bg-[#111318] border border-white/[0.07] animate-pulse" />
              ))}
            </div>
          ) : visibleSkins.length === 0 ? (
            <div className="bg-[#111318] border border-white/[0.08] rounded-xl">
              <EmptyState
                icon={<ShoppingBag className="w-5 h-5" />}
                title="Bu toifada skin topilmadi"
                sub="Boshqa nodirlik toifasini tanlang."
              />
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
                {visibleSkins.map((item) => {
                  const owned = mine.owned.includes(item.id);
                  const equipped = equippedId === item.id;
                  const color = RARITY_COLORS[item.rarity] ?? '#9CA3AF';
                  const left = formatTimeLeft(item.available_until);
                  const expired = left === 'Tugagan';
                  const canAfford = yadroBalance >= item.price;

                  return (
                    <div
                      key={item.id}
                      className="flex flex-col rounded-xl bg-[#111318] border overflow-hidden transition-colors"
                      style={{ borderColor: equipped ? '#FF5C1A' : 'rgba(255,255,255,0.08)' }}
                    >
                      <div className="relative h-[180px] flex items-center justify-center bg-[#0B0C10] surface-grid overflow-hidden">
                        <div className="absolute w-32 h-32 rounded-full blur-2xl opacity-20" style={{ backgroundColor: color }} />
                        <div className="relative z-10">
                          <SkeletonPreview config={item.config} size={146} />
                        </div>
                        <div className="absolute top-3 inset-x-3 flex items-center justify-between text-[11px] font-mono">
                          <span className="font-semibold uppercase tracking-wider" style={{ color }}>
                            {rarityLabel(item.rarity, t)}
                          </span>
                          <button
                            type="button"
                            onClick={() => setTryItem(item)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[#09090B]/80 border border-white/10 text-[#C4C8D4] hover:text-[#F5F2EB] transition-colors"
                          >
                            <Eye className="w-3 h-3" /> Ko‘rish
                          </button>
                        </div>
                        {left && (
                          <div className="absolute bottom-2.5 left-3 inline-flex items-center gap-1 text-[11px] font-mono text-[#FCA5A5] bg-[#09090B]/85 px-2 py-0.5 rounded border border-[#EF4444]/30">
                            <Clock className="w-3 h-3" /> {left}
                          </div>
                        )}
                      </div>

                      <div className="p-4 flex flex-col flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="font-display text-2xl font-bold uppercase text-[#F5F2EB] leading-tight">
                            {item.name}
                          </h3>
                          {equipped && <Check className="w-4 h-4 text-[#FF5C1A] shrink-0 mt-1" />}
                        </div>
                        <p className="text-xs text-[#9398A6] mt-1 line-clamp-2 flex-1">{item.description}</p>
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
                              disabled={busyId === item.id || expired}
                              onClick={() => handleBuy(item)}
                              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold uppercase tracking-wider transition-colors cursor-pointer ${
                                expired
                                  ? 'bg-white/[0.06] text-[#6E7382] cursor-not-allowed'
                                  : canAfford
                                  ? 'bg-[#FF5C1A] hover:bg-[#FF7036] text-[#09090B]'
                                  : 'bg-[#FF5C1A]/20 hover:bg-[#FF5C1A]/30 border border-[#FF5C1A]/45 text-[#FDBA74]'
                              }`}
                            >
                              {busyId === item.id ? '...' : expired ? 'Tugagan' : canAfford ? 'Olish' : 'YADRO olish'}
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
              {filteredSkins.length > visibleSkins.length && (
                <div className="flex justify-center pt-2">
                  <button
                    type="button"
                    onClick={() => setVisibleLimit((n) => n + 24)}
                    className="px-6 py-3 rounded-xl bg-[#111318] border border-white/[0.12] hover:border-[#FF5C1A] text-sm font-semibold text-[#F5F2EB] transition-colors font-mono tabular-nums"
                  >
                    Yana ko‘rsatish ({filteredSkins.length - visibleSkins.length} ta qoldi)
                  </button>
                </div>
              )}
            </>
          )}
        </>
      )}

      {/* COMBINED INVENTORY TAB (Skins + Drop Inventory) */}
      {tab === 'inventory' && (
        <div className="space-y-6">
          {/* Drop Collectibles / Cores / Effects */}
          {myDropData.inventory.length > 0 && (
            <div className="space-y-3">
              <h2 className="font-display text-2xl font-bold uppercase text-[#F5F2EB]">
                Drop kolleksiyasi ({myDropData.inventory.length})
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {myDropData.inventory.map((inv) => {
                  const meta = DROP_RARITIES[inv.rarity] ?? DROP_RARITIES.D;
                  return (
                    <div
                      key={inv.id}
                      className="rounded-xl bg-[#111318] border p-4 space-y-2"
                      style={{ borderColor: meta.border }}
                    >
                      <div className="flex items-center justify-between font-mono text-xs">
                        <span className="font-bold" style={{ color: meta.color }}>
                          {meta.code} · {meta.label}
                        </span>
                        <span className="text-[#F5F2EB] tabular-nums">×{inv.quantity}</span>
                      </div>
                      <div className="font-display text-2xl font-bold uppercase text-[#F5F2EB] leading-tight">
                        {inv.name}
                      </div>
                      <div className="text-xs text-[#9398A6] line-clamp-2">{inv.description}</div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Owned Skins */}
          <div className="space-y-3">
            <h2 className="font-display text-2xl font-bold uppercase text-[#F5F2EB]">
              Skelet skinlari ({mine.owned.length})
            </h2>
            {visibleSkins.length === 0 ? (
              <div className="bg-[#111318] border border-white/[0.08] rounded-xl">
                <EmptyState
                  icon={<ShoppingBag className="w-5 h-5" />}
                  title="Hozircha skin yo‘q"
                  sub="Skinlar bo‘limidan yoki Droplardan birinchi buyumingizni qo‘lga kiriting."
                />
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {visibleSkins.map((item) => {
                  const equipped = equippedId === item.id;
                  return (
                    <div
                      key={item.id}
                      className="rounded-xl bg-[#111318] border p-4 space-y-3"
                      style={{ borderColor: equipped ? '#FF5C1A' : 'rgba(255,255,255,0.08)' }}
                    >
                      <div className="bg-[#09090B] rounded-lg flex items-center justify-center py-2">
                        <SkeletonPreview config={item.config} size={112} />
                      </div>
                      <div className="font-display text-xl font-bold uppercase text-[#F5F2EB] truncate">
                        {item.name}
                      </div>
                      {equipped ? (
                        <div className="text-xs font-mono font-bold text-[#FF8047] uppercase">Kiyilgan</div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleEquip(item)}
                          className="w-full py-2 rounded-lg border border-white/15 text-xs font-semibold text-[#F5F2EB] hover:bg-white/[0.06]"
                        >
                          Kiyish
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Try-on Modal */}
      {tryItem && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4" onClick={() => setTryItem(null)}>
          <div className="w-full max-w-md bg-[#111318] border border-white/12 rounded-2xl overflow-hidden" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between px-5 py-4 border-b border-white/[0.07]">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4" style={{ color: RARITY_COLORS[tryItem.rarity] ?? '#FF5C1A' }} />
                <span className="font-display text-2xl font-bold uppercase text-[#F5F2EB]">{tryItem.name}</span>
              </div>
              <button type="button" aria-label="Yopish" onClick={() => setTryItem(null)} className="p-1.5 rounded-lg text-[#9398A6] hover:text-[#F5F2EB] hover:bg-white/[0.06]">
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
                  if (owned) {
                    handleEquip(tryItem);
                    setTryItem(null);
                  } else {
                    handleBuy(tryItem);
                    setTryItem(null);
                  }
                }}
                disabled={equippedId === tryItem.id}
                className="w-full py-3 rounded-lg bg-[#FF5C1A] hover:bg-[#FF7036] disabled:bg-white/[0.08] disabled:text-[#6E7382] text-[#09090B] text-sm font-bold uppercase tracking-wider transition-colors cursor-pointer"
              >
                {equippedId === tryItem.id
                  ? 'Hozir kiyilgan'
                  : mine.owned.includes(tryItem.id)
                  ? 'Ushbu skinni kiyish'
                  : yadroBalance < tryItem.price
                  ? 'YADRO olishga o‘tish'
                  : 'Sotib olish'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Drop Odds Transparency Modal */}
      {oddsChest && <DropOddsModal chest={oddsChest} onClose={() => setOddsChest(null)} />}

      {/* Anime Drop Opening Modal */}
      {openingChest && (
        <DropOpeningModal
          chest={openingChest}
          result={dropResult}
          error={dropError}
          onClose={() => {
            setOpeningChest(null);
            setDropResult(null);
            setDropError(null);
          }}
          canOpenAgain={
            openingPayWith === 'coins'
              ? openingChest.cost_coins != null
              : openingChest.cost_yadro != null
          }
          onOpenAgain={() => handleOpenDrop(openingChest, openingPayWith)}
        />
      )}

      {/* PCI-Safe Real Money Checkout Modal */}
      {checkoutProduct && (
        <RealMoneyCheckoutModal
          product={checkoutProduct}
          onClose={() => setCheckoutProduct(null)}
        />
      )}
    </div>
  );
}
