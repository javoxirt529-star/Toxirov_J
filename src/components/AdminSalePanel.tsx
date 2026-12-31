import { useEffect, useState } from 'react';
import { Calendar, Check, Flame, Percent, RotateCcw, Save, Sparkles, Tag } from 'lucide-react';
import {
  MAX_SALE_PERCENT,
  fetchGlobalSale,
  formatSaleCountdown,
  getRemainingSaleMs,
  isSaleActive,
  loadGlobalSale,
  saveGlobalSale,
  type GlobalSaleConfig
} from '../lib/saleConfig';
import { useToast } from './Toast';
import { useT } from '../i18n';

const QUICK_PRESETS = [0, 10, 25, 50, 75];

function toDatetimeLocalValue(iso: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function AdminSalePanel() {
  const toast = useToast();
  const { t } = useT();
  const [cfg, setCfg] = useState<GlobalSaleConfig>(() => loadGlobalSale());
  const [endLocal, setEndLocal] = useState<string>(() => toDatetimeLocalValue(loadGlobalSale().endsAt));
  const [saving, setSaving] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    fetchGlobalSale()
      .then((loaded) => {
        setCfg(loaded);
        setEndLocal(toDatetimeLocalValue(loaded.endsAt));
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const previewConfig: GlobalSaleConfig = {
    ...cfg,
    endsAt: endLocal ? new Date(endLocal).toISOString() : null
  };
  const activeNow = isSaleActive(previewConfig, nowMs);
  const remainingMs = getRemainingSaleMs(previewConfig, nowMs);

  function applyPreset(pct: number) {
    if (pct === 50) {
      setCfg((prev) => ({
        ...prev,
        enabled: true,
        percent: 50,
        title: prev.title || 'Yangi Yil aksiyasi',
        applyToSkins: true,
        applyToDrops: true,
        applyToProducts: true
      }));
    } else if (pct === 0) {
      setCfg((prev) => ({ ...prev, enabled: false, percent: 0 }));
    } else {
      setCfg((prev) => ({ ...prev, enabled: true, percent: pct }));
    }
  }

  async function handleSave() {
    setSaving(true);
    try {
      let endsAtIso: string | null = null;
      if (endLocal.trim()) {
        const parsed = new Date(endLocal);
        if (!Number.isNaN(parsed.getTime())) endsAtIso = parsed.toISOString();
      }
      const saved = await saveGlobalSale({
        enabled: cfg.enabled,
        title: cfg.title.trim() || 'Aksiya',
        percent: Math.min(MAX_SALE_PERCENT, Math.max(0, Math.round(cfg.percent))),
        endsAt: endsAtIso,
        applyToSkins: cfg.applyToSkins,
        applyToDrops: cfg.applyToDrops,
        applyToProducts: cfg.applyToProducts
      });
      setCfg(saved);
      setEndLocal(toDatetimeLocalValue(saved.endsAt));
      toast(t('sale.saved'), 'success');
    } catch (e) {
      toast((e as Error).message || t('common.error'), 'error');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-5">
      {/* Live Banner Preview */}
      <div
        className={`rounded-2xl border p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
          activeNow
            ? 'bg-gradient-to-r from-[#FF5C1A]/20 via-[#19130F] to-[#EAB308]/15 border-[#FF5C1A]/45'
            : 'bg-[#111318] border-white/[0.08]'
        }`}
      >
        <div className="flex items-start gap-3 min-w-0">
          <div
            className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${
              activeNow
                ? 'bg-[#FF5C1A] text-[#09090B]'
                : 'bg-white/[0.06] text-[#9398A6]'
            }`}
          >
            {activeNow ? <Flame className="w-5 h-5" /> : <Tag className="w-5 h-5" />}
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-display text-2xl sm:text-3xl font-extrabold uppercase text-[#F5F2EB] leading-none">
                {cfg.title || 'Aksiya'}
              </span>
              <span
                className={`font-mono text-xs font-extrabold uppercase px-2 py-0.5 rounded-md ${
                  activeNow
                    ? 'bg-[#EAB308] text-[#09090B]'
                    : 'bg-white/[0.08] text-[#9398A6]'
                }`}
              >
                {activeNow ? `-${cfg.percent}%` : 'OFF'}
              </span>
            </div>
            <p className="text-xs sm:text-sm text-[#9398A6] mt-1">{t('sale.subtitle')}</p>
          </div>
        </div>

        {activeNow && remainingMs !== null && (
          <div className="shrink-0 rounded-xl bg-[#09090B]/70 border border-white/[0.08] px-3.5 py-2 text-right font-mono tabular-nums">
            <div className="text-[10px] uppercase text-[#9398A6]">{t('sale.endsIn')}</div>
            <div className="text-sm font-bold text-[#FDE047]">{formatSaleCountdown(remainingMs)}</div>
          </div>
        )}
      </div>

      {/* Controls Card */}
      <div className="rounded-2xl bg-[#111318] border border-white/[0.08] p-4 sm:p-6 space-y-6">
        {/* Enable Toggle + Title */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-end">
          <label className="space-y-1.5 block">
            <span className="text-xs font-mono text-[#9398A6]">{t('sale.nameLabel')}</span>
            <input
              type="text"
              value={cfg.title}
              maxLength={64}
              onChange={(e) => setCfg((prev) => ({ ...prev, title: e.target.value }))}
              placeholder="Yangi Yil aksiyasi"
              className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[#0D0E12] border border-white/[0.1] focus:border-[#FF5C1A] outline-none text-sm text-[#F5F2EB]"
            />
          </label>

          <button
            type="button"
            onClick={() => setCfg((prev) => ({ ...prev, enabled: !prev.enabled }))}
            className={`w-full min-h-[44px] px-4 py-2.5 rounded-xl border flex items-center justify-between gap-3 text-sm font-semibold transition-colors cursor-pointer ${
              cfg.enabled
                ? 'bg-[#22C55E]/15 border-[#22C55E]/45 text-[#4ADE80]'
                : 'bg-[#0D0E12] border-white/[0.1] text-[#9398A6]'
            }`}
          >
            <span className="flex items-center gap-2">
              <Sparkles className="w-4 h-4" />
              {t('sale.activeLabel')}
            </span>
            <span
              className={`w-10 h-6 rounded-full p-0.5 transition-colors flex items-center ${
                cfg.enabled ? 'bg-[#22C55E] justify-end' : 'bg-white/15 justify-start'
              }`}
            >
              <span className="w-5 h-5 rounded-full bg-[#09090B]" />
            </span>
          </button>
        </div>

        {/* Discount Percent Slider + Quick Presets */}
        <div className="space-y-3 pt-2 border-t border-white/[0.06]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-mono text-[#9398A6] flex items-center gap-1.5">
              <Percent className="w-3.5 h-3.5 text-[#FF8047]" />
              {t('sale.percentLabel')} (0% – {MAX_SALE_PERCENT}%)
            </span>
            <div className="flex items-center gap-1.5">
              <input
                type="number"
                min={0}
                max={MAX_SALE_PERCENT}
                value={cfg.percent}
                onChange={(e) =>
                  setCfg((prev) => ({
                    ...prev,
                    percent: Math.min(MAX_SALE_PERCENT, Math.max(0, Number(e.target.value) || 0))
                  }))
                }
                className="w-20 min-h-[38px] px-2.5 py-1 rounded-lg bg-[#0D0E12] border border-white/[0.12] focus:border-[#FF5C1A] outline-none font-mono text-sm font-bold text-[#FDE047] text-right tabular-nums"
              />
              <span className="font-mono text-sm font-bold text-[#9398A6]">%</span>
            </div>
          </div>

          <input
            type="range"
            min={0}
            max={MAX_SALE_PERCENT}
            step={1}
            value={cfg.percent}
            onChange={(e) =>
              setCfg((prev) => ({ ...prev, percent: Number(e.target.value) }))
            }
            className="w-full accent-[#FF5C1A] cursor-pointer h-2"
          />

          <div className="flex flex-wrap gap-2">
            {QUICK_PRESETS.map((pct) => {
              const selected = cfg.percent === pct && (pct === 0 ? !cfg.enabled : cfg.enabled);
              return (
                <button
                  key={pct}
                  type="button"
                  onClick={() => applyPreset(pct)}
                  className={`min-h-[40px] px-3.5 py-1.5 rounded-xl border text-xs font-mono font-bold transition-colors cursor-pointer whitespace-nowrap ${
                    selected
                      ? 'bg-[#FF5C1A] border-[#FF5C1A] text-[#09090B]'
                      : pct === 50
                        ? 'bg-[#EAB308]/12 border-[#EAB308]/40 text-[#FDE047] hover:bg-[#EAB308]/20'
                        : 'bg-[#0D0E12] border-white/[0.1] text-[#C4C8D4] hover:border-white/25'
                  }`}
                >
                  {pct === 50 ? t('sale.presetNewYear') : `${pct}%`}
                </button>
              );
            })}
          </div>
        </div>

        {/* End Date/Time */}
        <div className="space-y-2 pt-2 border-t border-white/[0.06]">
          <span className="text-xs font-mono text-[#9398A6] flex items-center gap-1.5">
            <Calendar className="w-3.5 h-3.5 text-[#38BDF8]" />
            {t('sale.endsAtLabel')}
          </span>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="datetime-local"
              value={endLocal}
              onChange={(e) => setEndLocal(e.target.value)}
              className="flex-1 min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[#0D0E12] border border-white/[0.1] focus:border-[#FF5C1A] outline-none font-mono text-sm text-[#F5F2EB]"
            />
            {endLocal && (
              <button
                type="button"
                onClick={() => setEndLocal('')}
                className="min-h-[44px] px-4 rounded-xl border border-white/[0.12] text-xs font-semibold text-[#C4C8D4] hover:bg-white/[0.05] inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                {t('sale.clearEnd')}
              </button>
            )}
          </div>
        </div>

        {/* Target Scopes */}
        <div className="space-y-2.5 pt-2 border-t border-white/[0.06]">
          <div className="text-xs font-mono text-[#9398A6]">{t('sale.scopeTitle')}</div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {([
              { key: 'applyToSkins', label: t('sale.scopeSkins') },
              { key: 'applyToDrops', label: t('sale.scopeDrops') },
              { key: 'applyToProducts', label: t('sale.scopeProducts') }
            ] as const).map((item) => {
              const checked = cfg[item.key];
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setCfg((prev) => ({ ...prev, [item.key]: !prev[item.key] }))}
                  className={`min-h-[48px] px-3.5 py-2.5 rounded-xl border text-left flex items-center gap-2.5 text-xs font-semibold transition-colors cursor-pointer ${
                    checked
                      ? 'bg-[#FF5C1A]/12 border-[#FF5C1A]/45 text-[#F5F2EB]'
                      : 'bg-[#0D0E12] border-white/[0.08] text-[#9398A6]'
                  }`}
                >
                  <span
                    className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 ${
                      checked
                        ? 'bg-[#FF5C1A] border-[#FF5C1A] text-[#09090B]'
                        : 'border-white/20'
                    }`}
                  >
                    {checked && <Check className="w-3.5 h-3.5" />}
                  </span>
                  <span className="leading-snug">{item.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Save Button */}
        <div className="pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="text-xs font-mono text-[#6E7382] tabular-nums">
            {cfg.percent > 0 && cfg.enabled
              ? `100 YADRO → ${Math.max(1, Math.floor((100 * (100 - cfg.percent)) / 100))} YADRO`
              : '—'}
          </div>
          <button
            type="button"
            disabled={saving}
            onClick={handleSave}
            className="min-h-[48px] px-6 rounded-xl bg-[#FF5C1A] hover:bg-[#FF7036] disabled:opacity-60 text-[#09090B] text-sm font-extrabold uppercase tracking-wider inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <Save className="w-4 h-4" />
            {saving ? t('common.saving') : t('common.save')}
          </button>
        </div>
      </div>
    </div>
  );
}
