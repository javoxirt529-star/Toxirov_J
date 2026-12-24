import { useEffect, useState } from 'react';
import { Gift, Plus, Trash2, X } from 'lucide-react';
import {
  adminDeleteDropReward,
  adminToggleShopProduct,
  adminUpsertDropConfig,
  adminUpsertDropReward,
  fetchAdminDropsSummary,
  type AdminDropsSummary
} from '../lib/admin';
import {
  DROP_RARITIES,
  DROP_RARITY_ORDER,
  REWARD_TYPE_LABELS,
  computeRarityOdds,
  type DropConfig,
  type DropRarity,
  type DropReward,
  type DropRewardType
} from '../lib/drops';
import { SHOP_CATEGORY_LABELS, formatMinorMoney } from '../lib/payments';
import { useToast } from './Toast';

const REWARD_TYPES: DropRewardType[] = [
  'coins',
  'yadro',
  'xp',
  'core',
  'effect',
  'item',
  'collectible',
  'skin'
];

export function AdminDropsPanel() {
  const toast = useToast();
  const [data, setData] = useState<AdminDropsSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedDropId, setSelectedDropId] = useState<string>('');
  const [editingDrop, setEditingDrop] = useState<{
    id: string;
    name: string;
    description: string;
    cost_yadro: string;
    cost_coins: string;
    weights: Record<DropRarity, number>;
    is_event: boolean;
    active: boolean;
    image_key: string;
  } | null>(null);
  const [editingReward, setEditingReward] = useState<{
    id: number;
    drop_id: string;
    rarity: DropRarity;
    reward_type: DropRewardType;
    name: string;
    description: string;
    amount: number;
    weight: number;
    is_limited: boolean;
  } | null>(null);
  const [saving, setSaving] = useState(false);

  async function load() {
    setLoading(true);
    try {
      const res = await fetchAdminDropsSummary();
      setData(res);
      if (!selectedDropId && res.configs.length > 0) {
        setSelectedDropId(res.configs[0].id);
      }
    } catch (e) {
      toast((e as Error).message || 'Drop ma’lumotlari yuklanmadi', 'error');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function openDropEditor(cfg?: DropConfig) {
    if (cfg) {
      setEditingDrop({
        id: cfg.id,
        name: cfg.name,
        description: cfg.description,
        cost_yadro: cfg.cost_yadro != null ? String(cfg.cost_yadro) : '',
        cost_coins: cfg.cost_coins != null ? String(cfg.cost_coins) : '',
        weights: {
          D: Number(cfg.rarity_weights.D ?? 0),
          C: Number(cfg.rarity_weights.C ?? 0),
          B: Number(cfg.rarity_weights.B ?? 0),
          A: Number(cfg.rarity_weights.A ?? 0),
          S: Number(cfg.rarity_weights.S ?? 0),
          SS: Number(cfg.rarity_weights.SS ?? 0)
        },
        is_event: cfg.is_event,
        active: cfg.active,
        image_key: cfg.image_key || 'common'
      });
    } else {
      setEditingDrop({
        id: `chest_${Date.now().toString().slice(-4)}`,
        name: 'Yangi Event Sanduq',
        description: 'Cheklangan vaqtli maxsus sanduq.',
        cost_yadro: '100',
        cost_coins: '',
        weights: { D: 40, C: 30, B: 18, A: 8, S: 3, SS: 1 },
        is_event: true,
        active: true,
        image_key: 'elite'
      });
    }
  }

  async function saveDropConfig() {
    if (!editingDrop) return;
    setSaving(true);
    try {
      await adminUpsertDropConfig({
        id: editingDrop.id,
        name: editingDrop.name,
        description: editingDrop.description,
        cost_yadro: editingDrop.cost_yadro.trim() ? Number(editingDrop.cost_yadro) : null,
        cost_coins: editingDrop.cost_coins.trim() ? Number(editingDrop.cost_coins) : null,
        rarity_weights: editingDrop.weights,
        is_event: editingDrop.is_event,
        active: editingDrop.active,
        image_key: editingDrop.image_key
      });
      toast('Sanduq saqlandi va jurnalga yozildi', 'success');
      setEditingDrop(null);
      await load();
    } catch (e) {
      toast((e as Error).message || 'Saqlashda xatolik', 'error');
    } finally {
      setSaving(false);
    }
  }

  function openRewardEditor(dropId: string, rw?: DropReward) {
    setEditingReward({
      id: rw?.id ?? 0,
      drop_id: dropId,
      rarity: rw?.rarity ?? 'B',
      reward_type: rw?.reward_type ?? 'yadro',
      name: rw?.name ?? '',
      description: rw?.description ?? '',
      amount: rw?.amount ?? 100,
      weight: rw?.weight ?? 100,
      is_limited: rw?.is_limited ?? false
    });
  }

  async function saveReward() {
    if (!editingReward || !editingReward.name.trim()) {
      toast('Mukofot nomini kiriting', 'error');
      return;
    }
    setSaving(true);
    try {
      await adminUpsertDropReward(editingReward);
      toast('Mukofot saqlandi', 'success');
      setEditingReward(null);
      await load();
    } catch (e) {
      toast((e as Error).message || 'Mukofot saqlanmadi', 'error');
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteReward(id: number) {
    try {
      await adminDeleteDropReward(id);
      toast('Mukofot o‘chirildi', 'success');
      await load();
    } catch (e) {
      toast((e as Error).message || 'O‘chirib bo‘lmadi', 'error');
    }
  }

  async function handleToggleProduct(id: string, nextActive: boolean) {
    try {
      await adminToggleShopProduct(id, nextActive);
      setData((prev) =>
        prev
          ? {
              ...prev,
              products: prev.products.map((p) => (p.id === id ? { ...p, active: nextActive } : p))
            }
          : prev
      );
      toast(nextActive ? 'Mahsulot yoqildi' : 'Mahsulot yashirildi', 'success');
    } catch (e) {
      toast((e as Error).message || 'O‘zgartirib bo‘lmadi', 'error');
    }
  }

  if (loading && !data) {
    return <div className="p-6 text-sm text-[#9398A6] font-mono">Yuklanmoqda...</div>;
  }

  const activeConfig = data?.configs.find((c) => c.id === selectedDropId) ?? data?.configs[0];
  const liveOdds = editingDrop ? computeRarityOdds(editingDrop.weights) : null;

  return (
    <div className="space-y-6">
      {/* Top Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
        <div className="rounded-xl bg-[#111318] border border-white/[0.08] p-4">
          <div className="text-[11px] font-mono text-[#9398A6] uppercase">Jami ochilgan</div>
          <div className="font-display text-3xl font-extrabold text-[#F5F2EB] tabular-nums mt-1">
            {(data?.total_opened ?? 0).toLocaleString()}
          </div>
        </div>
        {DROP_RARITY_ORDER.map((tier) => {
          const meta = DROP_RARITIES[tier];
          return (
            <div key={tier} className="rounded-xl bg-[#111318] border border-white/[0.08] p-4">
              <div className="text-[11px] font-mono font-bold" style={{ color: meta.color }}>
                {meta.code} · {meta.label}
              </div>
              <div className="font-display text-3xl font-extrabold text-[#F5F2EB] tabular-nums mt-1">
                {data?.by_rarity?.[tier] ?? 0}
              </div>
            </div>
          );
        })}
      </div>

      {/* Drop Configs + Reward Pool */}
      <div className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 rounded-2xl bg-[#111318] border border-white/[0.08] overflow-hidden">
          <div className="px-5 py-3.5 border-b border-white/[0.07] flex items-center justify-between gap-2">
            <div className="font-display text-2xl font-bold uppercase text-[#F5F2EB]">
              Sanduqlar ({data?.configs.length ?? 0})
            </div>
            <button
              type="button"
              onClick={() => openDropEditor()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#FF5C1A] text-[#09090B] text-xs font-bold uppercase"
            >
              <Plus className="w-3.5 h-3.5" /> Yangi
            </button>
          </div>
          <div className="divide-y divide-white/[0.05]">
            {data?.configs.map((cfg) => (
              <div
                key={cfg.id}
                onClick={() => setSelectedDropId(cfg.id)}
                className={`px-5 py-3.5 cursor-pointer transition-colors ${
                  activeConfig?.id === cfg.id ? 'bg-[#FF5C1A]/10' : 'hover:bg-white/[0.03]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="text-sm font-bold text-[#F5F2EB] truncate">
                    {cfg.name}
                    {cfg.is_event && (
                      <span className="ml-2 text-[10px] font-mono text-[#FBBF24]">EVENT</span>
                    )}
                    {!cfg.active && (
                      <span className="ml-2 text-[10px] font-mono text-[#F87171]">YASHIRIN</span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      openDropEditor(cfg);
                    }}
                    className="px-2.5 py-1 rounded border border-white/15 text-[11px] font-mono text-[#C4C8D4] hover:text-[#F5F2EB]"
                  >
                    Tahrirlash
                  </button>
                </div>
                <div className="text-[11px] font-mono text-[#9398A6] mt-1">
                  {cfg.cost_yadro ? `${cfg.cost_yadro} YADRO` : '—'} ·{' '}
                  {cfg.cost_coins ? `${cfg.cost_coins} Tanga` : 'Tanga yo‘q'} ·{' '}
                  {cfg.rewards.length} mukofot
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-7 rounded-2xl bg-[#111318] border border-white/[0.08] overflow-hidden">
          <div className="px-5 py-3.5 border-b border-white/[0.07] flex items-center justify-between gap-2">
            <div className="font-display text-2xl font-bold uppercase text-[#F5F2EB] truncate">
              {activeConfig ? `${activeConfig.name} — Mukofotlar` : 'Mukofotlar'}
            </div>
            {activeConfig && (
              <button
                type="button"
                onClick={() => openRewardEditor(activeConfig.id)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#FF5C1A] text-[#09090B] text-xs font-bold uppercase shrink-0"
              >
                <Plus className="w-3.5 h-3.5" /> Mukofot qo‘shish
              </button>
            )}
          </div>
          {!activeConfig || activeConfig.rewards.length === 0 ? (
            <div className="p-6 text-sm text-[#6E7382] flex items-center gap-2">
              <Gift className="w-4 h-4" /> Bu sanduqda hozircha mukofot yo‘q.
            </div>
          ) : (
            <div className="divide-y divide-white/[0.05] max-h-[380px] overflow-y-auto">
              {activeConfig.rewards.map((rw) => {
                const meta = DROP_RARITIES[rw.rarity];
                return (
                  <div key={rw.id} className="px-5 py-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 text-sm font-semibold text-[#F5F2EB]">
                        <span className="font-mono text-xs font-bold" style={{ color: meta.color }}>
                          [{meta.code}]
                        </span>
                        <span className="truncate">{rw.name}</span>
                      </div>
                      <div className="text-[11px] font-mono text-[#6E7382]">
                        {REWARD_TYPE_LABELS[rw.reward_type]} · Miqdor: {rw.amount} · Og‘irlik: {rw.weight}
                        {rw.is_limited ? ' · Cheklangan' : ''}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => openRewardEditor(activeConfig.id, rw)}
                        className="px-2.5 py-1 rounded border border-white/15 text-[11px] font-mono text-[#C4C8D4] hover:text-[#F5F2EB]"
                      >
                        Tahrir
                      </button>
                      <button
                        type="button"
                        aria-label="O‘chirish"
                        onClick={() => handleDeleteReward(rw.id)}
                        className="p-1.5 rounded border border-[#EF4444]/30 text-[#F87171] hover:bg-[#EF4444]/15"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Multi-Category Real Money Shop Products Toggle */}
      <div className="rounded-2xl bg-[#111318] border border-white/[0.08] overflow-hidden">
        <div className="px-5 py-3.5 border-b border-white/[0.07] font-display text-2xl font-bold uppercase text-[#F5F2EB]">
          Do‘kon mahsulotlari ({data?.products.length ?? 0})
        </div>
        <div className="divide-y divide-white/[0.05] max-h-[300px] overflow-y-auto">
          {data?.products.map((prod) => (
            <div key={prod.id} className="px-5 py-3 flex items-center justify-between gap-4">
              <div className="min-w-0">
                <div className="text-sm font-semibold text-[#F5F2EB] truncate">
                  {prod.title}{' '}
                  <span className="font-mono text-[11px] text-[#9398A6]">
                    · {SHOP_CATEGORY_LABELS[prod.category]}
                  </span>
                </div>
                <div className="text-[11px] font-mono text-[#6E7382] tabular-nums">
                  {formatMinorMoney(prod.price_uzs_tiyin, 'UZS')} · {formatMinorMoney(prod.price_usd_cents, 'USD')}
                  {prod.discount_percent > 0 ? ` · -${prod.discount_percent}%` : ''}
                </div>
              </div>
              <button
                type="button"
                onClick={() => handleToggleProduct(prod.id, !prod.active)}
                className={`px-3 py-1 rounded-lg border text-[11px] font-mono font-bold shrink-0 ${
                  prod.active
                    ? 'border-[#22C55E]/40 bg-[#22C55E]/15 text-[#4ADE80]'
                    : 'border-white/15 text-[#9398A6]'
                }`}
              >
                {prod.active ? 'FAOL' : 'YASHIRIN'}
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* Recent Drop History */}
      <div className="rounded-2xl bg-[#111318] border border-white/[0.08] overflow-hidden">
        <div className="px-5 py-3.5 border-b border-white/[0.07] font-display text-2xl font-bold uppercase text-[#F5F2EB]">
          So‘nggi drop natijalari
        </div>
        {!data || data.recent_history.length === 0 ? (
          <div className="p-5 text-sm text-[#6E7382]">Hozircha hech qanday sanduq ochilmagan.</div>
        ) : (
          <div className="divide-y divide-white/[0.05] max-h-[260px] overflow-y-auto">
            {data.recent_history.map((h) => {
              const meta = DROP_RARITIES[h.rarity as DropRarity] ?? DROP_RARITIES.D;
              return (
                <div key={h.id} className="px-5 py-2.5 flex items-center justify-between gap-3 text-xs font-mono">
                  <div className="min-w-0 truncate">
                    <span className="font-bold mr-2" style={{ color: meta.color }}>[{h.rarity}]</span>
                    <span className="text-[#F5F2EB]">{h.reward_name}</span>
                    <span className="text-[#6E7382] ml-2">({h.drop_id})</span>
                  </div>
                  <div className="text-[#6E7382] shrink-0">
                    -{h.cost_amount} {h.cost_currency.toUpperCase()} · {new Date(h.created_at).toLocaleString()}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Edit Drop Modal */}
      {editingDrop && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4 overflow-y-auto" onClick={() => setEditingDrop(null)}>
          <div className="w-full max-w-lg bg-[#111318] border border-white/12 rounded-2xl p-6 space-y-4 my-auto" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h3 className="font-display text-2xl font-bold uppercase text-[#F5F2EB]">Sanduq sozlamalari</h3>
              <button type="button" onClick={() => setEditingDrop(null)} className="text-[#9398A6]"><X className="w-5 h-5" /></button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <label className="space-y-1">
                <span className="text-[11px] font-mono text-[#9398A6]">ID</span>
                <input value={editingDrop.id} onChange={(e) => setEditingDrop({ ...editingDrop, id: e.target.value })} className="w-full px-3 py-2 rounded-lg bg-[#0D0E12] border border-white/10 font-mono text-xs text-[#F5F2EB]" />
              </label>
              <label className="space-y-1">
                <span className="text-[11px] font-mono text-[#9398A6]">Rasm turi</span>
                <select value={editingDrop.image_key} onChange={(e) => setEditingDrop({ ...editingDrop, image_key: e.target.value })} className="w-full px-3 py-2 rounded-lg bg-[#0D0E12] border border-white/10 text-xs text-[#F5F2EB]">
                  <option value="common">Oddiy (Bronza)</option>
                  <option value="elite">Elita (Olov/Kobalt)</option>
                  <option value="mythic">Afsonaviy (Oltin/Qizil)</option>
                </select>
              </label>
            </div>
            <label className="space-y-1 block">
              <span className="text-[11px] font-mono text-[#9398A6]">Nomi</span>
              <input value={editingDrop.name} onChange={(e) => setEditingDrop({ ...editingDrop, name: e.target.value })} className="w-full px-3 py-2 rounded-lg bg-[#0D0E12] border border-white/10 text-sm text-[#F5F2EB]" />
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="space-y-1">
                <span className="text-[11px] font-mono text-[#9398A6]">Narx (YADRO)</span>
                <input type="number" value={editingDrop.cost_yadro} onChange={(e) => setEditingDrop({ ...editingDrop, cost_yadro: e.target.value })} className="w-full px-3 py-2 rounded-lg bg-[#0D0E12] border border-white/10 font-mono text-xs text-[#F5F2EB]" />
              </label>
              <label className="space-y-1">
                <span className="text-[11px] font-mono text-[#9398A6]">Narx (Tanga, ixtiyoriy)</span>
                <input type="number" value={editingDrop.cost_coins} onChange={(e) => setEditingDrop({ ...editingDrop, cost_coins: e.target.value })} className="w-full px-3 py-2 rounded-lg bg-[#0D0E12] border border-white/10 font-mono text-xs text-[#F5F2EB]" />
              </label>
            </div>
            <div className="space-y-2">
              <div className="text-[11px] font-mono uppercase text-[#9398A6]">Ehtimollik og‘irliklari (jonli foiz)</div>
              <div className="grid grid-cols-3 gap-2">
                {DROP_RARITY_ORDER.map((tier) => (
                  <label key={tier} className="space-y-1">
                    <span className="text-[11px] font-mono font-bold" style={{ color: DROP_RARITIES[tier].color }}>
                      {tier} ({liveOdds?.[tier].toFixed(1)}%)
                    </span>
                    <input
                      type="number"
                      min={0}
                      step={0.1}
                      value={editingDrop.weights[tier]}
                      onChange={(e) =>
                        setEditingDrop({
                          ...editingDrop,
                          weights: { ...editingDrop.weights, [tier]: Math.max(0, Number(e.target.value)) }
                        })
                      }
                      className="w-full px-2.5 py-1.5 rounded bg-[#0D0E12] border border-white/10 font-mono text-xs text-[#F5F2EB]"
                    />
                  </label>
                ))}
              </div>
            </div>
            <div className="flex gap-4 text-xs text-[#F5F2EB]">
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={editingDrop.is_event} onChange={(e) => setEditingDrop({ ...editingDrop, is_event: e.target.checked })} className="accent-[#FF5C1A]" />
                Event sanduq
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={editingDrop.active} onChange={(e) => setEditingDrop({ ...editingDrop, active: e.target.checked })} className="accent-[#FF5C1A]" />
                Faol
              </label>
            </div>
            <button disabled={saving} type="button" onClick={saveDropConfig} className="w-full py-2.5 rounded-lg bg-[#FF5C1A] text-[#09090B] text-xs font-extrabold uppercase">
              {saving ? 'Saqlanmoqda...' : 'Saqlash'}
            </button>
          </div>
        </div>
      )}

      {/* Edit Reward Modal */}
      {editingReward && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4 overflow-y-auto" onClick={() => setEditingReward(null)}>
          <div className="w-full max-w-md bg-[#111318] border border-white/12 rounded-2xl p-6 space-y-4 my-auto" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h3 className="font-display text-2xl font-bold uppercase text-[#F5F2EB]">
                {editingReward.id > 0 ? 'Mukofot tahrirlash' : 'Yangi mukofot'}
              </h3>
              <button type="button" onClick={() => setEditingReward(null)} className="text-[#9398A6]"><X className="w-5 h-5" /></button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <label className="space-y-1">
                <span className="text-[11px] font-mono text-[#9398A6]">Rarity</span>
                <select value={editingReward.rarity} onChange={(e) => setEditingReward({ ...editingReward, rarity: e.target.value as DropRarity })} className="w-full px-3 py-2 rounded-lg bg-[#0D0E12] border border-white/10 text-xs text-[#F5F2EB]">
                  {DROP_RARITY_ORDER.map((r) => <option key={r} value={r}>{r} — {DROP_RARITIES[r].label}</option>)}
                </select>
              </label>
              <label className="space-y-1">
                <span className="text-[11px] font-mono text-[#9398A6]">Turi</span>
                <select value={editingReward.reward_type} onChange={(e) => setEditingReward({ ...editingReward, reward_type: e.target.value as DropRewardType })} className="w-full px-3 py-2 rounded-lg bg-[#0D0E12] border border-white/10 text-xs text-[#F5F2EB]">
                  {REWARD_TYPES.map((rt) => <option key={rt} value={rt}>{REWARD_TYPE_LABELS[rt]}</option>)}
                </select>
              </label>
            </div>
            <label className="space-y-1 block">
              <span className="text-[11px] font-mono text-[#9398A6]">Nomi</span>
              <input value={editingReward.name} onChange={(e) => setEditingReward({ ...editingReward, name: e.target.value })} className="w-full px-3 py-2 rounded-lg bg-[#0D0E12] border border-white/10 text-sm text-[#F5F2EB]" />
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="space-y-1">
                <span className="text-[11px] font-mono text-[#9398A6]">Miqdor</span>
                <input type="number" min={0} value={editingReward.amount} onChange={(e) => setEditingReward({ ...editingReward, amount: Number(e.target.value) })} className="w-full px-3 py-2 rounded-lg bg-[#0D0E12] border border-white/10 font-mono text-xs text-[#F5F2EB]" />
              </label>
              <label className="space-y-1">
                <span className="text-[11px] font-mono text-[#9398A6]">Og‘irlik</span>
                <input type="number" min={1} value={editingReward.weight} onChange={(e) => setEditingReward({ ...editingReward, weight: Number(e.target.value) })} className="w-full px-3 py-2 rounded-lg bg-[#0D0E12] border border-white/10 font-mono text-xs text-[#F5F2EB]" />
              </label>
            </div>
            <label className="flex items-center gap-2 text-xs text-[#F5F2EB] cursor-pointer">
              <input type="checkbox" checked={editingReward.is_limited} onChange={(e) => setEditingReward({ ...editingReward, is_limited: e.target.checked })} className="accent-[#FF5C1A]" />
              Cheklangan kolleksiya buyumi
            </label>
            <button disabled={saving} type="button" onClick={saveReward} className="w-full py-2.5 rounded-lg bg-[#FF5C1A] text-[#09090B] text-xs font-extrabold uppercase">
              {saving ? 'Saqlanmoqda...' : 'Saqlash'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
