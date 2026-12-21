# Pushup Legends - Deep SQL Migration Analysis

**Analysis Date:** 2026-12-19  
**Total Files:** 6 migration files  
**Purpose:** Determine exact execution order for empty staging database, identify forward references, verify no function downgrades

---

## 1. Object Inventory by Migration File

### schema.sql (Base Schema)
**Tables Created:**
- `public.bosses` (id, name, hp, xp, unlock_level, emoji)
- `public.mission_config` (id, type, target, bonus_xp, label)
- `public.profiles` (id, full_name, username, xp, pushups, completed, best_streak, streak, last_active_date, last_rep_at, is_admin, banned, anomaly_flags, created_at)
- `public.rep_log` (id, user_id, reps, boss_id, xp, session_id, source, created_at)
- `public.daily_progress` (user_id, day, pushups, bosses_defeated, bonus_xp)
- `public.daily_mission_awards` (user_id, day, mission_id)
- `public.user_achievements` (user_id, achievement_id, unlocked_at)
- `public.duels` (id, code, boss_id, target_reps, status, created_by, winner_id, created_at, started_at, finished_at)
- `public.duel_players` (duel_id, user_id, reps, finished_at)

**Functions Created (SECURITY DEFINER):**
- `public.get_level(integer)` → returns integer
- `public.handle_new_user()` → trigger function
- `public.username_available(text)` → returns boolean
- `public.get_leaderboard(text)` → returns table
- `public.unlock_achievements(uuid, integer, integer, integer, boolean)` → returns void
- `public.record_rep(integer, text)` → returns jsonb (VERSION 1 - base)
- `public.sync_offline_reps(jsonb)` → returns jsonb
- `public.create_duel(integer, integer)` → returns jsonb
- `public.join_duel(text)` → returns jsonb
- `public.start_duel(uuid)` → returns jsonb
- `public.duel_rep(uuid)` → returns jsonb

**Triggers:**
- `on_auth_user_created` AFTER INSERT ON auth.users → handle_new_user()

**RLS Policies:** All tables have RLS enabled with appropriate policies
**Grants:** SELECT/EXECUTE grants to authenticated/anon as appropriate

---

### phase9_migration.sql
**Tables Modified:**
- `public.bosses` - ADD columns: difficulty, lore, time_limit_seconds, reward
- `public.boss_sessions` - NEW TABLE (id, session_id, user_id, boss_id, started_at, deadline, status, reps_at_outcome, rewarded, created_at)

**Data:**
- UPSERT 30 bosses (ids 1-30, extending original 12)

**Functions Created/Replaced (SECURITY DEFINER):**
- `public.start_boss_session(integer)` → returns jsonb
- `public.get_boss_session(integer)` → returns jsonb
- `public.end_boss_session(text, text)` → returns void
- `public.record_rep(integer, text)` → returns jsonb (VERSION 2 - adds boss session deadline check, NO currency award)

**RLS Policies:** boss_sessions table with select own policy
**Grants:** EXECUTE on new functions to authenticated

---

### phase10_migration.sql
**Tables Modified:**
- `public.duels` - DROP constraint, ADD constraint target_reps 5-500, ADD columns: time_limit_seconds, deadline
- `public.wallets` - NEW TABLE (user_id, balance, total_earned)
- `public.wallet_ledger` - NEW TABLE (id, user_id, delta, reason, ref_id, created_at) with unique index on (user_id, reason, ref_id) WHERE ref_id IS NOT NULL

**Functions Created/Replaced (SECURITY DEFINER):**
- `public.create_duel(integer, integer, integer)` → returns jsonb (REPLACES schema.sql version - adds p_boss_id, time_limit)
- `public.start_duel(uuid)` → returns jsonb (REPLACES schema.sql version - sets deadline)
- `public.finish_duel(uuid)` → returns jsonb (NEW)
- `public.duel_rep(uuid)` → returns jsonb (REPLACES schema.sql version - checks deadline, awards currency)
- `public.get_duel_state(uuid)` → returns jsonb (NEW)
- `public.award_currency(uuid, integer, text, text)` → returns boolean (NEW, REVOKED from public)
- `public.handle_new_user()` → REPLACES schema.sql version (adds wallet creation)
- `public.record_rep(integer, text)` → returns jsonb (VERSION 3 - adds boss currency award via award_currency)

**RLS Policies:** wallets, wallet_ledger with select own policies
**Grants:** EXECUTE on duel functions to authenticated; award_currency REVOKED from public (internal only)

