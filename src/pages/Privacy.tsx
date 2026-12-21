import { X, ShieldCheck } from 'lucide-react';
import { useT } from '../i18n';

interface Props {
  onClose: () => void;
}

const SECTIONS = [
  { title: '1. Kamera va video', body: 'Kamera video hech qachon serverga yuborilmaydi. Push-up sanash to‘liq qurilmangizda (brauzerda) MediaPipe AI orqali bajariladi. Tasvirlar saqlanmaydi va uchinchi tomonlarga uzatilmaydi.' },
  { title: '2. Hisob ma’lumotlari', body: 'Ro‘yxatdan o‘tishda ism, username va email saqlanadi. Parol shifrlangan holda Supabase Auth da saqlanadi. O‘yin natijalari (XP, push-up, bosslar) faqat hisobingiz uchun saqlanadi.' },
  { title: '3. YADRO valyutasi', body: 'YADRO balansingiz va tranzaksiyalar tarixi server tomonidagi xavfsiz RPC funksiyalar orqali yuritiladi. Mijoz tomonidan to‘g‘ridan-to‘g‘ri o‘zgartirish mumkin emas.' },
  { title: '4. LocalStorage va sozlamalar', body: 'Til tanlovi, ovoz va tebranish sozlamalari hamda oflayn push-up navbati qurilmangiz xotirasida saqlanadi.' },
  { title: '5. Hisobni o‘chirish', body: 'Profil bo‘limidan istalgan vaqtda hisobingiz va barcha ma’lumotlaringizni butunlay o‘chirishingiz mumkin.' }
];

export function Privacy({ onClose }: Props) {
  const { t } = useT();
  return (
    <div className="fixed inset-0 z-[140] bg-black/80 overflow-y-auto p-4 sm:p-8 flex items-start justify-center" onClick={onClose}>
      <div className="w-full max-w-2xl bg-[#111318] border border-white/10 rounded-xl p-6 sm:p-8 my-auto" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between gap-4 pb-5 border-b border-white/[0.08]">
          <div className="flex items-center gap-3">
            <ShieldCheck className="w-5 h-5 text-[#FF5C1A]" />
            <h2 className="font-display text-3xl font-bold uppercase text-[#F5F2EB]">Maxfiylik siyosati</h2>
          </div>
          <button type="button" onClick={onClose} aria-label="Yopish" className="p-2 rounded-lg text-[#9398A6] hover:text-[#F5F2EB] hover:bg-white/[0.05]">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="py-6 space-y-5">
          {SECTIONS.map((s) => (
            <section key={s.title}>
              <h3 className="text-sm font-bold text-[#F5F2EB] mb-1.5">{s.title}</h3>
              <p className="text-sm text-[#9398A6] leading-relaxed">{s.body}</p>
            </section>
          ))}
        </div>

        <div className="pt-5 border-t border-white/[0.08] flex items-center justify-between">
          <span className="text-xs font-mono text-[#6E7382]">Yangilangan: 2026</span>
          <button type="button" onClick={onClose} className="px-5 py-2 rounded-lg bg-[#FF5C1A] text-[#09090B] text-sm font-bold hover:bg-[#FF7036] transition-colors">
            {t('common.back')}
          </button>
        </div>
      </div>
    </div>
  );
}
