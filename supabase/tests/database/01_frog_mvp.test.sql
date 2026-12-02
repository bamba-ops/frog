-- FROG Coffee Club — pgTAP Database, RLS, Loyalty & Concurrency Test Suite
-- Compatible with `supabase test db` and transactional execution (`BEGIN ... ROLLBACK`).

begin;

create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(27);

-- 1. All 23 MVP tables exist and have RLS enabled
select is(
  (
    select count(*)::int
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public'
      and c.relkind = 'r'
      and c.relrowsecurity = true
  ),
  23,
  'All 23 public MVP tables exist and have Row Level Security enabled'
);

-- 2. Unpriced catalog items cannot be published
select throws_ok(
  $$
    insert into public.catalog_items (category_id, slug, scope, name_fr, name_en, price_centimes, status)
    select id, 'illegal-unpriced-item', 'drink', 'Sans Prix', 'Unpriced', null, 'published'
    from public.catalog_categories limit 1
  $$,
  '23514',
  null,
  'CHECK constraint blocks publishing a catalog item with NULL price_centimes'
);

-- Create synthetic test users (Member A, Member B, Barista, Manager) — rolled back at end of test
insert into auth.users (id, email, raw_user_meta_data, aud, role)
values
  ('11111111-1111-4111-8111-111111111111', 'member.a@demo.frog', '{"full_name":"Alex Demo","preferred_locale":"fr"}'::jsonb, 'authenticated', 'authenticated'),
  ('22222222-2222-4222-8222-222222222222', 'member.b@demo.frog', '{"full_name":"Sofia Demo","preferred_locale":"en"}'::jsonb, 'authenticated', 'authenticated'),
  ('33333333-3333-4333-8333-333333333333', 'barista@demo.frog', '{"full_name":"Zineb Barista"}'::jsonb, 'authenticated', 'authenticated'),
  ('44444444-4444-4444-8444-444444444444', 'manager@demo.frog', '{"full_name":"Yassine Manager"}'::jsonb, 'authenticated', 'authenticated');

-- Assign staff roles in trusted DB table
insert into public.staff_roles (user_id, store_id, role, is_active)
select '33333333-3333-4333-8333-333333333333', s.id, 'barista', true
from public.stores s where s.slug = 'gauthier-casablanca';

insert into public.staff_roles (user_id, store_id, role, is_active)
select '44444444-4444-4444-8444-444444444444', s.id, 'manager', true
from public.stores s where s.slug = 'gauthier-casablanca';

-- 3. Auth signup trigger auto-provisioned profile, membership, and zero-balance loyalty account
select is(
  (select points_available from public.loyalty_accounts la join public.memberships m on m.id = la.membership_id where m.user_id = '11111111-1111-4111-8111-111111111111'),
  0,
  'Auth signup trigger creates zero-balance loyalty account automatically'
);

-- 4. Test anon role: sees published priced items, zero draft items, zero profiles
set local role anon;
select is(
  (select count(*)::int from public.catalog_items where status = 'draft'),
  0,
  'Anon role cannot see draft/unpriced catalog items (Pink Pond, Orange Splash hidden)'
);
select throws_ok(
  $$ select * from public.profiles $$,
  '42501',
  null,
  'Anon role has no SELECT privilege on profiles'
);

-- 5. Test Member A isolation & privilege boundaries
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated"}', true);

select is(
  (select count(*)::int from public.profiles),
  1,
  'Member A can only read their own profile row (Member B hidden by RLS)'
);

select throws_ok(
  $$ update public.loyalty_accounts set points_available = 9999 $$,
  '42501',
  null,
  'Member cannot directly UPDATE loyalty_accounts'
);

select throws_ok(
  $$ insert into public.staff_roles (user_id, role) values ('11111111-1111-4111-8111-111111111111', 'admin') $$,
  '42501',
  null,
  'Member cannot grant themselves a staff role'
);

select throws_ok(
  $$
    select public.record_verified_sale(
      (select id from public.stores where slug = 'gauthier-casablanca'),
      (select id from public.memberships where user_id = '11111111-1111-4111-8111-111111111111'),
      'SAPHIR-999', 4500, 0, 0, null, 'staff_manual', 'idem-illegal-member'
    )
  $$,
  '42501',
  null,
  'Member cannot call staff record_verified_sale RPC'
);

-- 6. Member A issues opaque QR token; verify zero PII in token
select matches(
  (public.issue_member_qr_token() ->> 'token'),
  '^frog_m_[0-9a-f]{48}$',
  'Member QR token is opaque and contains zero PII'
);

-- 7. Switch to Barista: verify earning math & centime carry-forward (45 DH -> 4 pts + 500c carry)
select set_config('request.jwt.claims', '{"sub":"33333333-3333-4333-8333-333333333333","role":"authenticated"}', true);

