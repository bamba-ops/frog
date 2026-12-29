-- FROG Coffee Club — pgTAP Phase 09-13 Governance, Catalog, Events, Merch & CNDP Security Suite
-- Compatible with `supabase test db` and transactional execution (`BEGIN ... ROLLBACK`).

begin;

create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(38);

-- Create synthetic test users (@demo.frog only) — rolled back at end of test
insert into auth.users (id, email, raw_user_meta_data, aud, role)
values
  ('10101010-1111-4111-8111-101010101010', 'p14.member.a@demo.frog', '{"full_name":"Nadia Demo","preferred_locale":"fr"}'::jsonb, 'authenticated', 'authenticated'),
  ('20202020-2222-4222-8222-202020202020', 'p14.barista@demo.frog', '{"full_name":"Karim Barista"}'::jsonb, 'authenticated', 'authenticated'),
  ('30303030-3333-4333-8333-303030303030', 'p14.manager@demo.frog', '{"full_name":"Salma Manager"}'::jsonb, 'authenticated', 'authenticated'),
  ('40404040-4444-4444-8444-404040404040', 'p14.admin@demo.frog', '{"full_name":"Omar Admin"}'::jsonb, 'authenticated', 'authenticated');

-- Assign staff roles in trusted DB table
insert into public.staff_roles (user_id, store_id, role, is_active)
select '20202020-2222-4222-8222-202020202020', s.id, 'barista', true
from public.stores s where s.slug = 'gauthier-casablanca';

insert into public.staff_roles (user_id, store_id, role, is_active)
select '30303030-3333-4333-8333-303030303030', s.id, 'manager', true
from public.stores s where s.slug = 'gauthier-casablanca';

insert into public.staff_roles (user_id, store_id, role, is_active)
values ('40404040-4444-4444-8444-404040404040', null, 'admin', true);

-- Synthetic events and tracked merch variant fixtures for Phase 11 & Phase 12 RPC coverage
insert into public.events (
  store_id, slug, title_fr, title_en, description_fr, description_en,
  starts_at, ends_at, capacity, price_centimes, status
)
select
  s.id,
  e.slug,
  e.title_fr,
  e.title_en,
  'Description test P14',
  'P14 test description',
  now() + interval '10 days',
  now() + interval '10 days 2 hours',
  5,
  0,
  'published'
from public.stores s
cross join (
  values
    ('p14-event-one', 'Atelier P14 Un', 'P14 Workshop One'),
    ('p14-event-two', 'Atelier P14 Deux', 'P14 Workshop Two')
) as e(slug, title_fr, title_en)
where s.slug = 'gauthier-casablanca';

insert into public.catalog_variants (
  item_id, sku, label_fr, label_en, track_inventory, stock_quantity, is_available
)
select
  ci.id,
  'P14-TEE-M',
  'Taille M',
  'Size M',
  true,
  10,
  true
from public.catalog_items ci
where ci.slug = 'demo-zero-hops-tee';

-- Member A records CNDP consent (with ip_hash) and issues a rotating QR token (with token_hash)
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"10101010-1111-4111-8111-101010101010","role":"authenticated"}', true);

insert into public.consents (user_id, consent_type, granted, policy_version, ip_hash, user_agent)
values ('10101010-1111-4111-8111-101010101010', 'terms_privacy', true, '2026-11', 'p14-secret-ip-hash-must-not-leak', 'pgtap-suite');

select public.issue_member_qr_token();

-- ============================================================================
-- Phase 09: reconcile_manual_sale
-- ============================================================================

-- Barista records a staff_manual sale for Member A (45 DH -> +4 pts in loyalty_ledger)
select set_config('request.jwt.claims', '{"sub":"20202020-2222-4222-8222-202020202020","role":"authenticated"}', true);

select public.record_verified_sale(
  (select id from public.stores where slug = 'gauthier-casablanca'),
  (select id from public.memberships where user_id = '10101010-1111-4111-8111-101010101010'),
  'SAPHIR-P14-REC-1', 4500, 0, 0, null, 'staff_manual', 'idem-p14-sale-rec-1'
);