---

### phase12_migration.sql
**Tables Modified:**
- `public.wallet_ledger` - ADD columns: note, admin_id
- `public.admin_log` - NEW TABLE (id, admin_id, action, target_user_id, target_item_id, details, created_at)

**Functions Created/Replaced (SECURITY DEFINER):**
- `public.is_caller_admin()` → returns boolean (NEW helper)
- `public.admin_adjust_currency(uuid, text, integer, text)` → returns jsonb (NEW)
- `public.admin_grant_item(uuid, integer)` → returns jsonb (NEW)
- `public.admin_revoke_item(uuid, integer)` → returns jsonb (NEW)
- `public.get_admin_log()` → returns jsonb (NEW)
- `public.purchase_item(integer)` → returns jsonb (NEW - free for admin, with expiry check, re-reads balance)
- `public.record_rep(integer, text)` → returns jsonb (VERSION 4 - adds admin bypass for rate-limit/cap/ban/deadline)

**RLS Policies:** admin_log table with RLS (no policies shown - revoked from all)
**Grants:** EXECUTE on admin functions + is_caller_admin + purchase_item + record_rep to authenticated

---

### phase16_purchase_fix.sql
**Tables Modified:**
- `public.wallet_ledger` - ADD column: purchase_ref_id
- Index: `wallet_ledger_purchase_dedup_idx` on (user_id, purchase_ref_id) WHERE purchase_ref_id IS NOT NULL

**Functions Replaced (SECURITY DEFINER):**
- `public.purchase_item(integer)` → returns jsonb (VERSION 2 - adds FOR UPDATE locking on shop_items and wallets, idempotency via wallet_ledger purchase_ref_id dedup, ON CONFLICT DO NOTHING on user_items)

**Dependencies:** Requires `public.shop_items` table (not created in any migration - must exist from earlier phase)  
**Dependencies:** Requires `public.user_items` table (not created in any migration - must exist from earlier phase)  
**Dependencies:** Requires `public.is_caller_admin()` function (from phase12)

---

### phase17_record_rep_fix.sql
**Functions Replaced (SECURITY DEFINER):**
- `public.record_rep(integer, text)` → returns jsonb (VERSION 5 - FIX: v_today := clock_timestamp()::date instead of current_date; preserves admin bypass from phase12; preserves boss currency award from phase10)

**Dependencies:** Requires `public.is_caller_admin()` (phase12), `public.award_currency()` (phase10), `public.bosses` (schema + phase9), `public.boss_sessions` (phase9), `public.mission_config` (schema), `public.daily_progress` (schema), `public.daily_mission_awards` (schema), `public.unlock_achievements` (schema)

---

## 2. Dependency Graph & Forward References

### Critical Forward References (Objects used BEFORE creation):

| Migration | Object Referenced | Defined In | Status |
|-----------|-------------------|------------|--------|
| schema.sql | `public.shop_items` | **MISSING** | ⚠️ NOT CREATED IN ANY MIGRATION |
| schema.sql | `public.user_items` | **MISSING** | ⚠️ NOT CREATED IN ANY MIGRATION |
| schema.sql | `public.user_equipped` | **MISSING** | ⚠️ NOT CREATED IN ANY MIGRATION |
| phase10 | `public.shop_items` (in finish_duel/duel_rep ref) | **MISSING** | ⚠️ NOT CREATED |
| phase12 | `public.shop_items` (purchase_item) | **MISSING** | ⚠️ NOT CREATED |
| phase12 | `public.user_items` (purchase_item, admin_grant/revoke) | **MISSING** | ⚠️ NOT CREATED |
| phase12 | `public.user_equipped` (admin_revoke_item) | **MISSING** | ⚠️ NOT CREATED |
| phase16 | `public.shop_items` (FOR UPDATE) | **MISSING** | ⚠️ NOT CREATED |
| phase16 | `public.user_items` (ON CONFLICT) | **MISSING** | ⚠️ NOT CREATED |
| phase10 | `public.award_currency` called from record_rep | phase10 (same file, earlier) | ✅ OK - same file, defined before use |
| phase12 | `public.is_caller_admin` called from purchase_item, record_rep | phase12 (same file, earlier) | ✅ OK - same file, defined before use |
| phase16 | `public.is_caller_admin` | phase12 | ✅ OK - phase12 runs before phase16 |
| phase17 | `public.is_caller_admin` | phase12 | ✅ OK |
| phase17 | `public.award_currency` | phase10 | ✅ OK - phase10 runs before phase17 |

