-- FROG Coffee Club — pgTAP Loyalty Idempotency, Hold Expiry, Authorization & Refund Test Suite
-- Compatible with `supabase test db` and transactional execution (`BEGIN ... ROLLBACK`).

begin;

create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(23);

-- Create synthetic test users (@demo.frog only) — rolled back at end of test
insert into auth.users (id, email, raw_user_meta_data, aud, role)
values
  ('aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa', 'loyalty.a@demo.frog', '{"full_name":"Loyalty Member A","preferred_locale":"fr"}'::jsonb, 'authenticated', 'authenticated'),
  ('bbbbbbbb-2222-4222-8222-bbbbbbbbbbbb', 'loyalty.b@demo.frog', '{"full_name":"Loyalty Member B","preferred_locale":"en"}'::jsonb, 'authenticated', 'authenticated'),
  ('cccccccc-3333-4333-8333-cccccccccccc', 'loyalty.barista@demo.frog', '{"full_name":"Loyalty Barista"}'::jsonb, 'authenticated', 'authenticated'),
  ('dddddddd-4444-4444-8444-dddddddddddd', 'loyalty.manager@demo.frog', '{"full_name":"Loyalty Manager"}'::jsonb, 'authenticated', 'authenticated');

insert into public.staff_roles (user_id, store_id, role, is_active)
select 'cccccccc-3333-4333-8333-cccccccccccc', s.id, 'barista', true
from public.stores s where s.slug = 'gauthier-casablanca';

insert into public.staff_roles (user_id, store_id, role, is_active)
select 'dddddddd-4444-4444-8444-dddddddddddd', s.id, 'manager', true
from public.stores s where s.slug = 'gauthier-casablanca';

-- 1. Barista seeds Member A with 100 points (1000 DH sale)
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"cccccccc-3333-4333-8333-cccccccccccc","role":"authenticated"}', true);

select is(
  (
    select (r ->> 'balance_after')::int
    from public.record_verified_sale(
      (select id from public.stores where slug = 'gauthier-casablanca'),
      (select id from public.memberships where user_id = 'aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa'),
      'SAPHIR-P08-SEED', 100000, 0, 0, null, 'staff_manual', 'idem-p08-seed'
    ) as r
  ),
  100,
  '1000 DH seed sale grants Member A 100 available points'
);

-- 2. record_verified_sale idempotent replay includes balance_after and idempotent_replay = true
select is(
  (
    select (r ->> 'idempotent_replay')::boolean || ':' || (r ->> 'balance_after')::int
    from public.record_verified_sale(
      (select id from public.stores where slug = 'gauthier-casablanca'),
      (select id from public.memberships where user_id = 'aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa'),
      'SAPHIR-P08-SEED', 100000, 0, 0, null, 'staff_manual', 'idem-p08-seed'
    ) as r
  ),
  'true:100',
  'record_verified_sale idempotent replay returns idempotent_replay = true and balance_after'
);

-- 3. record_verified_sale rejects idempotency_key reused with a different external_receipt_id
select throws_ok(
  $$
    select public.record_verified_sale(
      (select id from public.stores where slug = 'gauthier-casablanca'),
      (select id from public.memberships where user_id = 'aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa'),
      'SAPHIR-P08-OTHER', 100000, 0, 0, null, 'staff_manual', 'idem-p08-seed'
    )
  $$,
  '23505',
  null,
  'record_verified_sale rejects reused idempotency_key with a different external_receipt_id (23505)'
);

-- 4. Member A reserves CAFE_10DH hold (20 pts)
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa","role":"authenticated"}', true);

select is(
  (
    select (r ->> 'idempotent_replay')::boolean
      || ':' || (r ->> 'points_reserved')::int
      || ':' || ((r ->> 'token') like 'frog_r_%')::text
    from public.reserve_reward_hold(
      (select id from public.rewards where code = 'CAFE_10DH'),
      'idem-p08-hold-1'
    ) as r
  ),
  'false:20:true',
  'reserve_reward_hold creates active hold with opaque frog_r_ token'
);

