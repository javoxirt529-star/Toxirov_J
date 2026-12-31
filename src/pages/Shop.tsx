import { useEffect, useMemo, useState } from 'react';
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
import {
  SALE_CHANGED_EVENT,
  applySalePrice,
  fetchGlobalSale,
  formatSaleCountdown,
  getEffectiveDiscountPercent,
  getRemainingSaleMs,
  getSalePercentForScope,
  isSaleActive,
  loadGlobalSale,
  type GlobalSaleConfig
} from '../lib/saleConfig';

interface Props {
  wallet: Wallet | null;
  refresh: () => Promise<void>;
  onCurrencyGain: (n: number) => void;
}

function formatTimeLeft(iso: string | null | undefined, t: (k: string) => string): string | null {
  if (!iso) return null;
  const diff = Date.parse(iso) - Date.now();
  if (Number.isNaN(diff)) return null;
  if (diff <= 0) return 'EXPIRED';
  const days = Math.floor(diff / 86400000);
  const hours = Math.floor((diff % 86400000) / 3600000);
  if (days > 0) return `${days} ${t('shop.daysUnit')} ${hours} ${t('shop.hoursUnit')}`;
  const mins = Math.floor((diff % 3600000) / 60000);
  return `${hours} ${t('shop.hoursUnit')} ${mins} ${t('shop.minsUnit')}`;
}

function rarityLabel(rarity: string, t: (k: string) => string): string {
  const key = rarity.toLowerCase();
  if (key === 'oddiy') return t('rarity.oddiy');
  if (key === 'noyob') return t('rarity.noyob');
  if (key === 'epik') return t('rarity.epik');
  if (key === 'afsonaviy') return t('rarity.afsonaviy');
  if (key === 'mythic') return t('rarity.mythic');
  if (key === 'limited') return t('rarity.limited');
  return rarity;
}