### Missing Tables (Must be created in a separate migration BEFORE schema.sql or in phase11):
- `public.shop_items` - Required by: purchase_item (phase12, phase16), finish_duel/duel_rep (phase10)
- `public.user_items` - Required by: purchase_item (phase12, phase16), admin_grant_item, admin_revoke_item (phase12)
- `public.user_equipped` - Required by: admin_revoke_item (phase12)

---

## 3. Function Version History (No Downgrades Verified)

### record_rep() - 5 Versions
| Version | File | Key Changes |
|---------|------|-------------|
| v1 | schema.sql | Base: banned, 500ms, 60/min, 3000 XP/day, boss validation, streak, missions, achievements |
| v2 | phase9_migration.sql | Adds boss_sessions deadline check (time_expired), NO currency |
| v3 | phase10_migration.sql | Adds boss currency award via award_currency() |
| v4 | phase12_migration.sql | Adds admin bypass for all checks (banned, too_fast, rate_limit, daily_cap, boss deadline) |
| v5 | phase17_record_rep_fix.sql | **FIX:** v_today := clock_timestamp()::date (was current_date); preserves admin bypass + currency award |

**✅ No downgrade:** Each version adds features. v5 (phase17) is the final intended version.

### create_duel() - 2 Versions
| Version | File | Key Changes |
|---------|------|-------------|
| v1 | schema.sql | (target_reps, boss_id) - target 5-200 |
| v2 | phase10_migration.sql | (target_reps, time_limit_seconds, boss_id) - target 5-500, adds time limit |

**✅ No downgrade:** v2 expands functionality.

### start_duel() - 2 Versions
| Version | File | Key Changes |
|---------|------|-------------|
| v1 | schema.sql | Sets status=live, started_at=now() |
| v2 | phase10_migration.sql | Adds deadline calculation from time_limit_seconds |

**✅ No downgrade:** v2 adds deadline.

### duel_rep() - 2 Versions
| Version | File | Key Changes |
|---------|------|-------------|
| v1 | schema.sql | Basic rep increment, winner XP bonus |
| v2 | phase10_migration.sql | Checks deadline, calls finish_duel on expiry, awards currency |

**✅ No downgrade:** v2 adds time expiry + currency.

### handle_new_user() - 2 Versions
| Version | File | Key Changes |
|---------|------|-------------|
| v1 | schema.sql | Creates profile only |
| v2 | phase10_migration.sql | Also creates wallet row |

**✅ No downgrade:** v2 adds wallet creation.

### purchase_item() - 2 Versions
| Version | File | Key Changes |
|---------|------|-------------|
| v1 | phase12_migration.sql | Free for admin, expiry check, re-reads balance after update |
| v2 | phase16_purchase_fix.sql | **ADD:** FOR UPDATE on shop_items + wallets, wallet_ledger purchase_ref_id dedup, ON CONFLICT DO NOTHING on user_items |

**✅ No downgrade:** v2 adds locking + idempotency.

---

## 4. Recommended Execution Order