-- 5. reserve_reward_hold idempotent replay with same reward_id + key returns replay without duplicate hold
select is(
  (
    select (r ->> 'idempotent_replay')::boolean
      || ':' || (
        select count(*)::int
        from public.redemption_holds
        where membership_id = (select id from public.memberships where user_id = 'aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa')
          and status = 'reserved'
      )
      || ':' || (
        select points_available
        from public.loyalty_accounts
        where membership_id = (select id from public.memberships where user_id = 'aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa')
      )
    from public.reserve_reward_hold(
      (select id from public.rewards where code = 'CAFE_10DH'),
      'idem-p08-hold-1'
    ) as r
  ),
  'true:1:80',
  'reserve_reward_hold replay returns idempotent_replay = true without creating a second hold'
);

-- 6. reserve_reward_hold rejects idempotency key conflict on a different reward_id (23505)
select throws_ok(
  $$
    select public.reserve_reward_hold(
      (select id from public.rewards where code = 'CAFE_20DH'),
      'idem-p08-hold-1'
    )
  $$,
  '23505',
  null,
  'reserve_reward_hold rejects reusing idempotency_key for a different reward_id (23505)'
);

-- 7. Member B cannot release Member A's hold (42501)
select set_config('request.jwt.claims', '{"sub":"bbbbbbbb-2222-4222-8222-bbbbbbbbbbbb","role":"authenticated"}', true);

select throws_ok(
  $$
    select public.release_reward_hold(
      (select id from public.redemption_holds where idempotency_key = 'idem-p08-hold-1')
    )
  $$,
  '42501',
  null,
  'Another member cannot release Member A''s reward hold (42501)'
);

-- 8. Member A releases own hold -> status released and points restored
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa","role":"authenticated"}', true);

select is(
  (
    select (r ->> 'status')
      || ':' || (
        select points_available || ':' || points_held
        from public.loyalty_accounts
        where membership_id = (select id from public.memberships where user_id = 'aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa')
      )
    from public.release_reward_hold(
      (select id from public.redemption_holds where idempotency_key = 'idem-p08-hold-1')
    ) as r
  ),
  'released:100:0',
  'Member A releases hold and points_held returns cleanly to points_available'
);

-- 9. release_reward_hold idempotent replay does not double-credit points_available
select is(
  (
    select (r ->> 'status')
      || ':' || (
        select points_available || ':' || points_held
        from public.loyalty_accounts
        where membership_id = (select id from public.memberships where user_id = 'aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa')
      )
    from public.release_reward_hold(
      (select id from public.redemption_holds where idempotency_key = 'idem-p08-hold-1')
    ) as r
  ),
  'released:100:0',
  'Second call to release_reward_hold is idempotent without double-crediting points'
);

-- 10. Barista cannot redeem an already released hold
select set_config('request.jwt.claims', '{"sub":"cccccccc-3333-4333-8333-cccccccccccc","role":"authenticated"}', true);

select throws_ok(
  $$
    select public.record_verified_sale(
      (select id from public.stores where slug = 'gauthier-casablanca'),
      (select id from public.memberships where user_id = 'aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa'),
      'SAPHIR-P08-REL-FAIL', 4500, 0, 0,
      (select id from public.redemption_holds where idempotency_key = 'idem-p08-hold-1'),
      'staff_manual', 'idem-p08-rel-fail'
    )
  $$,
  'P0001',
  null,
  'record_verified_sale rejects a released redemption hold (P0001)'
);

-- Create a second hold and force expiry in the past to test expiry enforcement & auto-release
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa","role":"authenticated"}', true);
select public.reserve_reward_hold(
  (select id from public.rewards where code = 'CAFE_10DH'),
  'idem-p08-hold-exp'
);

reset role;
update public.redemption_holds
set expires_at = now() - interval '1 minute'
where idempotency_key = 'idem-p08-hold-exp';

-- 11. Barista cannot redeem an expired hold (P0001)
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"cccccccc-3333-4333-8333-cccccccccccc","role":"authenticated"}', true);