select is(
  (
    select (r ->> 'points_earned')::int || ':' || (r ->> 'carry_after_centimes')::bigint
    from public.record_verified_sale(
      (select id from public.stores where slug = 'gauthier-casablanca'),
      (select id from public.memberships where user_id = '11111111-1111-4111-8111-111111111111'),
      'SAPHIR-0001', 4500, 0, 0, null, 'staff_manual', 'idem-sale-1'
    ) as r
  ),
  '4:500',
  '45 DH purchase awards 4 points and carries forward 500 centimes (5 DH)'
);

-- 8. Duplicate receipt ID rejected
select throws_ok(
  $$
    select public.record_verified_sale(
      (select id from public.stores where slug = 'gauthier-casablanca'),
      (select id from public.memberships where user_id = '11111111-1111-4111-8111-111111111111'),
      'SAPHIR-0001', 4500, 0, 0, null, 'staff_manual', 'idem-sale-duplicate-receipt'
    )
  $$,
  '23505',
  null,
  'Duplicate Saphir receipt ID for the same store is rejected'
);

-- 9. Idempotent retry with same idempotency_key replays safely without double-crediting
select is(
  (
    select (r ->> 'idempotent_replay')::boolean
    from public.record_verified_sale(
      (select id from public.stores where slug = 'gauthier-casablanca'),
      (select id from public.memberships where user_id = '11111111-1111-4111-8111-111111111111'),
      'SAPHIR-0001', 4500, 0, 0, null, 'staff_manual', 'idem-sale-1'
    ) as r
  ),
  true,
  'Retrying record_verified_sale with the same idempotency_key returns committed result without double-credit'
);

-- 10. Follow-up 35 DH purchase consumes 5 DH carry -> 4 pts + 0 carry (total 8 pts)
select is(
  (
    select (r ->> 'balance_after')::int || ':' || (r ->> 'carry_after_centimes')::bigint
    from public.record_verified_sale(
      (select id from public.stores where slug = 'gauthier-casablanca'),
      (select id from public.memberships where user_id = '11111111-1111-4111-8111-111111111111'),
      'SAPHIR-0002', 3500, 0, 0, null, 'staff_manual', 'idem-sale-2'
    ) as r
  ),
  '8:0',
  '35 DH purchase following 5 DH carry awards 4 points and leaves 0 carry (8 points total)'
);

-- Add 200 DH purchase (+20 pts -> 28 pts total) so Member A can test 20-pt reward redemption
select is(
  (
    select (r ->> 'points_earned')::int
    from public.record_verified_sale(
      (select id from public.stores where slug = 'gauthier-casablanca'),
      (select id from public.memberships where user_id = '11111111-1111-4111-8111-111111111111'),
      'SAPHIR-0003', 20000, 0, 0, null, 'staff_manual', 'idem-sale-3'
    ) as r
  ),
  20,
  '200 DH purchase awards 20 points'
);

-- 11. Switch to Member A: reserve 20-pt CAFE_10DH hold, block second concurrent hold
select set_config('request.jwt.claims', '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated"}', true);

select is(
  (
    select (r ->> 'points_reserved')::int
    from public.reserve_reward_hold(
      (select id from public.rewards where code = 'CAFE_10DH'),
      'idem-hold-1'
    ) as r
  ),
  20,
  'Member A reserves 20-point CAFE_10DH hold (points moved to held)'
);

select throws_ok(
  $$
    select public.reserve_reward_hold(
      (select id from public.rewards where code = 'CAFE_10DH'),
      'idem-hold-stack-attempt'
    )
  $$,
  '23505',
  null,
  'Second simultaneous reward hold is blocked (no stacking)'
);

-- 12. Switch to Barista: café reward cannot apply to merch-only purchase, and minimum spend enforced
select set_config('request.jwt.claims', '{"sub":"33333333-3333-4333-8333-333333333333","role":"authenticated"}', true);

select throws_ok(
  $$
    select public.record_verified_sale(
      (select id from public.stores where slug = 'gauthier-casablanca'),
      (select id from public.memberships where user_id = '11111111-1111-4111-8111-111111111111'),
      'SAPHIR-MERCH-ONLY', 0, 16000, 0,
      (select id from public.redemption_holds where idempotency_key = 'idem-hold-1'),
      'staff_manual', 'idem-merch-mismatch'
    )
  $$,
  'P0001',
  null,
  'Café reward (CAFE_10DH) is rejected when applied to merch-only subtotal'
);