-- 1. Barista blocked from reconcile_manual_sale (42501)
select throws_ok(
  $$
    select public.reconcile_manual_sale(
      (select id from public.sales where external_receipt_id = 'SAPHIR-P14-REC-1'),
      'Barista unauthorized reconcile'
    )
  $$,
  '42501',
  null,
  'Barista is blocked from executing reconcile_manual_sale (42501)'
);

-- 2. Manager reconciles manual sale (already_reconciled = false)
select set_config('request.jwt.claims', '{"sub":"30303030-3333-4333-8333-303030303030","role":"authenticated"}', true);

select is(
  (
    select (r ->> 'already_reconciled')::boolean || ':' || (r ->> 'reconciled_by')::text
    from public.reconcile_manual_sale(
      (select id from public.sales where external_receipt_id = 'SAPHIR-P14-REC-1'),
      'Z-report batch #1'
    ) as r
  ),
  'false:30303030-3333-4333-8333-303030303030',
  'Manager reconciles staff_manual sale with already_reconciled = false'
);

-- 3. audit_events records sale.reconciled
select is(
  (
    select count(*)::int
    from public.audit_events
    where action = 'sale.reconciled'
      and entity_type = 'sale'
      and entity_id = (select id::text from public.sales where external_receipt_id = 'SAPHIR-P14-REC-1')
  ),
  1,
  'reconcile_manual_sale writes a sale.reconciled event in audit_events'
);

-- 4. Idempotent replay returns already_reconciled = true
select is(
  (
    select (r ->> 'already_reconciled')::boolean
    from public.reconcile_manual_sale(
      (select id from public.sales where external_receipt_id = 'SAPHIR-P14-REC-1'),
      'Z-report batch #1 retry'
    ) as r
  ),
  true,
  'Replaying reconcile_manual_sale returns already_reconciled = true'
);

-- 5. Idempotent replay does not duplicate audit_events
select is(
  (
    select count(*)::int
    from public.audit_events
    where action = 'sale.reconciled'
      and entity_type = 'sale'
      and entity_id = (select id::text from public.sales where external_receipt_id = 'SAPHIR-P14-REC-1')
  ),
  1,
  'Idempotent replay of reconcile_manual_sale does not duplicate sale.reconciled audit_events'
);

-- ============================================================================
-- Phase 10: admin_upsert_catalog_category, admin_upsert_catalog_item, admin_set_catalog_item_availability
-- ============================================================================

-- 6. Member A blocked from admin_upsert_catalog_category (42501)
select set_config('request.jwt.claims', '{"sub":"10101010-1111-4111-8111-101010101010","role":"authenticated"}', true);

select throws_ok(
  $$
    select public.admin_upsert_catalog_category(
      null, 'member-cat-blocked', 'drink', 'Bloque', 'Blocked', 1, true, 'Member probe'
    )
  $$,
  '42501',
  null,
  'Member is blocked from admin_upsert_catalog_category (42501)'
);

-- 7. Barista blocked from admin_upsert_catalog_item (42501)
select set_config('request.jwt.claims', '{"sub":"20202020-2222-4222-8222-202020202020","role":"authenticated"}', true);

select throws_ok(
  $$
    select public.admin_upsert_catalog_item(
      null,
      (select id from public.catalog_categories where slug = 'classic-coffee'),
      'barista-item-blocked', 'drink', 'Bloque', 'Blocked', null, null, 2000, 'draft',
      true, true, false, '{}'::text[], 0, 'Barista probe'
    )
  $$,
  '42501',
  null,
  'Barista is blocked from admin_upsert_catalog_item (42501)'
);

-- 8. Manager blocked from admin_upsert_catalog_category (42501)
select set_config('request.jwt.claims', '{"sub":"30303030-3333-4333-8333-303030303030","role":"authenticated"}', true);

select throws_ok(
  $$
    select public.admin_upsert_catalog_category(
      null, 'manager-cat-blocked', 'drink', 'Bloque', 'Blocked', 1, true, 'Manager probe'
    )
  $$,
  '42501',
  null,
  'Manager is blocked from admin_upsert_catalog_category (42501)'
);