select throws_ok(
  $$
    select public.record_verified_sale(
      (select id from public.stores where slug = 'gauthier-casablanca'),
      (select id from public.memberships where user_id = 'aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa'),
      'SAPHIR-P08-EXP-FAIL', 4500, 0, 0,
      (select id from public.redemption_holds where idempotency_key = 'idem-p08-hold-exp'),
      'staff_manual', 'idem-p08-exp-fail'
    )
  $$,
  'P0001',
  null,
  'record_verified_sale rejects an expired redemption hold (P0001)'
);

-- 12. Member A reserves CAFE_20DH -> stale expired hold is auto-expired and new hold succeeds
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa","role":"authenticated"}', true);

select is(
  (
    select (r ->> 'status')
      || ':' || (select status from public.redemption_holds where idempotency_key = 'idem-p08-hold-exp')
      || ':' || (
        select points_available || ':' || points_held
        from public.loyalty_accounts
        where membership_id = (select id from public.memberships where user_id = 'aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa')
      )
    from public.reserve_reward_hold(
      (select id from public.rewards where code = 'CAFE_20DH'),
      'idem-p08-hold-2'
    ) as r
  ),
  'reserved:expired:60:40',
  'Expired hold is automatically released and replaced by new 40-point CAFE_20DH hold'
);

-- 13. Barista consumes CAFE_20DH hold on 100 DH cafe sale (80 DH net paid -> +8 pts, 40 redeemed, 68 available)
select set_config('request.jwt.claims', '{"sub":"cccccccc-3333-4333-8333-cccccccccccc","role":"authenticated"}', true);

select is(
  (
    select (r ->> 'points_earned')::int
      || ':' || (r ->> 'points_redeemed')::int
      || ':' || (r ->> 'balance_after')::int
    from public.record_verified_sale(
      (select id from public.stores where slug = 'gauthier-casablanca'),
      (select id from public.memberships where user_id = 'aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa'),
      'SAPHIR-P08-REDEEM', 10000, 0, 0,
      (select id from public.redemption_holds where idempotency_key = 'idem-p08-hold-2'),
      'staff_manual', 'idem-p08-sale-redeem'
    ) as r
  ),
  '8:40:68',
  'record_verified_sale consumes CAFE_20DH hold and awards 8 pts on 80 DH net paid'
);

-- 14. Member A cannot release an already consumed hold (P0001)
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa","role":"authenticated"}', true);

select throws_ok(
  $$
    select public.release_reward_hold(
      (select id from public.redemption_holds where idempotency_key = 'idem-p08-hold-2')
    )
  $$,
  'P0001',
  null,
  'Cannot release an already consumed redemption hold (P0001)'
);

-- 15. Manager executes partial refund (30 DH of 80 DH net paid)
select set_config('request.jwt.claims', '{"sub":"dddddddd-4444-4444-8444-dddddddddddd","role":"authenticated"}', true);

select is(
  (
    select (r ->> 'sale_status') || ':' || (r ->> 'points_reversed')::int || ':' || (r ->> 'balance_after')::int
    from public.process_sale_refund(
      (select id from public.sales where external_receipt_id = 'SAPHIR-P08-REDEEM'),
      3000, 'Partial item refund', 'idem-p08-ref-1', false, 'SAPHIR-P08-REF-1'
    ) as r
  ),
  'partially_refunded:3:65',
  'Manager partial refund reverses 3 pts and updates sale status to partially_refunded'
);

-- 16. Barista is blocked from process_sale_refund even when supplying an existing idempotency_key (42501)
select set_config('request.jwt.claims', '{"sub":"cccccccc-3333-4333-8333-cccccccccccc","role":"authenticated"}', true);

select throws_ok(
  $$
    select public.process_sale_refund(
      (select id from public.sales where external_receipt_id = 'SAPHIR-P08-REDEEM'),
      3000, 'Barista probing existing key', 'idem-p08-ref-1', false, null
    )
  $$,
  '42501',
  null,
  'Barista is blocked from process_sale_refund even with an existing idempotency_key (42501)'
);

