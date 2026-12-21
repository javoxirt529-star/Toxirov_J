import { useT } from '../i18n';

interface Props {
  onClose: () => void;
}

export function Terms({ onClose }: Props) {
  const { t } = useT();
  return (
    <div className="setup-wrap" style={{ position: 'fixed', inset: 0, background: 'var(--bg)', zIndex: 200, overflow: 'auto', padding: '20px 16px calc(var(--bottomnav-h) + var(--safe-bottom) + 20px)' }}>
      <div className="card" style={{ maxWidth: 680, width: '100%', margin: '0 auto' }}>
        <div className="row between center mb-18">
          <div className="card-title" style={{ marginBottom: 0 }}>📜 Foydalanish shartlari</div>
          <button className="btn btn-ghost btn-sm" onClick={onClose}>✕</button>
        </div>

        <div className="col" style={{ gap: 18 }}>
          <section>
            <h3 style={{ fontWeight: 700, marginBottom: 8, color: 'var(--orange)' }}>1. O'yin qoidalari</h3>
            <p className="text-dim small" style={{ lineHeight: 1.7 }}>
              PUSHUP LEGENDS — bu push-up mashqlarini gamifikatsiya qiluvchi ilova. AI kamera orqali
              faqat to'g'ri bajarilgan push-up larni sanaydi. Har bir rep XP beradi, XP daraja beradi,
              darajalar bosslarni ochadi.
            </p>
          </section>

          <section>
            <h3 style={{ fontWeight: 700, marginBottom: 8, color: 'var(--orange)' }}>2. Adolatli o'yin</h3>
            <p className="text-dim small" style={{ lineHeight: 1.7 }}>
              Aldash (bot, ikkinchi akkaunt, tezkor bosish) taqiqlanadi. Server tomonida rate-limit
              (60 rep/min, 500ms interval), kunlik XP cap (3000), kunlik YADRO cap (500) va anomaliya
              tekshiruvi mavjud. Aldash aniqlansa, hisob bloklanishi mumkin.
            </p>
          </section>

          <section>
            <h3 style={{ fontWeight: 700, marginBottom: 8, color: 'var(--orange)' }}>3. YADRO valyutasi</h3>
            <p className="text-dim small" style={{ lineHeight: 1.7 }}>
              YADRO — o'yin ichidagi virtual valyuta. Real pul bilan sotib olinmaydi. Boss g'alabasi,
              duel g'alabasi, kunlik bonus va referral orqali olinadi. Do'konda skin sotib olish uchun ishlatiladi.
              YADRO real pulga almashtirilmaydi.
            </p>
          </section>

          <section>
            <h3 style={{ fontWeight: 700, marginBottom: 8, color: 'var(--orange)' }}>4. Duellar</h3>
            <p className="text-dim small" style={{ lineHeight: 1.7 }}>
              Online duellar Realtime orqali ishlaydi. Duel replari profilingizga qo'shilmaydi — faqat poyga uchun.
              G'olib +100 XP va YADRO oladi (maqsadga proporsional, min 10 rep). Suiiste'molga qarshi cheklovlar mavjud.
            </p>
          </section>

          <section>
            <h3 style={{ fontWeight: 700, marginBottom: 8, color: 'var(--orange)' }}>5. Skinlar va kosmetika</h3>
            <p className="text-dim small" style={{ lineHeight: 1.7 }}>
              Sotib olingan skinlar doim sizniki. Tanlangan skin boshqa qurilmada ham saqlanadi (bazadan).
              Skinlar faqat kamera skeleti rangini o'zgartiradi — o'yin afzalligi bermaydi (pay-to-win emas).
            </p>
          </section>

          <section>
            <h3 style={{ fontWeight: 700, marginBottom: 8, color: 'var(--orange)' }}>6. Hisob mas'uliyati</h3>
            <p className="text-dim small" style={{ lineHeight: 1.7 }}>
              Hisobingiz xavfsizligi uchun o'zingiz mas'ulsiz. Parolni hech kimga bermang.
              Hisobni o'chirish — qaytarib bo'lmaydigan amal.
            </p>
          </section>

          <section>
            <h3 style={{ fontWeight: 700, marginBottom: 8, color: 'var(--orange)' }}>7. O'zgarishlar</h3>
            <p className="text-dim small" style={{ lineHeight: 1.7 }}>
              Shartlar o'zgarishi mumkin. Muhim o'zgarishlar ilova ichida e'lon qilinadi.
            </p>
          </section>

          <p className="tiny text-dim text-center mt-12">Oxirgi yangilanish: 2026</p>
        </div>

        <button className="btn btn-primary btn-block mt-18" onClick={onClose}>{t('common.back')}</button>
      </div>
    </div>
  );
}
