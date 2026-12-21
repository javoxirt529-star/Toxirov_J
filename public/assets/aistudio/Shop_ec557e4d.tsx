import { useEffect, useState } from 'react';
import type { Profile } from '../App';
import type { Wallet } from '../lib/wallet';
import {
  fetchShopCatalog,
  fetchMyItems,
  purchaseItemChecked,
  equipItem,
  RARITY_COLORS,
  RARITIES,
  type ShopItem,
  type MyItems
} from '../lib/shop';
import { SkeletonPreview } from '../components/SkeletonPreview';
import { CurrencyIcon } from '../components/CurrencyIcon';
import { useToast } from '../components/Toast';
import { EmptyState } from '../components/EmptyState';
import { useT } from '../i18n';
import { ShopIcon, ClockIcon } from '../components/Icons';

interface Props {
  profile: Profile;
  wallet: Wallet | null;
  refresh: () => Promise<void>;
}

type Tab = 'shop' | 'inventory';
type RarityFilter = 'all' | string;

function timeLeft(until: string): string {
  const ms = new Date(until).getTime() - Date.now();
  if (ms <= 0) return '0s';
  const d = Math.floor(ms / 86400000);
  const h = Math.floor((ms % 86400000) / 3600000);
  if (d > 0) return `${d}kun ${h}soat`;
  const m = Math.floor((ms % 3600000) / 60000);
  if (h > 0) return `${h}soat ${m}daqiqa`;
  return `${m}daqiqa`;
}

function isNew(item: ShopItem): boolean {
  if (!item.created_at) return false;
  return Date.now() - new Date(item.created_at).getTime() < 7 * 86400000;
}

