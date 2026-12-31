import { useState } from 'react';
import { CheckCircle2, CreditCard, Lock, ShieldAlert, X } from 'lucide-react';
import {
  CHECKOUT_PROVIDERS,
  computeDiscountedMinor,
  createPaymentOrder,
  formatMinorMoney,
  getProductBaseMinor,
  PAYMENT_PROVIDER_LABELS,
  type CreateOrderResponse,
  type CurrencyCode,
  type PaymentProvider,
  type ShopProduct
} from '../lib/payments';
import { generateIdempotencyKey } from '../lib/drops';
import { getEffectiveDiscountPercent } from '../lib/saleConfig';

interface Props {
  product: ShopProduct;
  onClose: () => void;
}

export function RealMoneyCheckoutModal({ product, onClose }: Props) {
  const [provider, setProvider] = useState<Exclude<PaymentProvider, 'manual_verified'>>('payme');
  const [currency, setCurrency] = useState<CurrencyCode>('UZS');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [order, setOrder] = useState<CreateOrderResponse | null>(null);

  const selectedProvider = CHECKOUT_PROVIDERS.find((p) => p.id === provider) ?? CHECKOUT_PROVIDERS[0];
  const baseMinor = getProductBaseMinor(product, currency);
  const effectivePct = getEffectiveDiscountPercent(product.discount_percent, 'products');
  const finalMinor = computeDiscountedMinor(baseMinor, effectivePct);

  function handleSelectProvider(id: Exclude<PaymentProvider, 'manual_verified'>) {
    setProvider(id);
    const meta = CHECKOUT_PROVIDERS.find((p) => p.id === id);
    if (meta && !meta.currencies.includes(currency)) {
      setCurrency(meta.currencies[0]);
    }
  }

  async function handleCreateOrder() {
    setSubmitting(true);
    setError(null);
    try {
      const idemKey = generateIdempotencyKey(`ord_${product.id}`);
      const res = await createPaymentOrder(product.id, provider, currency, idemKey);
      setOrder(res);
    } catch (e) {
      setError((e as Error).message || 'Buyurtma yaratib bo‘lmadi');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-[95] bg-black/82 flex items-center justify-center p-4 overflow-y-auto"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Xavfsiz to‘lov buyurtmasi"
    >
      <div
        className="w-full max-w-lg bg-[#111318] border border-white/12 rounded-2xl overflow-hidden my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/[0.08]">
          <div>
            <h3 className="font-display text-3xl font-bold uppercase text-[#F5F2EB] leading-none">
              To‘lov buyurtmasi
            </h3>
            <p className="text-xs font-mono text-[#9398A6] mt-1">{product.title}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Yopish"
            className="p-2 rounded-lg text-[#9398A6] hover:text-[#F5F2EB] hover:bg-white/[0.06]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {order ? (
            <div className="space-y-4">
              <div className="rounded-xl bg-[#22C55E]/10 border border-[#22C55E]/30 p-4 space-y-2">
                <div className="flex items-center gap-2 text-[#4ADE80] font-semibold text-sm">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  Kutilayotgan buyurtma yaratildi (pending)
                </div>
                <div className="font-mono text-xs text-[#C4C8D4] space-y-1 tabular-nums">
                  <div className="flex justify-between">
                    <span className="text-[#9398A6]">Buyurtma ID:</span>
                    <span className="truncate max-w-[200px]">{order.order_id}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#9398A6]">Provayder:</span>
                    <span>{PAYMENT_PROVIDER_LABELS[order.provider]}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#9398A6]">Summa (server narxi):</span>
                    <span className="font-bold text-[#F5F2EB]">
                      {formatMinorMoney(order.amount_minor, order.currency)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#9398A6]">Holat:</span>
                    <span className="text-[#FDE047] font-bold">KUTILMOQDA</span>
                  </div>
                </div>
              </div>

              <div className="rounded-xl bg-[#EAB308]/10 border border-[#EAB308]/30 p-4 text-xs text-[#FDE047] leading-relaxed flex gap-2.5">
                <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                <span>
                  To‘lovlar tez orada ishga tushadi: hozircha kartangizdan pul yechilmaydi va buyum faqat to‘lov tasdiqlangandan keyin beriladi.
                </span>
              </div>

              <button
                type="button"
                onClick={onClose}
                className="w-full py-3 rounded-lg bg-[#FF5C1A] hover:bg-[#FF7036] text-[#09090B] text-xs font-extrabold uppercase tracking-wider"
              >
                Tushunarli, yopish
              </button>
            </div>
          ) : (
            <>
              {/* Honest Sandbox & PCI Notice */}
              <div className="rounded-xl bg-[#0D0E12] border border-white/[0.08] p-3.5 text-xs text-[#9398A6] flex gap-2.5 leading-relaxed">
                <Lock className="w-4 h-4 text-[#4ADE80] shrink-0 mt-0.5" />
                <span>
                  Karta raqami yoki CVV bizning saytimizda so‘ralmaydi va saqlanmaydi.
                  To‘lov faqat provayderning himoyalangan sahifasi (tokenizatsiya) va server webhook orqali tasdiqlanadi.
                </span>
              </div>

              {/* Provider Selector */}
              <div className="space-y-2">
                <div className="text-xs font-mono uppercase tracking-wider text-[#9398A6]">
                  To‘lov provayderini tanlang
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  {CHECKOUT_PROVIDERS.map((p) => {
                    const active = provider === p.id;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => handleSelectProvider(p.id)}
                        className={`p-3 rounded-xl border text-left transition-colors ${
                          active
                            ? 'border-[#FF5C1A] bg-[#FF5C1A]/10'
                            : 'border-white/[0.08] bg-[#0D0E12] hover:border-white/20'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-bold text-[#F5F2EB]">{p.name}</span>
                          <CreditCard className="w-3.5 h-3.5 text-[#9398A6]" />
                        </div>
                        <div className="text-[11px] font-mono text-[#6E7382] mt-0.5">
                          {p.region} · {p.currencies.join('/')}
                        </div>
                      </button>
                    );
                  })}
                </div>
                <p className="text-xs text-[#6E7382]">{selectedProvider.description}</p>
              </div>

              {/* Currency Selector */}
              {selectedProvider.currencies.length > 1 && (
                <div className="flex items-center gap-2">
                  <span className="text-xs font-mono text-[#9398A6]">Valyuta:</span>
                  {selectedProvider.currencies.map((cur) => (
                    <button
                      key={cur}
                      type="button"
                      onClick={() => setCurrency(cur)}
                      className={`px-3 py-1 rounded-md text-xs font-mono font-bold transition-colors ${
                        currency === cur
                          ? 'bg-[#FF5C1A] text-[#09090B]'
                          : 'bg-[#0D0E12] border border-white/[0.08] text-[#9398A6]'
                      }`}
                    >
                      {cur}
                    </button>
                  ))}
                </div>
              )}

              {/* Price Summary */}
              <div className="pt-3 border-t border-white/[0.08] flex items-end justify-between gap-3">
                <div>
                  <div className="text-[11px] font-mono text-[#9398A6] uppercase">
                    Yakuniy narx (server tekshiruvi)
                  </div>
                  {product.discount_percent > 0 && (
                    <div className="text-xs font-mono text-[#6E7382] line-through tabular-nums">
                      {formatMinorMoney(baseMinor, currency)}
                    </div>
                  )}
                </div>
                <div className="text-right">
                  {product.discount_percent > 0 && (
                    <div className="text-[11px] font-mono font-bold text-[#4ADE80]">
                      -{product.discount_percent}% chegirma
                    </div>
                  )}
                  <div className="font-display text-4xl font-extrabold text-[#F5F2EB] tabular-nums leading-none">
                    {formatMinorMoney(finalMinor, currency)}
                  </div>
                </div>
              </div>

              {error && (
                <div className="rounded-lg bg-[#EF4444]/10 border border-[#EF4444]/30 px-3 py-2 text-xs text-[#FCA5A5]">
                  {error}
                </div>
              )}

              <button
                type="button"
                disabled={submitting}
                onClick={handleCreateOrder}
                className="w-full py-3.5 rounded-lg bg-[#FF5C1A] hover:bg-[#FF7036] disabled:opacity-60 text-[#09090B] text-xs font-extrabold uppercase tracking-wider transition-colors"
              >
                {submitting
                  ? 'Buyurtma yaratilmoqda...'
                  : `${selectedProvider.name} orqali davom etish`}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