-- 9. Manager blocked from admin_upsert_catalog_item (42501)
select throws_ok(
  $$
    select public.admin_upsert_catalog_item(
      null,
      (select id from public.catalog_categories where slug = 'classic-coffee'),
      'manager-item-blocked', 'drink', 'Bloque', 'Blocked', null, null, 2000, 'draft',
      true, true, false, '{}'::text[], 0, 'Manager probe'
    )
  $$,
  '42501',
  null,
  'Manager is blocked from admin_upsert_catalog_item (42501)'
);

-- 10. Manager blocked from admin_set_catalog_item_availability (42501)
select throws_ok(
  $$
    select public.admin_set_catalog_item_availability(
      (select id from public.catalog_items where slug = 'espresso'),
      false,
      'Manager availability probe'
    )
  $$,
  '42501',
  null,
  'Manager is blocked from admin_set_catalog_item_availability (42501)'
);

-- Switch to Admin
select set_config('request.jwt.claims', '{"sub":"40404040-4444-4444-8444-404040404040","role":"authenticated"}', true);

-- 11. D006 guard blocks publishing catalog item without positive price (P0001)
select throws_ok(
  $$
    select public.admin_upsert_catalog_item(
      null,
      (select id from public.catalog_categories where slug = 'classic-coffee'),
      'p14-unpriced-published', 'drink', 'Sans Prix', 'Unpriced', null, null, null, 'published',
      true, true, false, '{}'::text[], 0, 'D006 guard test'
    )
  $$,
  'P0001',
  null,
  'D006 guard blocks publishing a catalog item without a positive price (P0001)'
);

-- 12. Admin creates a catalog category
select is(
  (
    select (r ->> 'slug') || ':' || (r ->> 'scope')
    from public.admin_upsert_catalog_category(
      null, 'p14-seasonal-drinks', 'drink', 'Saisonnier P14', 'Seasonal P14', 99, true, 'P14 category test'
    ) as r
  ),
  'p14-seasonal-drinks:drink',
  'Admin creates a new catalog category via admin_upsert_catalog_category'
);

-- 13. Category creation logged in audit_events
select is(
  (
    select count(*)::int
    from public.audit_events
    where action = 'catalog_category.created'
      and entity_type = 'catalog_category'
      and entity_id = (select id::text from public.catalog_categories where slug = 'p14-seasonal-drinks')
  ),
  1,
  'admin_upsert_catalog_category logs catalog_category.created in audit_events'
);

-- 14. Admin creates and publishes a catalog item with positive price
select is(
  (
    select (r ->> 'status') || ':' || (r ->> 'price_centimes')::bigint
    from public.admin_upsert_catalog_item(
      null,
      (select id from public.catalog_categories where slug = 'p14-seasonal-drinks'),
      'p14-pistachio-tonic',
      'drink',
      'Pistachio Tonic P14',
      'Pistachio Tonic P14',
      'Recette test P14',
      'P14 test recipe',
      4800,
      'published',
      true,
      true,
      false,
      array['p14'],
      10,
      'P14 publish priced item'
    ) as r
  ),
  'published:4800',
  'Admin creates and publishes a catalog item with positive price'
);

-- 15. Item publication logged in audit_events
select is(
  (
    select count(*)::int
    from public.audit_events
    where action = 'catalog_item.created'
      and entity_type = 'catalog_item'
      and entity_id = (select id::text from public.catalog_items where slug = 'p14-pistachio-tonic')
  ),
  1,
  'admin_upsert_catalog_item logs catalog_item.created in audit_events'
);

-- 16. Admin toggles catalog item availability to false
select is(
  (
    select (r ->> 'is_available')::boolean
    from public.admin_set_catalog_item_availability(
      (select id from public.catalog_items where slug = 'p14-pistachio-tonic'),
      false,
      'Out of stock for P14 test'
    ) as r
  ),
  false,
  'Admin toggles catalog item is_available to false'
);

