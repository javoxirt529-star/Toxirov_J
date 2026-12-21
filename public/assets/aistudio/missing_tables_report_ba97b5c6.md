# Missing Tables Analysis Report

**Date:** 2026-12-19  
**Status:** ✅ phase6_migration.sql and phase11_migration.sql **EXIST** in the migrations folder.

---

## 1. phase11_migration.sql — Complete Table Definitions Found

### `public.shop_items`
```sql
create table if not exists public.shop_items (
  id integer primary key,
  kind text not null check (kind in ('skeleton_skin','profile_frame','counter_style','sound')),
  name text not null,
  description text not null default '',
  rarity text not null check (rarity in ('Oddiy','Noyob','Epik','Afsonaviy')),
  price integer not null default 0 check (price >= 0),
  config jsonb not null default '{}'::jsonb,
  active boolean not null default true,
  sort_order integer not null default 0
);
```

**Columns Required by Downstream Functions:**
| Column | Used By | Purpose |
|--------|---------|---------|
| `id` | purchase_item (ph11,12,16), equip_item, admin_grant_item, admin_revoke_item, finish_duel (indirect) | PK, lookup |
| `kind` | equip_item, get_my_items | Groups equip slots (skeleton_skin, profile_frame, counter_style, sound) |
| `name` | admin_grant_item (details log), seed display | Display |
| `price` | purchase_item (ph11,12,16) | Cost deduction |
| `active` | purchase_item (ph11,12,16) | Only active items purchasable |
| `config` | equip_item, get_my_items → SkinConfig | Frontend rendering |
| `available_until` | ⚠️ **MISSING from phase11** — used by purchase_item (ph12,16) for expiry check | Limited-time skins |

**Primary Key:** `id` (integer, not serial — seeded with explicit IDs 1-10)  
**Indexes:** PK only (no additional indexes defined)  
**RLS:** Enabled, policy `"shop_items_read"` — SELECT for anon+authenticated WHERE `active = true` (note: phase11 policy uses `using (true)` but purchase_item filters `active = true`)

---

### `public.user_items`
```sql
create table if not exists public.user_items (
  user_id uuid not null references public.profiles(id) on delete cascade,
  item_id integer not null references public.shop_items(id) on delete cascade,
  acquired_at timestamptz not null default now(),
  primary key (user_id, item_id)
);
```

**Columns Required by Downstream Functions:**
| Column | Used By | Purpose |
|--------|---------|---------|
| `user_id` | purchase_item (ph11,12,16), admin_grant_item, admin_revoke_item, get_my_items | Ownership |
| `item_id` | purchase_item, equip_item, admin_grant_item, admin_revoke_item, get_my_items | Item reference |
| `acquired_at` | Not directly used in RPCs | Audit/history |

**Primary Key:** `(user_id, item_id)` — **composite, prevents duplicate ownership**  
**Foreign Keys:** `user_id → profiles(id) ON DELETE CASCADE`, `item_id → shop_items(id) ON DELETE CASCADE`  
**Indexes:** PK only (composite)  
**RLS:** Enabled, policy `"user_items_select_own"` — SELECT for authenticated WHERE `user_id = auth.uid()`  
**Grants:** SELECT to authenticated

---

### `public.user_equipped`
```sql
create table if not exists public.user_equipped (
  user_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null,
  item_id integer not null references public.shop_items(id) on delete cascade,
  equipped_at timestamptz not null default now(),
  primary key (user_id, kind)
);
```

**Columns Required by Downstream Functions:**
| Column | Used By | Purpose |
|--------|---------|---------|
| `user_id` | equip_item, admin_revoke_item, get_my_items | Ownership |
| `kind` | equip_item (from shop_items.kind), get_my_items | Equipment slot (one per kind) |
| `item_id` | equip_item, admin_revoke_item, get_my_items | Currently equipped item |
| `equipped_at` | Not directly used | Audit |

**Primary Key:** `(user_id, kind)` — **one equipped item per kind per user**  
**Foreign Keys:** `user_id → profiles(id) ON DELETE CASCADE`, `item_id → shop_items(id) ON DELETE CASCADE`  
**Indexes:** PK only  
**RLS:** Enabled, policy `"user_equipped_select_own"` — SELECT for authenticated WHERE `user_id = auth.uid()`  
**Grants:** SELECT to authenticated

---

## 2. Functions Using These Tables