```
┌─────────────────────────────────────────────────────────────────┐
│ STEP 0: Create missing shop tables (PRE-REQUISITE)              │
│   CREATE TABLE public.shop_items (...);                         │
│   CREATE TABLE public.user_items (...);                         │
│   CREATE TABLE public.user_equipped (...);                      │
└─────────────────────────────────────────────────────────────────┘
                              ↓
┌─────────────────────────────────────────────────────────────────┐
│ STEP 1: schema.sql                                              │
│   - Base tables, functions, triggers, RLS                       │
│   - record_rep v1, create_duel v1, start_duel v1, duel_rep v1   │
│   - handle_new_user v1                                          │
└─────────────────────────────────────────────────────────────────┘
                              ↓
┌─────────────────────────────────────────────────────────────────┐
│ STEP 2: phase9_migration.sql                                    │
│   - bosses: add columns + 30 rows                               │
│   - boss_sessions table                                         │
│   - start_boss_session, get_boss_session, end_boss_session      │
│   - record_rep v2 (adds deadline check)                         │
└─────────────────────────────────────────────────────────────────┘
                              ↓
┌─────────────────────────────────────────────────────────────────┐
│ STEP 3: phase10_migration.sql                                   │
│   - duels: expand target, add time_limit + deadline             │
│   - wallets, wallet_ledger tables                               │
│   - create_duel v2, start_duel v2, finish_duel, duel_rep v2     │
│   - get_duel_state                                              │
│   - award_currency (internal)                                   │
│   - handle_new_user v2 (adds wallet)                            │
│   - record_rep v3 (adds boss currency award)                    │
│   - backfill wallets                                            │
└─────────────────────────────────────────────────────────────────┘
                              ↓
┌─────────────────────────────────────────────────────────────────┐
│ STEP 4: phase12_migration.sql                                   │
│   - wallet_ledger: add note, admin_id                           │
│   - admin_log table                                             │
│   - is_caller_admin helper                                      │
│   - admin_* functions                                           │
│   - purchase_item v1 (free for admin)                           │
│   - record_rep v4 (admin bypass)                                │
└─────────────────────────────────────────────────────────────────┘
                              ↓
┌─────────────────────────────────────────────────────────────────┐
│ STEP 5: phase16_purchase_fix.sql                                │
│   - wallet_ledger: add purchase_ref_id + dedup index            │
│   - purchase_item v2 (FOR UPDATE locking + idempotency)         │
└─────────────────────────────────────────────────────────────────┘
                              ↓
┌─────────────────────────────────────────────────────────────────┐
│ STEP 6: phase17_record_rep_fix.sql                              │
│   - record_rep v5 (FIX: clock_timestamp()::date + preserves all)│
└─────────────────────────────────────────────────────────────────┘
```

---

## 5. Verification SELECT Queries (Run After Each Step)

### After STEP 0 (Shop Tables):
```sql
-- Verify shop tables exist
SELECT table_name FROM information_schema.tables 
WHERE table_schema = 'public' AND table_name IN ('shop_items', 'user_items', 'user_equipped');

-- Verify shop_items has required columns for purchase_item
SELECT column_name, data_type FROM information_schema.columns 
WHERE table_schema = 'public' AND table_name = 'shop_items' 
AND column_name IN ('id', 'name', 'price', 'active', 'available_until');
```

### After STEP 1 (schema.sql):
```sql
-- Core tables
SELECT table_name FROM information_schema.tables 
WHERE table_schema = 'public' 
AND table_name IN ('bosses', 'mission_config', 'profiles', 'rep_log', 'daily_progress', 
                   'daily_mission_awards', 'user_achievements', 'duels', 'duel_players');

-- Functions exist
SELECT routine_name FROM information_schema.routines 
WHERE routine_schema = 'public' 
AND routine_name IN ('get_level', 'handle_new_user', 'username_available', 'get_leaderboard',
                     'unlock_achievements', 'record_rep', 'sync_offline_reps', 'create_duel',
                     'join_duel', 'start_duel', 'duel_rep');

-- Trigger exists
SELECT trigger_name FROM information_schema.triggers 
WHERE trigger_name = 'on_auth_user_created' AND event_object_table = 'users' AND event_object_schema = 'auth';

-- RLS enabled
SELECT tablename, rowsecurity FROM pg_tables 
WHERE schemaname = 'public' AND tablename IN ('bosses', 'mission_config', 'profiles', 'rep_log', 
                                               'daily_progress', 'daily_mission_awards', 'user_achievements',
                                               'duels', 'duel_players');

-- record_rep version check (should be v1 - no currency, no admin bypass, current_date)
SELECT prosrc FROM pg_proc WHERE proname = 'record_rep' AND pronamespace = 'public'::regnamespace;
-- Should contain: v_today date := current_date;
-- Should NOT contain: v_is_admin, award_currency, is_caller_admin
```

### After STEP 2 (phase9_migration.sql):
```sql
-- Bosses expanded
SELECT count(*) as boss_count, max(id) as max_id FROM public.bosses;
-- Should be 30 bosses, max id 30

-- New columns on bosses
SELECT column_name FROM information_schema.columns 
WHERE table_schema = 'public' AND table_name = 'bosses' 
AND column_name IN ('difficulty', 'lore', 'time_limit_seconds', 'reward');

-- boss_sessions table
SELECT table_name FROM information_schema.tables 
WHERE table_schema = 'public' AND table_name = 'boss_sessions';

-- New functions
SELECT routine_name FROM information_schema.routines 
WHERE routine_schema = 'public' 
AND routine_name IN ('start_boss_session', 'get_boss_session', 'end_boss_session');

-- record_rep v2 check
SELECT prosrc FROM pg_proc WHERE proname = 'record_rep' AND pronamespace = 'public'::regnamespace;
-- Should contain: v_bs public.boss_sessions%rowtype; v_time_expired; deadline check
-- Should NOT contain: award_currency, v_is_admin
```