function categoryLabel(cat: ShopCategory, t: (k: string) => string): string {
  return t(`shop.cat.${cat}`);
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
  const [globalSale, setGlobalSale] = useState<GlobalSaleConfig>(() => loadGlobalSale());
  const [nowMs, setNowMs] = useState(() => Date.now());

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
      toast(t('shop.loadError'), 'error');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
    fetchGlobalSale().then(setGlobalSale).catch(() => {});
    const onSaleChanged = () => setGlobalSale(loadGlobalSale());
    window.addEventListener(SALE_CHANGED_EVENT, onSaleChanged);
    const tick = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => {
      window.removeEventListener(SALE_CHANGED_EVENT, onSaleChanged);
      window.clearInterval(tick);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const saleActive = isSaleActive(globalSale, nowMs);
  const saleRemainingMs = getRemainingSaleMs(globalSale, nowMs);
  const skinSalePct = getSalePercentForScope('skins', globalSale, nowMs);
  const dropSalePct = getSalePercentForScope('drops', globalSale, nowMs);

  const equippedId = mine.equipped['skeleton_skin'];
  const yadroBalance = wallet?.balance ?? 0;
  const coinsBalance = myDropData.coins_balance ?? wallet?.coins_balance ?? 0;

  // Top 3 most expensive skins from the loaded catalog
  const topExpensiveSkins = useMemo(() => {
    return [...items]
      .sort((a, b) => b.price - a.price)
      .slice(0, 3);
  }, [items]);

  function redirectToTopUp(kind: 'yadro' | 'coins') {
    setOpeningChest(null);
    setDropResult(null);
    setDropError(null);
    setTryItem(null);
    setTab('products');
    setProductCat(kind === 'yadro' ? 'premium_currency' : 'coins');
    toast(kind === 'yadro' ? t('shop.shortYadroToast') : t('shop.shortCoinsToast'), 'error');
  }

  async function handleBuy(item: ShopItem) {
    const finalPrice = applySalePrice(item.price, 'skins', globalSale, nowMs);
    if (yadroBalance < finalPrice) {
      redirectToTopUp('yadro');
      return;
    }
    setBusyId(item.id);
    try {
      await purchaseItemChecked(item.id);
      toast(`${item.name} — ${t('shop.boughtToast')}`, 'success');
      await Promise.all([load(), refresh()]);
    } catch (e) {
      const msg = (e as Error).message || t('shop.buyError');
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
      toast(`${item.name} — ${t('shop.equippedToast')}`, 'success');
      await Promise.all([load(), refresh()]);
    } catch (e) {
      toast((e as Error).message || t('shop.equipError'), 'error');
    } finally {
      setBusyId(null);
    }
  }

  async function handleOpenDrop(chest: DropConfig, payWith: 'yadro' | 'coins') {
    if (payWith === 'coins') {
      const needCoins = chest.cost_coins != null ? applySalePrice(chest.cost_coins, 'drops', globalSale, nowMs) : null;
      if (needCoins != null && coinsBalance < needCoins) {
        redirectToTopUp('coins');
        return;
      }
    } else {
      const needYadro = chest.cost_yadro != null ? applySalePrice(chest.cost_yadro, 'drops', globalSale, nowMs) : null;
      if (needYadro != null && yadroBalance < needYadro) {
        redirectToTopUp('yadro');
        return;
      }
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
      const msg = (e as Error).message || t('shop.openDropError');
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

  const rankLabels = [t('shop.topRank1'), t('shop.topRank2'), t('shop.topRank3')];
  const rankAccents = ['#EAB308', '#C084FC', '#38BDF8'];

  return (
    <div className="space-y-5 sm:space-y-6 overflow-x-clip">
      {/* Header with YADRO + TANGA Balances side-by-side */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 sm:gap-4">
        <div className="min-w-0">
          <h1 className="font-display text-3xl sm:text-5xl font-extrabold uppercase text-[#F5F2EB] leading-none">
            {t('shop.title')}
          </h1>
          <p className="text-xs sm:text-sm text-[#9398A6] mt-1.5 font-mono tabular-nums">
            {drops.length} {t('shop.metaChests')} · {products.length} {t('shop.metaProducts')} · {items.length} {t('shop.metaSkins')}
          </p>
        </div>

        <div className="grid grid-cols-2 sm:flex items-center gap-2.5 sm:gap-3 shrink-0">
          <div className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl bg-[#111318] border border-[#FF5C1A]/30">
            <CurrencyIcon size={18} />
            <div className="leading-none min-w-0">
              <div className="text-[10px] font-mono text-[#9398A6]">{t('shop.yadroLabel')}</div>
              <div className="font-mono text-sm sm:text-base font-bold text-[#F5F2EB] tabular-nums mt-0.5 truncate">
                {yadroBalance.toLocaleString()}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl bg-[#111318] border border-[#EAB308]/35">
            <Coins className="w-4 h-4 sm:w-5 sm:h-5 text-[#EAB308] shrink-0" />
            <div className="leading-none min-w-0">
              <div className="text-[10px] font-mono text-[#EAB308]">{t('shop.coinsLabel')}</div>
              <div className="font-mono text-sm sm:text-base font-bold text-[#F5F2EB] tabular-nums mt-0.5 truncate">
                {coinsBalance.toLocaleString()}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Live Global Sale Banner */}
      {saleActive && (
        <div className="rounded-2xl bg-gradient-to-r from-[#FF5C1A]/20 via-[#19130F] to-[#EAB308]/18 border border-[#FF5C1A]/45 px-4 sm:px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[#FF5C1A] text-[#09090B] flex items-center justify-center shrink-0">
              <Flame className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-display text-xl sm:text-2xl font-extrabold uppercase text-[#F5F2EB] leading-none">
                  {globalSale.title}
                </span>
                <span className="px-2 py-0.5 rounded bg-[#EAB308] text-[#09090B] font-mono text-xs font-extrabold">
                  -{globalSale.percent}%
                </span>
              </div>
              <p className="text-xs text-[#FDBA74] mt-0.5">{t('sale.applied')}</p>
            </div>
          </div>
          {saleRemainingMs !== null && (
            <div className="shrink-0 font-mono text-xs sm:text-sm font-bold text-[#FDE047] bg-[#09090B]/65 border border-[#EAB308]/35 rounded-xl px-3.5 py-2 tabular-nums text-center">
              {t('sale.endsIn')}: {formatSaleCountdown(saleRemainingMs)}
            </div>
          )}
        </div>
      )}

      {/* Primary Section Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 sm:gap-3">
        <div className="inline-flex p-1 rounded-lg bg-[#111318] border border-white/[0.08] overflow-x-auto no-scrollbar max-w-full">
          {([
            { id: 'drops', label: `${t('shop.tabDrops')} (${drops.length})` },
            { id: 'products', label: `${t('shop.tabProducts')} (${products.length})` },
            { id: 'shop', label: `${t('shop.tabSkins')} (${items.length})` },
            { id: 'inventory', label: `${t('shop.tabInventory')} (${mine.owned.length + myDropData.inventory.length})` }
          ] as const).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setTab(item.id);
                setVisibleLimit(item.id === 'inventory' ? 48 : 24);
              }}
              className={`min-h-[38px] px-3 sm:px-4 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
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
            placeholder={t('shop.searchPlaceholder')}
            className="w-full sm:w-52 min-h-[40px] px-3.5 py-2 rounded-lg bg-[#111318] border border-white/[0.08] focus:border-[#FF5C1A] outline-none text-xs text-[#F5F2EB] placeholder:text-[#6E7382]"
          />
        )}
      </div>

      {/* DROP SYSTEM TAB */}
      {tab === 'drops' && (
        <div className="space-y-6">
          <div className="rounded-xl bg-[#111318] border border-white/[0.08] px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-[#9398A6]">
            <span>{t('shop.fairDropNotice')}</span>
            <button
              type="button"
              onClick={() => setTab('products')}
              className="text-[#FF8047] font-semibold hover:underline whitespace-nowrap text-left sm:text-right cursor-pointer"
            >
              {t('shop.goToDirectBuy')}
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5 sm:gap-6">
            {drops.map((chest) => {
              const odds = computeRarityOdds(chest.rarity_weights, chest.rewards);
              const rawLeft = formatTimeLeft(chest.ends_at, t);
              const left = rawLeft === 'EXPIRED' ? t('shop.expiredShort') : rawLeft;
              const yadroFinal = chest.cost_yadro != null ? applySalePrice(chest.cost_yadro, 'drops', globalSale, nowMs) : null;
              const coinsFinal = chest.cost_coins != null ? applySalePrice(chest.cost_coins, 'drops', globalSale, nowMs) : null;
              const canYadro = yadroFinal != null && yadroBalance >= yadroFinal;
              const canCoins = coinsFinal != null && coinsBalance >= coinsFinal;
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
                        {chest.is_event ? t('shop.eventChest') : t('shop.standardChest')}
                      </span>
                      <button
                        type="button"
                        onClick={() => setOddsChest(chest)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-black/75 border border-white/15 text-[#F5F2EB] hover:bg-black transition-colors cursor-pointer"
                      >
                        <Info className="w-3 h-3" /> {t('shop.oddsBtn')}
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

                    <div className="mt-auto space-y-2 pt-2">
                      {chest.cost_yadro != null && yadroFinal != null && (
                        <button
                          type="button"
                          onClick={() => handleOpenDrop(chest, 'yadro')}
                          className={`w-full min-h-[44px] py-2.5 rounded-lg text-xs font-extrabold uppercase tracking-wider transition-colors flex items-center justify-center gap-2 cursor-pointer ${
                            canYadro
                              ? 'bg-[#FF5C1A] hover:bg-[#FF7036] text-[#09090B]'
                              : 'bg-[#FF5C1A]/20 hover:bg-[#FF5C1A]/30 border border-[#FF5C1A]/45 text-[#FDBA74]'
                          }`}
                        >
                          <Flame className="w-4 h-4 shrink-0" />
                          <span>
                            {canYadro ? t('shop.openWith') : t('shop.getYadro')} ·{' '}
                            {dropSalePct > 0 && yadroFinal < chest.cost_yadro && (
                              <span className="line-through opacity-65 mr-1">{chest.cost_yadro}</span>
                            )}
                            {yadroFinal} {canYadro ? t('shop.yadroLabel') : ''}
                          </span>
                        </button>
                      )}
                      {chest.cost_coins != null && coinsFinal != null && (
                        <button
                          type="button"
                          onClick={() => handleOpenDrop(chest, 'coins')}
                          className={`w-full min-h-[44px] py-2.5 rounded-lg text-xs font-bold uppercase tracking-wider transition-colors flex items-center justify-center gap-2 cursor-pointer ${
                            canCoins
                              ? 'bg-white/[0.08] hover:bg-white/[0.14] text-[#F5F2EB]'
                              : 'bg-[#FBBF24]/10 hover:bg-[#FBBF24]/20 border border-[#FBBF24]/35 text-[#FDE68A]'
                          }`}
                        >
                          <Coins className="w-4 h-4 text-[#FBBF24] shrink-0" />
                          <span>
                            {canCoins ? t('shop.openWith') : t('shop.getCoins')} ·{' '}
                            {dropSalePct > 0 && coinsFinal < chest.cost_coins && (
                              <span className="line-through opacity-65 mr-1">{chest.cost_coins}</span>
                            )}
                            {coinsFinal} {canCoins ? t('shop.coinsLabel') : ''}
                          </span>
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
          {/* In-Section Dual Balance Bar (YADRO + TANGA right at top of Shop section!) */}
          <div className="rounded-xl bg-[#111318] border border-white/[0.08] px-4 py-3 flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs text-[#C4C8D4]">
            <div className="flex items-center gap-2.5 min-w-0">
              <CreditCard className="w-4 h-4 text-[#EAB308] shrink-0" />
              <span className="leading-snug">{t('shop.paymentsSoonNotice')}</span>
            </div>
            <div className="flex items-center gap-3 shrink-0 font-mono tabular-nums">
              <span className="inline-flex items-center gap-1.5 text-[#F5F2EB] font-bold whitespace-nowrap">
                <CurrencyIcon size={14} /> {yadroBalance.toLocaleString()} {t('shop.yadroLabel')}
              </span>
              <span className="text-white/20">·</span>
              <span className="inline-flex items-center gap-1.5 text-[#EAB308] font-bold whitespace-nowrap">
                <Coins className="w-3.5 h-3.5" /> {coinsBalance.toLocaleString()} {t('shop.coinsLabel')}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1 p-1 rounded-lg bg-[#111318] border border-white/[0.08] overflow-x-auto no-scrollbar">
            <button
              type="button"
              onClick={() => setProductCat('all')}
              className={`min-h-[36px] px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                productCat === 'all' ? 'bg-white/10 text-[#F5F2EB]' : 'text-[#9398A6] hover:text-[#F5F2EB]'
              }`}
            >
              {t('shop.allFilter')}
            </button>
            {SHOP_CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setProductCat(cat)}
                className={`min-h-[36px] px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                  productCat === cat ? 'bg-white/10 text-[#F5F2EB]' : 'text-[#9398A6] hover:text-[#F5F2EB]'
                }`}
              >
                {categoryLabel(cat, t)}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 sm:gap-5">
            {filteredProducts.map((prod) => {
              const baseUzs = getProductBaseMinor(prod, 'UZS');
              const effectivePct = getEffectiveDiscountPercent(prod.discount_percent, 'products', globalSale, nowMs);
              const finalUzs = computeDiscountedMinor(baseUzs, effectivePct);
              const finalUsd = computeDiscountedMinor(getProductBaseMinor(prod, 'USD'), effectivePct);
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
                      <div className="text-[#9398A6]">{categoryLabel(prod.category, t)}</div>
                      {effectivePct > 0 && (
                        <div className="text-[#4ADE80] font-bold mt-0.5">-{effectivePct}%</div>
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
                        {effectivePct > 0 && (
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
                      className="w-full min-h-[44px] py-2.5 rounded-lg bg-[#FF5C1A] hover:bg-[#FF7036] text-[#09090B] text-xs font-extrabold uppercase tracking-wider transition-colors cursor-pointer"
                    >
                      {t('shop.buyNow')}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* SKELETON SKINS TAB */}
      {tab === 'shop' && (
        <div className="space-y-6">
          {/* Featured Showcase: TOP 3 Most Expensive Skins from Catalog */}
          {!loading && topExpensiveSkins.length > 0 && rarityFilter === 'all' && !searchQuery.trim() && (
            <section className="space-y-3">
              <div className="flex flex-wrap items-end justify-between gap-2">
                <div>
                  <div className="inline-flex items-center gap-1.5 text-[11px] font-mono font-bold uppercase tracking-wider text-[#EAB308]">
                    <Crown className="w-3.5 h-3.5" />
                    {t('shop.topSkinsTitle')}
                  </div>
                  <p className="text-xs text-[#9398A6] mt-0.5">{t('shop.topSkinsSub')}</p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-5">
                {topExpensiveSkins.map((item, idx) => {
                  const owned = mine.owned.includes(item.id);
                  const equipped = equippedId === item.id;
                  const accent = rankAccents[idx] ?? '#EAB308';
                  const color = RARITY_COLORS[item.rarity] ?? accent;
                  const finalPrice = applySalePrice(item.price, 'skins', globalSale, nowMs);
                  const hasDiscount = skinSalePct > 0 && finalPrice < item.price;
                  const canAfford = yadroBalance >= finalPrice;

                  return (
                    <div
                      key={item.id}
                      className="flex flex-col rounded-2xl bg-gradient-to-b from-[#171822] to-[#111318] border overflow-hidden transition-transform duration-200 hover:-translate-y-0.5"
                      style={{ borderColor: equipped ? '#FF5C1A' : `${accent}55` }}
                    >
                      <div className="relative h-[196px] flex items-center justify-center bg-[#09090B] surface-grid overflow-hidden">
                        <div
                          className="absolute w-36 h-36 rounded-full blur-2xl opacity-25 pointer-events-none"
                          style={{ backgroundColor: color }}
                        />
                        <div className="relative z-10">
                          <SkeletonPreview config={item.config} size={156} />
                        </div>
                        <div className="absolute top-3 inset-x-3 flex items-center justify-between gap-2 text-[11px] font-mono">
                          <span
                            className="px-2 py-0.5 rounded bg-[#09090B]/90 border font-extrabold uppercase"
                            style={{ borderColor: `${accent}60`, color: accent }}
                          >
                            {rankLabels[idx]}
                          </span>
                          <button
                            type="button"
                            onClick={() => setTryItem(item)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#09090B]/85 border border-white/15 text-[#F5F2EB] hover:bg-black transition-colors cursor-pointer"
                          >
                            <Eye className="w-3 h-3" /> {t('shop.previewBtn')}
                          </button>
                        </div>
                      </div>

                      <div className="p-4 flex flex-col flex-1 gap-3">
                        <div className="min-w-0">
                          <div className="text-[11px] font-mono uppercase font-bold" style={{ color }}>
                            {rarityLabel(item.rarity, t)}
                          </div>
                          <h3 className="font-display text-2xl font-extrabold uppercase text-[#F5F2EB] leading-tight truncate mt-0.5">
                            {item.name}
                          </h3>
                          <p className="text-xs text-[#9398A6] mt-1 line-clamp-2">{item.description}</p>
                        </div>

                        <div className="mt-auto pt-3 border-t border-white/[0.07] flex items-center justify-between gap-3">
                          <div className="flex items-center gap-1.5 font-mono text-sm font-bold text-[#EAB308] tabular-nums">
                            <CurrencyIcon size={16} />
                            {hasDiscount && (
                              <span className="text-xs text-[#6E7382] line-through font-normal">
                                {item.price.toLocaleString()}
                              </span>
                            )}
                            <span>{finalPrice.toLocaleString()}</span>
                            {hasDiscount && (
                              <span className="text-[10px] font-extrabold text-[#4ADE80]">-{skinSalePct}%</span>
                            )}
                          </div>
                          {equipped ? (
                            <span className="px-3 py-1.5 rounded-lg bg-[#FF5C1A]/15 text-[#FF8047] text-xs font-bold uppercase tracking-wider">
                              {t('shop.equipped')}
                            </span>
                          ) : owned ? (
                            <button
                              type="button"
                              disabled={busyId === item.id}
                              onClick={() => handleEquip(item)}
                              className="min-h-[38px] px-3.5 py-1.5 rounded-lg border border-white/15 text-[#F5F2EB] hover:bg-white/[0.05] text-xs font-semibold transition-colors cursor-pointer"
                            >
                              {busyId === item.id ? '...' : t('shop.equip')}
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={busyId === item.id}
                              onClick={() => handleBuy(item)}
                              className={`min-h-[38px] px-4 py-1.5 rounded-lg text-xs font-bold uppercase tracking-wider transition-colors cursor-pointer ${
                                canAfford
                                  ? 'bg-[#FF5C1A] hover:bg-[#FF7036] text-[#09090B]'
                                  : 'bg-[#FF5C1A]/20 hover:bg-[#FF5C1A]/30 border border-[#FF5C1A]/45 text-[#FDBA74]'
                              }`}
                            >
                              {busyId === item.id ? '...' : canAfford ? t('shop.buy') : t('shop.getYadro')}
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* Rarity Filter Strip */}
          <div className="flex items-center gap-1 p-1 rounded-lg bg-[#111318] border border-white/[0.08] overflow-x-auto no-scrollbar">
            <button
              type="button"
              onClick={() => { setRarityFilter('all'); setVisibleLimit(24); }}
              className={`min-h-[36px] px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                rarityFilter === 'all' ? 'bg-white/10 text-[#F5F2EB]' : 'text-[#9398A6] hover:text-[#F5F2EB]'
              }`}
            >
              {t('shop.allFilter')}
            </button>
            {RARITIES.map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => { setRarityFilter(r); setVisibleLimit(24); }}
                className={`min-h-[36px] px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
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
                title={t('shop.noSkinsTitle')}
                sub={t('shop.noSkinsSub')}
              />
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 sm:gap-5">
                {visibleSkins.map((item) => {
                  const owned = mine.owned.includes(item.id);
                  const equipped = equippedId === item.id;
                  const color = RARITY_COLORS[item.rarity] ?? '#9CA3AF';
                  const rawLeft = formatTimeLeft(item.available_until, t);
                  const expired = rawLeft === 'EXPIRED';
                  const left = expired ? t('shop.expiredShort') : rawLeft;
                  const finalPrice = applySalePrice(item.price, 'skins', globalSale, nowMs);
                  const hasDiscount = skinSalePct > 0 && finalPrice < item.price;
                  const canAfford = yadroBalance >= finalPrice;

                  return (
                    <div
                      key={item.id}
                      className="flex flex-col rounded-xl bg-[#111318] border overflow-hidden transition-colors"
                      style={{ borderColor: equipped ? '#FF5C1A' : 'rgba(255,255,255,0.08)' }}
                    >
                      <div className="relative h-[180px] flex items-center justify-center bg-[#0B0C10] surface-grid overflow-hidden">
                        <div className="absolute w-32 h-32 rounded-full blur-2xl opacity-20 pointer-events-none" style={{ backgroundColor: color }} />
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
                            className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[#09090B]/80 border border-white/10 text-[#C4C8D4] hover:text-[#F5F2EB] transition-colors cursor-pointer"
                          >
                            <Eye className="w-3 h-3" /> {t('shop.previewBtn')}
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
                            {item.price === 0 ? (
                              t('common.free')
                            ) : (
                              <>
                                {hasDiscount && (
                                  <span className="text-xs text-[#6E7382] line-through font-normal">
                                    {item.price.toLocaleString()}
                                  </span>
                                )}
                                <span>{finalPrice.toLocaleString()}</span>
                              </>
                            )}
                          </div>
                          {equipped ? (
                            <span className="px-3 py-1.5 rounded-lg bg-[#FF5C1A]/15 text-[#FF8047] text-xs font-bold uppercase tracking-wider">
                              {t('shop.equipped')}
                            </span>
                          ) : owned ? (
                            <button
                              type="button"
                              disabled={busyId === item.id}
                              onClick={() => handleEquip(item)}
                              className="min-h-[38px] px-3.5 py-1.5 rounded-lg border border-white/15 text-[#F5F2EB] hover:bg-white/[0.05] text-xs font-semibold transition-colors cursor-pointer"
                            >
                              {busyId === item.id ? '...' : t('shop.equip')}
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={busyId === item.id || expired}
                              onClick={() => handleBuy(item)}
                              className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-bold uppercase tracking-wider transition-colors cursor-pointer ${
                                expired
                                  ? 'bg-white/[0.06] text-[#6E7382] cursor-not-allowed'
                                  : canAfford
                                  ? 'bg-[#FF5C1A] hover:bg-[#FF7036] text-[#09090B]'
                                  : 'bg-[#FF5C1A]/20 hover:bg-[#FF5C1A]/30 border border-[#FF5C1A]/45 text-[#FDBA74]'
                              }`}
                            >
                              {busyId === item.id ? '...' : expired ? t('shop.expiredShort') : canAfford ? t('shop.buy') : t('shop.getYadro')}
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
                    className="min-h-[44px] px-6 py-3 rounded-xl bg-[#111318] border border-white/[0.12] hover:border-[#FF5C1A] text-sm font-semibold text-[#F5F2EB] transition-colors font-mono tabular-nums cursor-pointer"
                  >
                    {t('shop.showMore')} ({filteredSkins.length - visibleSkins.length} {t('shop.remainingCount')})
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* COMBINED INVENTORY TAB */}
      {tab === 'inventory' && (
        <div className="space-y-6">
          {myDropData.inventory.length > 0 && (
            <div className="space-y-3">
              <h2 className="font-display text-2xl font-bold uppercase text-[#F5F2EB]">
                {t('shop.dropCollection')} ({myDropData.inventory.length})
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

          <div className="space-y-3">
            <h2 className="font-display text-2xl font-bold uppercase text-[#F5F2EB]">
              {t('shop.skeletonSkins')} ({mine.owned.length})
            </h2>
            {visibleSkins.length === 0 ? (
              <div className="bg-[#111318] border border-white/[0.08] rounded-xl">
                <EmptyState
                  icon={<ShoppingBag className="w-5 h-5" />}
                  title={t('shop.noOwnedSkinsTitle')}
                  sub={t('shop.noOwnedSkinsSub')}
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
                        <div className="text-xs font-mono font-bold text-[#FF8047] uppercase">{t('shop.equipped')}</div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleEquip(item)}
                          className="w-full min-h-[40px] py-2 rounded-lg border border-white/15 text-xs font-semibold text-[#F5F2EB] hover:bg-white/[0.06] cursor-pointer"
                        >
                          {t('shop.equip')}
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
              <div className="flex items-center gap-2 min-w-0">
                <Sparkles className="w-4 h-4 shrink-0" style={{ color: RARITY_COLORS[tryItem.rarity] ?? '#FF5C1A' }} />
                <span className="font-display text-2xl font-bold uppercase text-[#F5F2EB] truncate">{tryItem.name}</span>
              </div>
              <button
                type="button"
                aria-label={t('common.close')}
                onClick={() => setTryItem(null)}
                className="p-1.5 rounded-lg text-[#9398A6] hover:text-[#F5F2EB] hover:bg-white/[0.06] cursor-pointer shrink-0"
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
                  {tryItem.price === 0 ? (
                    t('common.free')
                  ) : (() => {
                    const tryFinal = applySalePrice(tryItem.price, 'skins', globalSale, nowMs);
                    return (
                      <>
                        {skinSalePct > 0 && tryFinal < tryItem.price && (
                          <span className="text-xs text-[#6E7382] line-through font-normal">
                            {tryItem.price.toLocaleString()}
                          </span>
                        )}
                        <span>{tryFinal.toLocaleString()} {t('shop.yadroLabel')}</span>
                      </>
                    );
                  })()}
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
                className="w-full min-h-[46px] py-3 rounded-lg bg-[#FF5C1A] hover:bg-[#FF7036] disabled:bg-white/[0.08] disabled:text-[#6E7382] text-[#09090B] text-sm font-bold uppercase tracking-wider transition-colors cursor-pointer"
              >
                {equippedId === tryItem.id
                  ? t('shop.currentlyEquipped')
                  : mine.owned.includes(tryItem.id)
                  ? t('shop.equipThisSkin')
                  : yadroBalance < applySalePrice(tryItem.price, 'skins', globalSale, nowMs)
                  ? t('shop.goToGetYadro')
                  : t('shop.buyNow')}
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