| Function | Migration | Tables Used | Operations |
|----------|-----------|-------------|------------|
| `purchase_item` | phase11 (v1) | shop_items, user_items, wallets, wallet_ledger | SELECT shop_items (active, price), EXISTS user_items, INSERT user_items, UPDATE wallets, INSERT wallet_ledger |
| `purchase_item` | phase12 (v2) | shop_items, user_items, wallets, wallet_ledger | Same + is_caller_admin(), re-reads balance |
| `purchase_item` | phase16 (v3) | shop_items, user_items, wallets, wallet_ledger | **FOR UPDATE shop_items**, FOR UPDATE wallets, wallet_ledger purchase_ref_id dedup, ON CONFLICT DO NOTHING user_items |
| `equip_item` | phase11 | shop_items, user_items, user_equipped | SELECT shop_items.kind, EXISTS user_items, INSERT/UPDATE user_equipped (ON CONFLICT kind) |
| `get_my_items` | phase11 | user_items, user_equipped | SELECT jsonb_agg from both |
| `admin_grant_item` | phase12 | shop_items, user_items, admin_log | SELECT shop_items, INSERT user_items (ON CONFLICT), INSERT admin_log |
| `admin_revoke_item` | phase12 | user_items, user_equipped, admin_log | DELETE user_items, DELETE user_equipped, INSERT admin_log |
| `finish_duel` | phase10 | wallets, wallet_ledger (via award_currency) | Indirect — awards currency, doesn't directly touch shop tables |

---

## 3. Missing/Incomplete Definitions in phase11

### ⚠️ `shop_items.available_until` — **MISSING COLUMN**
- **Used by:** `purchase_item` in phase12 (line 179) and phase16 (line 37)
- **Check:** `if v_item.available_until is not null and v_item.available_until < now() then raise exception 'expired';`
- **Required:** Add `available_until timestamptz` column to shop_items

### ⚠️ `user_equipped` — **Grants Incomplete for equip_item/admin_revoke_item**
- **equip_item** does `INSERT ... ON CONFLICT (user_id, kind) DO UPDATE` — requires **INSERT + UPDATE** grants
- **admin_revoke_item** does `DELETE FROM user_equipped` — requires **DELETE** grant
- **Current grants in phase11:** Only `GRANT SELECT ON public.user_equipped TO authenticated;`
- **Fix needed:**
  ```sql
  GRANT SELECT, INSERT, UPDATE, DELETE ON public.user_equipped TO authenticated;
  ```

### ⚠️ `user_items` — **Grants Incomplete for purchase_item/admin_grant_item/admin_revoke_item**
- **purchase_item** does `INSERT INTO user_items` — requires **INSERT** grant
- **admin_grant_item** does `INSERT INTO user_items ON CONFLICT` — requires **INSERT** grant
- **admin_revoke_item** does `DELETE FROM user_items` — requires **DELETE** grant
- **Current grants in phase11:** Only `GRANT SELECT ON public.user_items TO authenticated;`
- **Fix needed:**
  ```sql
  GRANT SELECT, INSERT, DELETE ON public.user_items TO authenticated;
  ```

### ⚠️ `shop_items` — **Grants Incomplete for purchase_item (FOR UPDATE)**
- **phase16 purchase_item** does `SELECT ... FROM shop_items ... FOR UPDATE` — requires **SELECT** (already granted)
- **FOR UPDATE** requires `SELECT` + row lock — works with current grants since owner can select
- **But:** If RLS policy `using (true)` allows anon, FOR UPDATE by authenticated should work

---

## 4. phase6_migration.sql — Contents Confirmed

**Only contains:**
1. **Policy fix:** `duel_players` SELECT policy — allows participants to read each other
2. **Function:** `get_duel_state(uuid)` — returns duel + players with usernames

**Does NOT create:** shop_items, user_items, user_equipped, wallets, wallet_ledger

---

## 5. Execution Order With phase11 Included

```
phase6_migration.sql  (after schema.sql - duel policy fix + get_duel_state v1)
       ↓
phase11_migration.sql  (shop_items, user_items, user_equipped + purchase_item v1, equip_item, get_my_items + 10 skins seed)
       ↓
phase9_migration.sql   (bosses expansion + boss_sessions + record_rep v2)
       ↓
phase10_migration.sql  (duels expansion + wallets/wallet_ledger + create_duel v2, start_duel v2, finish_duel, duel_rep v2, award_currency, handle_new_user v2, record_rep v3)
       ↓
phase12_migration.sql  (admin_log + wallet_ledger note/admin_id + is_caller_admin + admin_* + purchase_item v2 + record_rep v4)
       ↓
phase16_purchase_fix.sql  (wallet_ledger purchase_ref_id + purchase_item v3 with FOR UPDATE + idempotency)
       ↓
phase17_record_rep_fix.sql  (record_rep v5 with clock_timestamp()::date fix)
```

---

## 6. Summary of Required Fixes Before Applying Migrations

| Issue | Location | Fix |
|-------|----------|-----|
| `shop_items.available_until` missing | phase11_migration.sql | Add column: `available_until timestamptz` |
| `user_items` grants insufficient | phase11_migration.sql | `GRANT SELECT, INSERT, DELETE ON public.user_items TO authenticated;` |
| `user_equipped` grants insufficient | phase11_migration.sql | `GRANT SELECT, INSERT, UPDATE, DELETE ON public.user_equipped TO authenticated;` |
| `shop_items` RLS policy uses `using (true)` | phase11_migration.sql | Consider `using (active = true)` for consistency with purchase_item filter |

**All table structures, PKs, FKs, indexes, and base RLS policies are fully defined in phase11_migration.sql.** Only the 4 items above need correction before running the migration sequence.