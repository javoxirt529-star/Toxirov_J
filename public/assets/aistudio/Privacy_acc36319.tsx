import { useT } from '../i18n';

interface Props {
  onClose: () => void;
}

export function Privacy({ onClose }: Props) {
  const { t } = useT();
  return (
    <div className="setup-wrap" style={{ position: 'fixed', inset: 0, background: 'var(--bg)', zIndex: 200, overflow: 'auto', padding: '20px 16px calc(var(--bottomnav-h) + var(--safe-bottom) + 20px)' }}>
      <div className="card" style={{ maxWidth: 680, width: '100%', margin: '0 auto' }}>
        <div className="row between center mb-18">
          <div className="card-title" style={{ marginBottom: 0 }}>🔒 Maxfiylik siyosati</div>
          <button className="btn btn-ghost btn-sm" onClick={onClose}>✕</button>
        </div>

        <div className="col" style={{ gap: 18 }}>
          <section>
            <h3 style={{ fontWeight: 700, marginBottom: 8, color: 'var(--orange)' }}>1. Kamera va video</h3>
            <p className="text-dim small" style={{ lineHeight: 1.7 }}>
              <b style={{ color: 'var(--green)' }}>Muhim:</b> Kamera video hech qachon serverga yuborilmaydi.
              Push-up sanash butunlay qurilmangizda (brauzerda) MediaPipe AI yordamida amalga oshiriladi.
              Video ramkalari qayta ishlanadi va darhol o'chiriladi — saqlanmaydi, uzatilmaydi.
            </p>
          </section>

          <section>
            <h3 style={{ fontWeight: 700, marginBottom: 8, color: 'var(--orange)' }}>2. Hisob ma'lumotlari</h3>
            <p className="text-dim small" style={{ lineHeight: 1.7 }}>
              Ro'yxatdan o'tganda quyidagilar saqlanadi: to'liq ism, username, email (Supabase Auth).
              Parol xeshlangan holda saqlanadi — biz uni ko'ra olmaymiz. profilingiz (XP, push-uplar, bosslar)
              o'yin ishlashi uchun saqlanadi.
            </p>
          </section>

          <section>
            <h3 style={{ fontWeight: 700, marginBottom: 8, color: 'var(--orange)' }}>3. YADRO valyutasi va sotib olishlar</h3>
            <p className="text-dim small" style={{ lineHeight: 1.7 }}>
              YADRO balansingiz va harakatlar tarixi (ledger) serverda saqlanadi. Barcha o'zgarishlar
              faqat server tomonidagi RPC orqali amalga oshiriladi — mijoz tomonidan to'g'ridan-to'g'ri
              o'zgartirib bo'lmaydi.
            </p>
          </section>

          <section>
            <h3 style={{ fontWeight: 700, marginBottom: 8, color: 'var(--orange)' }}>4. Cookie va localStorage</h3>
            <p className="text-dim small" style={{ lineHeight: 1.7 }}>
              Ilova localStorage dan foydalanadi: til tanlovi, ovoz/tebranish sozlamalari, onboarding ko'rildi,
              oflayn rep navbati. Tashqi cookie lar ishlatilmaydi (Sentry faqat xatolarni yuboradi, DSN o'rnatilgan bo'lsa).
            </p>
          </section>

          <section>
            <h3 style={{ fontWeight: 700, marginBottom: 8, color: 'var(--orange)' }}>5. Uchinchi tomon xizmatlari</h3>
            <p className="text-dim small" style={{ lineHeight: 1.7 }}>
              Supabase (autentifikatsiya, ma'lumotlar bazasi), Google OAuth (ixtiyoriy kirish),
              Sentry (xatolarni kuzatish, DSN o'rnatilgan bo'lsa). MediaPipe wasm fayllari bizning serverimizda joylashgan.
            </p>
          </section>

          <section>
            <h3 style={{ fontWeight: 700, marginBottom: 8, color: 'var(--orange)' }}>6. Hisobni o'chirish</h3>
            <p className="text-dim small" style={{ lineHeight: 1.7 }}>
              Profil sahifasida "Hisobni o'chirish" orqali o'z ma'lumotlaringizni butunlay o'chirishingiz mumkin.
              Bu amal qaytarib bo'lmaydi — barcha XP, YADRO, skinlar va tarix o'chiriladi.
            </p>
          </section>

          <section>
            <h3 style={{ fontWeight: 700, marginBottom: 8, color: 'var(--orange)' }}>7. Bog'lanish</h3>
            <p className="text-dim small" style={{ lineHeight: 1.7 }}>
              Maxfiylik bilan bog'liq savollar bo'lsa, ilova ichidagi qo'llab-quvvatlashga murojaat qiling.
            </p>
          </section>

          <p className="tiny text-dim text-center mt-12">Oxirgi yangilanish: 2026</p>
        </div>

        <button className="btn btn-primary btn-block mt-18" onClick={onClose}>{t('common.back')}</button>
      </div>
    </div>
  );
}