-- 17. Manager idempotent replay returns sale_status and idempotent_replay = true
select set_config('request.jwt.claims', '{"sub":"dddddddd-4444-4444-8444-dddddddddddd","role":"authenticated"}', true);

select is(
  (
    select (r ->> 'idempotent_replay')::boolean
      || ':' || (r ->> 'sale_status')
      || ':' || (r ->> 'points_reversed')::int
    from public.process_sale_refund(
      (select id from public.sales where external_receipt_id = 'SAPHIR-P08-REDEEM'),
      3000, 'Partial item refund', 'idem-p08-ref-1', false, 'SAPHIR-P08-REF-1'
    ) as r
  ),
  'true:partially_refunded:3',
  'Manager idempotent replay of process_sale_refund returns sale_status and idempotent_replay = true'
);

-- 18. Manager rejects reusing refund idempotency_key with a different refunded_centimes (23505)
select throws_ok(
  $$
    select public.process_sale_refund(
      (select id from public.sales where external_receipt_id = 'SAPHIR-P08-REDEEM'),
      4000, 'Conflicting amount', 'idem-p08-ref-1', false, null
    )
  $$,
  '23505',
  null,
  'process_sale_refund rejects reusing idempotency_key with different refunded_centimes (23505)'
);

-- 19. Manager rejects cumulative refund exceeding net_paid_centimes (P0001)
select throws_ok(
  $$
    select public.process_sale_refund(
      (select id from public.sales where external_receipt_id = 'SAPHIR-P08-REDEEM'),
      5001, 'Over-refund attempt', 'idem-p08-ref-over', false, null
    )
  $$,
  'P0001',
  null,
  'process_sale_refund blocks cumulative refunds exceeding net_paid_centimes (P0001)'
);

-- 20. Manager completes full refund (remaining 50 DH) with p_restore_redeemed_points = true
select is(
  (
    select (r ->> 'sale_status')
      || ':' || (r ->> 'points_reversed')::int
      || ':' || (r ->> 'points_restored')::int
      || ':' || (r ->> 'balance_after')::int
    from public.process_sale_refund(
      (select id from public.sales where external_receipt_id = 'SAPHIR-P08-REDEEM'),
      5000, 'Full order cancellation', 'idem-p08-ref-2', true, 'SAPHIR-P08-REF-2'
    ) as r
  ),
  'refunded:5:40:100',
  'Full refund with restore_redeemed_points = true restores 40 redeemed points and completes refund'
);

-- 21. Verify redemption_restore entry exists in loyalty_ledger
select is(
  (
    select points_delta
    from public.loyalty_ledger
    where sale_id = (select id from public.sales where external_receipt_id = 'SAPHIR-P08-REDEEM')
      and entry_type = 'redemption_restore'
  ),
  40,
  'loyalty_ledger records append-only redemption_restore (+40 pts) entry on full refund'
);

-- 22. Voided sale cannot be refunded (P0001)
reset role;
update public.sales
set status = 'voided'
where external_receipt_id = 'SAPHIR-P08-SEED';

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"dddddddd-4444-4444-8444-dddddddddddd","role":"authenticated"}', true);

select throws_ok(
  $$
    select public.process_sale_refund(
      (select id from public.sales where external_receipt_id = 'SAPHIR-P08-SEED'),
      1000, 'Attempt on voided sale', 'idem-p08-ref-voided', false, null
    )
  $$,
  'P0001',
  null,
  'process_sale_refund rejects refunds on a voided sale (P0001)'
);

-- 23. Barista probing a non-existent sale ID gets 42501 (not P0002 existence oracle)
select set_config('request.jwt.claims', '{"sub":"cccccccc-3333-4333-8333-cccccccccccc","role":"authenticated"}', true);

select throws_ok(
  $$
    select public.process_sale_refund(
      9999999,
      1000, 'Barista probing non-existent sale', 'idem-p08-barista-probe', false, null
    )
  $$,
  '42501',
  null,
  'Barista probing a non-existent sale ID is rejected with 42501 before sale existence lookup'
);

select * from finish();

rollback;