-- 13. Valid redemption on 45 DH Pistachio Frog -> 10 DH off, net paid 35 DH -> +3 pts & 500c carry (8 + 3 = 11 pts)
select is(
  (
    select (r ->> 'points_earned')::int || ':' || (r ->> 'points_redeemed')::int || ':' || (r ->> 'balance_after')::int || ':' || (r ->> 'carry_after_centimes')::bigint
    from public.record_verified_sale(
      (select id from public.stores where slug = 'gauthier-casablanca'),
      (select id from public.memberships where user_id = '11111111-1111-4111-8111-111111111111'),
      'SAPHIR-0004', 4500, 0, 0,
      (select id from public.redemption_holds where idempotency_key = 'idem-hold-1'),
      'staff_manual', 'idem-sale-4'
    ) as r
  ),
  '3:20:11:500',
  '45 DH sale with 20-pt (10 DH) reward earns 3 pts on 35 DH net paid + 5 DH carry'
);

-- 14. Barista cannot process refunds (Manager/Admin required)
select throws_ok(
  $$
    select public.process_sale_refund(
      (select id from public.sales where external_receipt_id = 'SAPHIR-0003'),
      20000, 'Customer returned order', 'idem-refund-barista-denied', false, null
    )
  $$,
  '42501',
  null,
  'Barista is blocked from executing process_sale_refund'
);

-- 15. Switch to Manager: refunding 200 DH (20 pts) when member only has 11 pts available clamps balance at 0 and tracks 9 debt points
select set_config('request.jwt.claims', '{"sub":"44444444-4444-4444-8444-444444444444","role":"authenticated"}', true);

select is(
  (
    select (r ->> 'balance_after')::int || ':' || (r ->> 'debt_points_added')::int
    from public.process_sale_refund(
      (select id from public.sales where external_receipt_id = 'SAPHIR-0003'),
      20000, 'Full manager refund after points spent', 'idem-refund-1', false, 'SAPHIR-REF-1'
    ) as r
  ),
  '0:9',
  'Refunding already-spent points keeps points_available at 0 and records 9 negative_debt_points'
);

-- 16. Switch to superuser/owner to verify append-only triggers on loyalty_ledger and audit_events, and test 1-seat event capacity
reset role;

select throws_ok(
  $$ delete from public.loyalty_ledger $$,
  '55000',
  null,
  'loyalty_ledger append-only trigger blocks DELETE even by table owner'
);

select throws_ok(
  $$ update public.audit_events set reason = 'tampered' $$,
  '55000',
  null,
  'audit_events append-only trigger blocks UPDATE even by table owner'
);

-- Create a 1-seat published workshop to verify last-seat overbooking protection & one-time QR check-in
insert into public.events (
  store_id, slug, title_fr, title_en, description_fr, description_en,
  starts_at, ends_at, capacity, price_centimes, status
)
select id, 'test-last-seat-workshop', 'Test 1 Seat', 'Test 1 Seat', 'Desc', 'Desc',
       now() + interval '7 days', now() + interval '8 days', 1, 12000, 'published'
from public.stores where slug = 'gauthier-casablanca';

-- Member A books the single seat
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated"}', true);

select is(
  (
    select (r ->> 'status')
    from public.reserve_event_spot(
      (select id from public.events where slug = 'test-last-seat-workshop'),
      'idem-book-member-a'
    ) as r
  ),
  'confirmed',
  'Member A books the last available workshop seat (1/1)'
);

-- Member B attempts to book the full workshop -> rejected
select set_config('request.jwt.claims', '{"sub":"22222222-2222-4222-8222-222222222222","role":"authenticated"}', true);

select throws_ok(
  $$
    select public.reserve_event_spot(
      (select id from public.events where slug = 'test-last-seat-workshop'),
      'idem-book-member-b-overbook'
    )
  $$,
  'P0001',
  null,
  'Member B is blocked from overbooking a full workshop (capacity = 1)'
);

-- Barista checks in Member A's ticket once, and second scan is rejected
select set_config('request.jwt.claims', '{"sub":"33333333-3333-4333-8333-333333333333","role":"authenticated"}', true);

select isnt(
  (
    select (public.check_in_event_ticket(
      (
        select et.ticket_code
        from public.event_tickets et
        join public.event_reservations er on er.id = et.reservation_id
        join public.events e on e.id = er.event_id
        where e.slug = 'test-last-seat-workshop'
      ),
      (select id from public.stores where slug = 'gauthier-casablanca')
    ) ->> 'checked_in_at')
  ),
  null,
  'First staff check-in of workshop ticket succeeds'
);

select throws_ok(
  $$
    select public.check_in_event_ticket(
      (
        select et.ticket_code
        from public.event_tickets et
        join public.event_reservations er on er.id = et.reservation_id
        join public.events e on e.id = er.event_id
        where e.slug = 'test-last-seat-workshop'
      ),
      (select id from public.stores where slug = 'gauthier-casablanca')
    )
  $$,
  'P0001',
  null,
  'Second scan of an already checked-in workshop ticket is rejected'
);

select * from finish();

rollback;