### After STEP 3 (phase10_migration.sql):
```sql
-- Duels expanded
SELECT column_name FROM information_schema.columns 
WHERE table_schema = 'public' AND table_name = 'duels' 
AND column_name IN ('time_limit_seconds', 'deadline');

-- Wallets tables
SELECT table_name FROM information_schema.tables 
WHERE table_schema = 'public' AND table_name IN ('wallets', 'wallet_ledger');

-- Wallet ledger dedup index
SELECT indexname FROM pg_indexes 
WHERE schemaname = 'public' AND tablename = 'wallet_ledger' 
AND indexname = 'wallet_ledger_dedup_idx';

-- New/replaced functions
SELECT routine_name FROM information_schema.routines 
WHERE routine_schema = 'public' 
AND routine_name IN ('create_duel', 'start_duel', 'finish_duel', 'duel_rep', 'get_duel_state', 'award_currency');

-- award_currency is REVOKED from public
SELECT has_function_privilege('authenticated', 'public.award_currency(uuid, integer, text, text)', 'execute') as can_execute;
-- Should be FALSE

-- handle_new_user v2 check (creates wallet)
SELECT prosrc FROM pg_proc WHERE proname = 'handle_new_user' AND pronamespace = 'public'::regnamespace;
-- Should contain: insert into public.wallets (user_id) values (new.id)

-- record_rep v3 check
SELECT prosrc FROM pg_proc WHERE proname = 'record_rep' AND pronamespace = 'public'::regnamespace;
-- Should contain: v_currency; award_currency(v_id, v_boss.reward, 'boss', p_session_id)
-- Should NOT contain: v_is_admin
```

### After STEP 4 (phase12_migration.sql):
```sql
-- wallet_ledger new columns
SELECT column_name FROM information_schema.columns 
WHERE table_schema = 'public' AND table_name = 'wallet_ledger' 
AND column_name IN ('note', 'admin_id');

-- admin_log table
SELECT table_name FROM information_schema.tables 
WHERE table_schema = 'public' AND table_name = 'admin_log';

-- New functions
SELECT routine_name FROM information_schema.routines 
WHERE routine_schema = 'public' 
AND routine_name IN ('is_caller_admin', 'admin_adjust_currency', 'admin_grant_item', 
                     'admin_revoke_item', 'get_admin_log', 'purchase_item');

-- purchase_item v1 check
SELECT prosrc FROM pg_proc WHERE proname = 'purchase_item' AND pronamespace = 'public'::regnamespace;
-- Should contain: is_caller_admin(); v_price := 0 for admin; re-read balance
-- Should NOT contain: FOR UPDATE on shop_items, purchase_ref_id, ON CONFLICT DO NOTHING

-- record_rep v4 check
SELECT prosrc FROM pg_proc WHERE proname = 'record_rep' AND pronamespace = 'public'::regnamespace;
-- Should contain: v_is_admin; if not v_is_admin then ... banned/too_fast/rate_limit/daily_cap/deadline
-- Should contain: award_currency call
```

### After STEP 5 (phase16_purchase_fix.sql):
```sql
-- wallet_ledger purchase_ref_id column
SELECT column_name FROM information_schema.columns 
WHERE table_schema = 'public' AND table_name = 'wallet_ledger' 
AND column_name = 'purchase_ref_id';

-- Dedup index
SELECT indexname FROM pg_indexes 
WHERE schemaname = 'public' AND tablename = 'wallet_ledger' 
AND indexname = 'wallet_ledger_purchase_dedup_idx';

-- purchase_item v2 check
SELECT prosrc FROM pg_proc WHERE proname = 'purchase_item' AND pronamespace = 'public'::regnamespace;
-- Should contain: FOR UPDATE on shop_items; FOR UPDATE on wallets; purchase_ref_id; 
-- ON CONFLICT (user_id, reason, ref_id) WHERE ref_id IS NOT NULL DO NOTHING;
-- ON CONFLICT (user_id, item_id) DO NOTHING on user_items;
-- already_processed return path
```

