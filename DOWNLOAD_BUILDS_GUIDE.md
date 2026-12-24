# Pushup Legends — Ilova fayllarini yig‘ish qo‘llanmasi (Android / Windows / macOS)

Loyihada **GitHub Actions** orqali tayyor o‘rnatish fayllarini avtomatik yig‘ish sozlab qo‘yildi:
- **Android:** `PushupLegends-Android.apk` (Capacitor)
- **Windows:** `PushupLegends-Windows-Setup.exe` (Electron NSIS)
- **MacBook:** `PushupLegends-macOS-arm64.dmg` (M1/M2/M3/M4) va `PushupLegends-macOS-x64.dmg` (Intel)

## 1. Muhim: GitHub Secrets ni bir marta kiritib qo‘ying
Ilovalar jonli Supabase bazangizga ulanishi uchun:
**GitHub repo → Settings → Secrets and variables → Actions → New repository secret**:
- `VITE_SUPABASE_URL` — Supabase URL
- `VITE_SUPABASE_ANON_KEY` — Supabase anon/publishable key
- `VITE_SENTRY_DSN` — ixtiyoriy

*(Agar bularni kiritmasangiz, yig‘ilgan ilovalar Demo rejimda ishlaydi.)*

## 2. Fayllarni yig‘ish (2 xil usul)

### A-usul: Qo‘lda ishga tushirish (tez tekshirish)
1. GitHub repoda **Actions** tabini oching.
2. **Build Android APK** → **Run workflow** ni bosing.
3. **Build Desktop Apps (Windows & macOS)** → **Run workflow** ni bosing.
4. Tugagach (~5–10 daqiqa), har bir run sahifasining pastidagi **Artifacts** bo‘limidan tayyor `.apk`, `.exe`, `.dmg` fayllarini yuklab oling.

### B-usul: Doimiy Telegram bot havolalari (Releases)
VS Code terminalida versiya tag’ini push qiling:
```bash
git tag v1.0.0
git push origin v1.0.0
```
GitHub Actions avtomatik ravishda barcha fayllarni yig‘ib **Releases** bo‘limiga joylashtiradi.

## 3. Telegram botga qo‘yiladigan to‘g‘ridan-to‘g‘ri havolalar
`<USERNAME>/<REPO>` o‘rniga o‘zingizning repo nomingizni qo‘ying (masalan `javoxirt529-star/Toxirov_J`):
- **Android (.apk):** `https://github.com/javoxirt529-star/Toxirov_J/releases/latest/download/PushupLegends-Android.apk`
- **Windows (.exe):** `https://github.com/javoxirt529-star/Toxirov_J/releases/latest/download/PushupLegends-Windows-Setup.exe`
- **MacBook M1–M4 (.dmg):** `https://github.com/javoxirt529-star/Toxirov_J/releases/latest/download/PushupLegends-macOS-arm64.dmg`
- **MacBook Intel (.dmg):** `https://github.com/javoxirt529-star/Toxirov_J/releases/latest/download/PushupLegends-macOS-x64.dmg`
- **iPhone:** `https://toxirov-j.netlify.app` *(Safari → Share → Add to Home Screen — bepul va App Store’siz ilova bo‘ladi.)*

## Eslatma
- Imzolanmagan (unsigned) `.exe` va `.dmg` fayllarni birinchi marta ochganda Windows ("More info → Run anyway") yoki macOS (Right-click → Open) ogohlantirish chiqarishi normal.
- Google Play / App Store’ga joylash uchun keyinchalik rasmiy developer akkauntlar ($25 Google Play, $99/yil Apple Developer) va signing kalitlar ulanadi.