export function Shop({ profile: _profile, wallet, refresh }: Props) {
  const { t } = useT();
  const toast = useToast();
  const [tab, setTab] = useState<Tab>('shop');
  const [catalog, setCatalog] = useState<ShopItem[]>([]);
  const [my, setMy] = useState<MyItems>({ owned: [], equipped: {} });
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [rarityFilter, setRarityFilter] = useState<RarityFilter>('all');
  const [tryItem, setTryItem] = useState<ShopItem | null>(null);

  async function loadAll() {
    const [cat, items] = await Promise.all([fetchShopCatalog(), fetchMyItems()]);
    setCatalog(cat);
    setMy(items);
    setLoading(false);
  }

  useEffect(() => {
    loadAll();
  }, [wallet]);

  async function handleBuy(item: ShopItem) {
    setBusyId(item.id);
    try {
      const res = await purchaseItemChecked(item.id);
      toast(`${item.name} sotib olindi!`, 'success', '🛒');
      if (item.price > 0) toast(`-${item.price} YADRO`, 'success', '💎');
      await loadAll();
      await refresh();
      void res;
    } catch (e) {
      toast((e as Error).message, 'error');
    } finally {
      setBusyId(null);
    }
  }

  async function handleEquip(item: ShopItem) {
    setBusyId(item.id);
    try {
      await equipItem(item.id);
      toast(`${item.name} kiyildi!`, 'success', '✨');
      await loadAll();
    } catch (e) {
      toast((e as Error).message, 'error');
    } finally {
      setBusyId(null);
    }
  }

  const allSkins = catalog.filter((c) => c.kind === 'skeleton_skin');
  const maxPrice = allSkins.reduce((m, s) => Math.max(m, s.price), 0);
  const balance = wallet?.balance ?? 0;
  const equippedSkinId = my.equipped['skeleton_skin'];

  const skins = rarityFilter === 'all' ? allSkins : allSkins.filter((s) => s.rarity === rarityFilter);
  const shown = tab === 'shop' ? skins : skins.filter((s) => my.owned.includes(s.id));

  const rarityLabel = (r: string): string => {
    const map: Record<string, string> = {
      Oddiy: 'rarity.oddij',
      Noyob: 'rarity.noyob',
      Epik: 'rarity.epik',
      Afsonaviy: 'rarity.afsonaviy',
      mythic: 'rarity.mythic',
      limited: 'rarity.limited'
    };
    return map[r] ? t(map[r]) : r;
  };

  return (
    <div className="page grain">
      <div className="page-head mb-24">
        <div className="page-title">
          <ShopIcon size={28} className="mr-2 text-orange" />
          {t('shop.title')}
        </div>
        <div className="page-sub">
          {t('shop.subtitle')} · <span className="text-orange font-bold">{t('shop.balance')}: {balance} YADRO</span>
        </div>
      </div>

      <div className="tabs-premium mb-18">
        <button className={`tab ${tab === 'shop' ? 'active' : ''}`} onClick={() => setTab('shop')}>{t('shop.shopTab')}</button>
        <button className={`tab ${tab === 'inventory' ? 'active' : ''}`} onClick={() => setTab('inventory')}>{t('shop.inventoryTab')} ({my.owned.length})</button>
      </div>

      {tab === 'shop' && (
        <div className="tabs-premium mb-18" style={{ background: 'transparent', border: 'none', padding: 0 }}>
          <button className={`tab ${rarityFilter === 'all' ? 'active' : ''}`} onClick={() => setRarityFilter('all')} style={{ padding: '8px 18px', fontSize: 12 }}>{t('battles.all')}</button>
          {RARITIES.map((r) => {
            const c = RARITY_COLORS[r] ?? '#a8988a';
            const active = rarityFilter === r;
            return (
              <button
                key={r}
                className={`tab ${active ? 'active' : ''}`}
                onClick={() => setRarityFilter(r)}
                style={active ? {} : { color: c, opacity: 0.7, padding: '8px 18px', fontSize: 12 }}
              >
                {rarityLabel(r)}
              </button>
            );
          })}
        </div>
      )}

      {loading ? (
        <div className="section-panel">
          <EmptyState emoji="⏳" title={t('common.loading')} />
        </div>
      ) : shown.length === 0 ? (
        <div className="section-panel">
          <EmptyState emoji="🎒" title={t('shop.inventoryEmpty')} sub={t('shop.inventoryEmptySub')} />
        </div>
      ) : (
        <div className="grid grid-auto">
          {shown.map((item) => {
            const owned = my.owned.includes(item.id);
            const equipped = equippedSkinId === item.id;
            const rarityColor = RARITY_COLORS[item.rarity] ?? '#a8988a';
            const canAfford = balance >= item.price;
            const limited = !!item.available_until;
            const expired = limited && new Date(item.available_until!).getTime() < Date.now();
            const newest = isNew(item);
            const expensive = item.price === maxPrice && maxPrice > 0;
            return (
              <div
                key={item.id}
                className="card hoverable gold"
                style={{ borderColor: rarityColor + '40', textAlign: 'center', position: 'relative' }}
              >
                {/* badges */}
                <div style={{ position: 'absolute', top: 12, left: 12, display: 'flex', flexDirection: 'column', gap: 6, zIndex: 10 }}>
                  {newest && <span className="badge badge-green tiny uppercase font-bold">YANGI</span>}
                  {limited && <span className="badge badge-orange tiny uppercase font-bold">LIMITED</span>}
                  {expensive && <span className="badge tiny uppercase font-bold" style={{ background: 'rgba(251,191,36,0.15)', color: 'var(--gold)' }}>PREMIUM</span>}
                </div>

                <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 12, marginTop: 24, position: 'relative' }}>
                  <div style={{ position: 'absolute', inset: 0, background: `radial-gradient(circle, ${rarityColor}15, transparent 70%)`, pointerEvents: 'none' }} />
                  <SkeletonPreview config={item.config} size={120} />
                </div>

                <h3 style={{ fontWeight: 900, fontSize: 16, color: '#fff', marginBottom: 4 }}>{item.name}</h3>

                <div className="diff-badge mb-3" style={{ color: rarityColor, margin: '0 auto' }}>
                  {rarityLabel(item.rarity)}
                </div>

                <p className="tiny text-dim font-bold uppercase letter-spacing-1 mb-4" style={{ minHeight: 34, lineHeight: 1.4 }}>{item.description}</p>

                {limited && !expired && (
                  <div className="tiny font-bold mb-4" style={{ color: 'var(--green)' }}>
                    <ClockIcon size={12} className="mr-1" /> {timeLeft(item.available_until!)}
                  </div>
                )}
                {expired && (
                  <div className="tiny font-bold mb-4 text-red">{t('shop.expired')}</div>
                )}

                <div className="col gap-2">
                  <button
                    className="btn btn-ghost btn-block btn-sm rounded-full"
                    onClick={() => setTryItem(item)}
                  >
                    SINASH
                  </button>

                  {equipped ? (
                    <button className="btn btn-ghost btn-block btn-sm rounded-full" disabled style={{ background: 'rgba(74,222,128,0.1)', color: 'var(--green)', borderColor: 'rgba(74,222,128,0.2)' }}>
                      {t('shop.equipped')}
                    </button>
                  ) : owned ? (
                    <button
                      className="btn btn-primary btn-block btn-sm rounded-full"
                      disabled={busyId === item.id}
                      onClick={() => handleEquip(item)}
                    >
                      {busyId === item.id ? '...' : t('shop.equip')}
                    </button>
                  ) : expired ? (
                    <button className="btn btn-ghost btn-block btn-sm rounded-full" disabled>{t('shop.soldout')}</button>
                  ) : (
                    <button
                      className={`btn ${canAfford ? 'btn-gold' : 'btn-ghost'} btn-block btn-sm rounded-full`}
                      disabled={busyId === item.id || !canAfford}
                      onClick={() => handleBuy(item)}
                    >
                      {busyId === item.id ? '...' : (
                        <span className="flex items-center center gap-1">
                          {item.price === 0 ? t('shop.buy') : <>{item.price} <CurrencyIcon size={14} /></>}
                        </span>
                      )}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Try-it modal */}
      {tryItem && (
        <div className="setup-wrap" style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.9)', zIndex: 200, display: 'grid', placeItems: 'center', padding: 20 }} onClick={() => setTryItem(null)}>
          <div className="section-panel gold-panel text-center" style={{ maxWidth: 400, width: '100%' }} onClick={(e) => e.stopPropagation()}>
            <h2 className="raid-name mb-2">{tryItem.name}</h2>
            <div className="diff-badge mb-6" style={{ color: RARITY_COLORS[tryItem.rarity] }}>{rarityLabel(tryItem.rarity)}</div>

            <div style={{ display: 'flex', justifyContent: 'center', margin: '24px 0', background: 'rgba(0,0,0,0.3)', borderRadius: 20, padding: 20 }}>
              <SkeletonPreview config={tryItem.config} size={220} large />
            </div>

            <p className="text-dim mb-8 line-height-1.6">{tryItem.description}</p>

            <button className="btn btn-primary btn-block rounded-full" onClick={() => setTryItem(null)}>ORQAGA QAYTISH</button>
          </div>
        </div>
      )}

      <div className="section-panel mt-24 text-center">
        <p className="text-dim small font-bold uppercase letter-spacing-1">
          {t('shop.defaultNote')}
        </p>
      </div>
    </div>
  );
}