### After STEP 6 (phase17_record_rep_fix.sql):
```sql
-- record_rep v5 FINAL check
SELECT prosrc FROM pg_proc WHERE proname = 'record_rep' AND pronamespace = 'public'::regnamespace;
-- MUST contain: v_today date := clock_timestamp()::date;  -- FIXED!
-- MUST NOT contain: v_today date := current_date;
-- MUST contain: v_is_admin; admin bypass logic
-- MUST contain: award_currency call for boss reward
-- Should contain all: banned, too_fast, rate_limit, daily_cap, boss deadline, streak, missions, achievements, unlock_achievements
```

---

## 6. Critical Issues Summary

### 🔴 BLOCKING: Missing Tables (Must Create Before Step 1)
The following tables are referenced but NEVER CREATED in any of the 6 migration files:

1. **`public.shop_items`** - Required by:
   - `purchase_item()` in phase12 (SELECT ... FOR UPDATE)
   - `purchase_item()` in phase16 (SELECT ... FOR UPDATE)
   - `finish_duel()` in phase10 (indirect via award_currency reason='shop'? No, award_currency doesn't query shop_items)
   - `admin_grant_item()`, `admin_revoke_item()` in phase12

2. **`public.user_items`** - Required by:
   - `purchase_item()` in phase12 (INSERT + exists check)
   - `purchase_item()` in phase16 (INSERT ON CONFLICT + exists check)
   - `admin_grant_item()` in phase12 (INSERT ON CONFLICT)
   - `admin_revoke_item()` in phase12 (DELETE)

3. **`public.user_equipped`** - Required by:
   - `admin_revoke_item()` in phase12 (DELETE)

### 🟡 WARNING: phase11_migration.sql Referenced But Not Provided
- phase12 comment says "run after phase11_migration.sql"
- phase9 comment says "run after schema.sql + phase6_migration.sql"
- Missing: phase6, phase7, phase8, phase11 migrations

### 🟢 CONFIRMED: Function Versions Are Monotonic (No Downgrades)
All function replacements add features, never remove. Final versions:
- `record_rep` v5 (phase17) - Complete with all features + midnight fix
- `purchase_item` v2 (phase16) - Complete with locking + idempotency
- `create_duel` v2 (phase10) - Complete with time limits
- `start_duel` v2 (phase10) - Complete with deadline
- `duel_rep` v2 (phase10) - Complete with expiry + currency
- `handle_new_user` v2 (phase10) - Complete with wallet

---

## 7. Recommended Action Plan

1. **Create missing shop migration** (call it `phase0_shop_tables.sql` or `phase11_shop_system.sql`) with:
   ```sql
   CREATE TABLE IF NOT EXISTS public.shop_items (
     id SERIAL PRIMARY KEY,
     name TEXT NOT NULL,
     price INTEGER NOT NULL DEFAULT 0 CHECK (price >= 0),
     active BOOLEAN NOT NULL DEFAULT TRUE,
     available_until TIMESTAMPTZ,
     skin_config JSONB,
     created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
   );
   
   CREATE TABLE IF NOT EXISTS public.user_items (
     user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
     item_id INTEGER NOT NULL REFERENCES public.shop_items(id) ON DELETE CASCADE,
     acquired_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
     PRIMARY KEY (user_id, item_id)
   );
   
   CREATE TABLE IF NOT EXISTS public.user_equipped (
     user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
     item_id INTEGER NOT NULL REFERENCES public.shop_items(id) ON DELETE CASCADE,
     equipped_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
     PRIMARY KEY (user_id, item_id)
   );
   
   -- RLS
   ALTER TABLE public.shop_items ENABLE ROW LEVEL SECURITY;
   CREATE POLICY "shop_items_read" ON public.shop_items FOR SELECT TO anon, authenticated USING (active = TRUE);
   GRANT SELECT ON public.shop_items TO anon, authenticated;
   
   ALTER TABLE public.user_items ENABLE ROW LEVEL SECURITY;
   CREATE POLICY "user_items_own" ON public.user_items FOR SELECT TO authenticated USING (user_id = auth.uid());
   GRANT SELECT ON public.user_items TO authenticated;
   
   ALTER TABLE public.user_equipped ENABLE ROW LEVEL SECURITY;
   CREATE POLICY "user_equipped_own" ON public.user_equipped FOR SELECT TO authenticated USING (user_id = auth.uid());
   GRANT SELECT, INSERT, UPDATE, DELETE ON public.user_equipped TO authenticated;
   ```

2. **Execute in order:** phase0/11 → schema → phase9 → phase10 → phase12 → phase16 → phase17

3. **Run verification queries** after each step as documented above

4. **Final smoke test:** Call each RPC function with test data to verify they execute without error