-- 17. Availability toggle logged in audit_events
select is(
  (
    select count(*)::int
    from public.audit_events
    where action = 'catalog_item.availability_changed'
      and entity_type = 'catalog_item'
      and entity_id = (select id::text from public.catalog_items where slug = 'p14-pistachio-tonic')
  ),
  1,
  'admin_set_catalog_item_availability logs catalog_item.availability_changed in audit_events'
);

-- ============================================================================
-- Phase 11: reserve_event_spot & check_in_event_ticket
-- ============================================================================

-- 18. Member A reserves spot in p14-event-one with opaque frog_t_ token
select set_config('request.jwt.claims', '{"sub":"10101010-1111-4111-8111-101010101010","role":"authenticated"}', true);

select is(
  (
    select (r ->> 'status')
      || ':' || (r ->> 'idempotent_replay')::boolean
      || ':' || ((r ->> 'ticket_token') ~ '^frog_t_[0-9a-f]{48}$')::text
    from public.reserve_event_spot(
      (select id from public.events where slug = 'p14-event-one'),
      'idem-p14-ev-1'
    ) as r
  ),
  'confirmed:false:true',
  'Member A reserves event spot and receives opaque frog_t_ ticket token'
);

-- 19. Reusing idempotency_key on a different event_id is rejected (23505)
select throws_ok(
  $$
    select public.reserve_event_spot(
      (select id from public.events where slug = 'p14-event-two'),
      'idem-p14-ev-1'
    )
  $$,
  '23505',
  null,
  'reserve_event_spot rejects reusing idempotency_key on a different event_id (23505)'
);

-- 20. Barista checks in Member A's ticket once
select set_config('request.jwt.claims', '{"sub":"20202020-2222-4222-8222-202020202020","role":"authenticated"}', true);

select isnt(
  (
    select (public.check_in_event_ticket(
      (
        select et.ticket_code
        from public.event_tickets et
        join public.event_reservations er on er.id = et.reservation_id
        join public.events e on e.id = er.event_id
        where e.slug = 'p14-event-one'
          and er.membership_id = (select id from public.memberships where user_id = '10101010-1111-4111-8111-101010101010')
      ),
      (select id from public.stores where slug = 'gauthier-casablanca')
    ) ->> 'checked_in_at')
  ),
  null,
  'Single valid event ticket check-in succeeds'
);

-- 21. Double scan of already checked-in ticket is rejected (P0001)
select throws_ok(
  $$
    select public.check_in_event_ticket(
      (
        select et.ticket_code
        from public.event_tickets et
        join public.event_reservations er on er.id = et.reservation_id
        join public.events e on e.id = er.event_id
        where e.slug = 'p14-event-one'
          and er.membership_id = (select id from public.memberships where user_id = '10101010-1111-4111-8111-101010101010')
      ),
      (select id from public.stores where slug = 'gauthier-casablanca')
    )
  $$,
  'P0001',
  null,
  'Second scan of an already checked-in event ticket is rejected (P0001)'
);

-- ============================================================================
-- Phase 12: adjust_variant_stock & stock_movements immutability
-- ============================================================================

-- 22. Member A blocked from adjust_variant_stock (42501)
select set_config('request.jwt.claims', '{"sub":"10101010-1111-4111-8111-101010101010","role":"authenticated"}', true);

select throws_ok(
  $$
    select public.adjust_variant_stock(
      coalesce((select id from public.catalog_variants where sku = 'P14-TEE-M'), 1),
      'restock', 5, 'Member unauthorized', 'idem-p14-stock-member'
    )
  $$,
  '42501',
  null,
  'Member is blocked from adjust_variant_stock (42501)'
);

-- 23. Barista blocked from adjust_variant_stock (42501)
select set_config('request.jwt.claims', '{"sub":"20202020-2222-4222-8222-202020202020","role":"authenticated"}', true);

select throws_ok(
  $$
    select public.adjust_variant_stock(
      (select id from public.catalog_variants where sku = 'P14-TEE-M'),
      'restock', 5, 'Barista unauthorized', 'idem-p14-stock-barista'
    )
  $$,
  '42501',
  null,
  'Barista is blocked from adjust_variant_stock (42501)'
);

