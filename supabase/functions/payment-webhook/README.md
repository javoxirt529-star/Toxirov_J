# Pushup Legends — To‘lov Webhook Qo‘llanmasi

Bu Edge Function barcha 4 ta to‘lov provayderi uchun tayyorlangan:
- **Payme** (Merchant API JSON-RPC 2.0, Basic Auth)
- **Click** (Prepare / Complete, MD5 imzo tekshiruvi)
- **Uzum Pay** (HMAC-SHA256 `x-uzum-signature`)
- **Stripe** (HMAC-SHA256 `stripe-signature`, vaqt oralig‘i va key rotation tekshiruvi)

## 1. Kalitlarni kiritish (faqat serverga!)
Supabase Dashboard → **Edge Functions → Secrets** bo‘limiga quyidagilarni kiriting (frontend `.env` ga **qo‘ymang**):
- `SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY`
- `PAYME_SECRET_KEY` (Payme’dan olinadi)
- `PAYME_LOGIN` (odatda `Paycom`)
- `CLICK_SECRET_KEY` (Click’dan olinadi)
- `CLICK_SERVICE_ID` (ixtiyoriy qo‘shimcha tekshiruv)
- `UZUM_WEBHOOK_SECRET` (Uzum Pay’dan olinadi)
- `STRIPE_WEBHOOK_SECRET` (Stripe’dan olinadi)

## 2. Deploy qilish
```bash
supabase functions deploy payment-webhook --no-verify-jwt
```

## 3. Provayder kabinetiga kiritiladigan Webhook URL lar
`<PROJECT_REF>` o‘rniga Supabase loyihangiz ID sini yozing:
- Payme:  `https://<PROJECT_REF>.supabase.co/functions/v1/payment-webhook?provider=payme`
- Click:  `https://<PROJECT_REF>.supabase.co/functions/v1/payment-webhook?provider=click`
- Uzum:   `https://<PROJECT_REF>.supabase.co/functions/v1/payment-webhook?provider=uzum`
- Stripe: `https://<PROJECT_REF>.supabase.co/functions/v1/payment-webhook?provider=stripe`

## 4. Qayta tekshirish eslatmasi
- Har bir to‘lov faqat imzo to‘g‘ri bo‘lgandagina `settle_payment_order` RPC orqali hisoblanadi.
- Takroriy webhook xabarlari `payment_webhook_events` jadvali orqali ikki marta hisoblanmaydi.
- To‘lov provayderi ulanmaguncha ilova xavfsiz Sandbox rejimida ishlaydi.
