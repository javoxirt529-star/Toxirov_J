import { X, FileText } from 'lucide-react';
import { useT } from '../i18n';

interface Props {
  onClose: () => void;
}

const SECTIONS = [
  { title: '1. O‘yin qoidalari', body: 'Pushup Legends — push-up mashqlarini gamifikatsiya qiluvchi arena ilovasi. Har bir to‘g‘ri bajarilgan rep XP va Battle Pass tajribasini beradi.' },
  { title: '2. Adolatli o‘yin', body: 'Botlar, ko‘p akkauntli suiiste’mollik va sun’iy so‘rovlar taqiqlanadi. Server tomonida rate-limit va anomaliya tekshiruvi ishlaydi.' },
  { title: '3. YADRO valyutasi', body: 'YADRO virtual o‘yin valyutasi bo‘lib, real pulga almashtirilmaydi. Boss, duel, vazifa va kunlik mukofotlar orqali yig‘iladi.' },
  { title: '4. Duellar', body: 'Online 1v1 duellar jonli rejimda o‘tadi. G‘olib +100 XP va maqsadga proporsional YADRO oladi.' },
  { title: '5. Skinlar va kosmetika', body: 'Barcha skinlar faqat kamera skeletining ko‘rinishi va effektlarini o‘zgartiradi — o‘yin ustunligini bermaydi.' }
];

export function Terms({ onClose }: Props) {
  const { t } = useT();
  return (
    <div className="fixed inset-0 z-[140] bg-black/80 overflow-y-auto p-4 sm:p-8 flex items-start justify-center" onClick={onClose}>
      <div className="w-full max-w-2xl bg-[#111318] border border-white/10 rounded-xl p-6 sm:p-8 my-auto" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between gap-4 pb-5 border-b border-white/[0.08]">
          <div className="flex items-center gap-3">
            <FileText className="w-5 h-5 text-[#FF5C1A]" />
            <h2 className="font-display text-3xl font-bold uppercase text-[#F5F2EB]">Foydalanish shartlari</h2>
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