-- 24. Manager authorized for restock (+5 -> 15)
select set_config('request.jwt.claims', '{"sub":"30303030-3333-4333-8333-303030303030","role":"authenticated"}', true);

select is(
  (
    select (r ->> 'stock_after')::int || ':' || (r ->> 'idempotent_replay')::boolean
    from public.adjust_variant_stock(
      (select id from public.catalog_variants where sku = 'P14-TEE-M'),
      'restock', 5, 'Restock P14 merch delivery', 'idem-p14-stock-1'
    ) as r
  ),
  '15:false',
  'Manager restocks +5 units on tracked variant (10 -> 15)'
);

-- 25. Resulting negative stock blocked (P0001)
select throws_ok(
  $$
    select public.adjust_variant_stock(
      (select id from public.catalog_variants where sku = 'P14-TEE-M'),
      'adjustment', -20, 'Over-deduction test', 'idem-p14-stock-neg'
    )
  $$,
  'P0001',
  null,
  'adjust_variant_stock blocks adjustments that would result in negative stock (P0001)'
);

-- 26. Idempotent replay returns idempotent_replay = true
select is(
  (
    select (r ->> 'stock_after')::int || ':' || (r ->> 'idempotent_replay')::boolean
    from public.adjust_variant_stock(
      (select id from public.catalog_variants where sku = 'P14-TEE-M'),
      'restock', 5, 'Restock P14 merch delivery', 'idem-p14-stock-1'
    ) as r
  ),
  '15:true',
  'Idempotent replay of adjust_variant_stock returns idempotent_replay = true without double adjustment'
);

-- 27. Conflicting idempotency_key parameters rejected (23505)
select throws_ok(
  $$
    select public.adjust_variant_stock(
      (select id from public.catalog_variants where sku = 'P14-TEE-M'),
      'restock', 8, 'Conflicting delta', 'idem-p14-stock-1'
    )
  $$,
  '23505',
  null,
  'adjust_variant_stock rejects conflicting parameters on reused idempotency_key (23505)'
);

-- 28. Movement and audit logged in stock_movements and audit_events (Admin reads store_id IS NULL audit rows)
select set_config('request.jwt.claims', '{"sub":"40404040-4444-4444-8444-404040404040","role":"authenticated"}', true);

select is(
  (
    select (
      select count(*)::int
      from public.stock_movements
      where idempotency_key = 'idem-p14-stock-1'
        and movement_type = 'restock'
        and quantity_delta = 5
        and stock_after = 15
    ) || ':' || (
      select count(*)::int
      from public.audit_events
      where action = 'stock.adjusted'
        and entity_type = 'catalog_variant'
        and entity_id = (select id::text from public.catalog_variants where sku = 'P14-TEE-M')
    )
  ),
  '1:1',
  'adjust_variant_stock records entries in stock_movements and audit_events'
);

-- 29. Append-only trigger blocks DELETE on stock_movements (55000) even by table owner
reset role;

select throws_ok(
  $$ delete from public.stock_movements $$,
  '55000',
  null,
  'stock_movements append-only trigger blocks DELETE even by table owner (55000)'
);

-- ============================================================================
-- Phase 13: admin_export_member_cndp_data & admin_set_staff_role
-- ============================================================================

-- 30. Manager (active) blocked from admin_export_member_cndp_data (42501)
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"30303030-3333-4333-8333-303030303030","role":"authenticated"}', true);

select throws_ok(
  $$
    select public.admin_export_member_cndp_data(
      '10101010-1111-4111-8111-101010101010',
      'Manager CNDP export attempt'
    )
  $$,
  '42501',
  null,
  'Manager is blocked from admin_export_member_cndp_data (42501)'
);

-- 31. Manager (active) blocked from admin_set_staff_role (42501)
select throws_ok(
  $$
    select public.admin_set_staff_role(
      '10101010-1111-4111-8111-101010101010',
      null, 'admin', true, 'Manager privilege escalation attempt'
    )
  $$,
  '42501',
  null,
  'Manager is blocked from admin_set_staff_role (42501)'
);

-- Switch to Admin
select set_config('request.jwt.claims', '{"sub":"40404040-4444-4444-8444-404040404040","role":"authenticated"}', true);

-- 32. Admin exports Member A CNDP JSON bundle with all 7 sections and zero token_hash / ip_hash
select ok(
  (
    select
      (b ? 'profile')
      and (b ? 'consents')
      and (b ? 'membership')
      and (b ? 'loyalty_account')
      and (b ? 'sales')
      and (b ? 'loyalty_ledger')
      and (b ? 'event_reservations')
      and (b -> 'profile' ->> 'id') = '10101010-1111-4111-8111-101010101010'
      and jsonb_array_length(b -> 'consents') >= 1
      and jsonb_array_length(b -> 'sales') >= 1
      and jsonb_array_length(b -> 'loyalty_ledger') >= 1
      and jsonb_array_length(b -> 'event_reservations') >= 1
      and (b::text not like '%token_hash%')
      and (b::text not like '%ip_hash%')
    from public.admin_export_member_cndp_data(
      '10101010-1111-4111-8111-101010101010',
      'CNDP Loi 09-08 data access export'
    ) as b
  ),
  'Admin exports CNDP bundle with all 7 sections and zero token_hash or ip_hash'
);

-- 33. CNDP export logged in audit_events
select is(
  (
    select count(*)::int
    from public.audit_events
    where action = 'cndp.member_exported'
      and entity_type = 'profile'
      and entity_id = '10101010-1111-4111-8111-101010101010'
  ),
  1,
  'admin_export_member_cndp_data writes cndp.member_exported in audit_events'
);

-- 34. Anti-lockout: impossible to deactivate the last active admin (P0001)
select throws_ok(
  $$
    select public.admin_set_staff_role(
      '40404040-4444-4444-8444-404040404040',
      null, 'admin', false, 'Self-deactivation lockout test'
    )
  $$,
  'P0001',
  null,
  'Anti-lockout blocks deactivating the last active admin (P0001)'
);

-- 35. Anti-lockout: impossible to demote the last active admin (P0001)
select throws_ok(
  $$
    select public.admin_set_staff_role(
      '40404040-4444-4444-8444-404040404040',
      null, 'manager', true, 'Self-demotion lockout test'
    )
  $$,
  'P0001',
  null,
  'Anti-lockout blocks demoting the last active admin (P0001)'
);

-- 36. Admin promotes Manager to admin
select is(
  (
    select (r ->> 'role') || ':' || (r ->> 'is_active')::boolean
    from public.admin_set_staff_role(
      '30303030-3333-4333-8333-303030303030',
      (select id from public.stores where slug = 'gauthier-casablanca'),
      'admin',
      true,
      'Promote backup admin'
    ) as r
  ),
  'admin:true',
  'Admin can promote Manager to admin role'
);

-- 37. Admin deactivates backup admin while primary admin remains active
select is(
  (
    select (r ->> 'role') || ':' || (r ->> 'is_active')::boolean
    from public.admin_set_staff_role(
      '30303030-3333-4333-8333-303030303030',
      (select id from public.stores where slug = 'gauthier-casablanca'),
      'manager',
      false,
      'Deactivate role while primary admin stays active'
    ) as r
  ),
  'manager:false',
  'Admin can deactivate a role when at least one other active admin remains'
);

-- 38. Staff role updates logged in audit_events
select is(
  (
    select count(*)::int
    from public.audit_events
    where action = 'staff_role.updated'
      and entity_type = 'staff_role'
      and entity_id = (
        select id::text
        from public.staff_roles
        where user_id = '30303030-3333-4333-8333-303030303030'
          and store_id = (select id from public.stores where slug = 'gauthier-casablanca')
      )
  ),
  2,
  'admin_set_staff_role writes staff_role.updated events in audit_events'
);

select * from finish();

rollback;
