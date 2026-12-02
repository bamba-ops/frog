-- FROG Coffee Club — Idempotent Development Seed Data (Synthetic / CEO Handover Values Only)
-- Safe to re-run (uses ON CONFLICT). Unpriced or unconfirmed items remain in 'draft'.

-- 1. Flagship Store: Gauthier, Casablanca
insert into public.stores (slug, name, city, timezone, is_active)
values ('gauthier-casablanca', 'FROG Coffee Club — Gauthier', 'Casablanca', 'Africa/Casablanca', true)
on conflict (slug) do update
set name = excluded.name,
    city = excluded.city,
    timezone = excluded.timezone,
    is_active = excluded.is_active;

-- 2. Loyalty Rule Version 1 (DRAFT pending CEO final approval — D004)
insert into public.loyalty_rule_versions (
  version_number,
  status,
  spend_step_centimes,
  points_per_step,
  carry_remainder,
  max_rewards_per_sale,
  allow_stacking,
  points_expiry_months,
  notes
) values (
  1,
  'draft',
  1000,
  1,
  true,
  1,
  false,
  null,
  'Proposed MVP model (D004): 1 pt per 10 DH eligible net spend with centime carry-forward; no stacking.'
)
on conflict (version_number) do nothing;

-- 3. Proposed Rewards (DRAFT pending CEO final approval — D004)
insert into public.rewards (
  code, title_fr, title_en, description_fr, description_en,
  points_cost, discount_centimes, min_eligible_spend_centimes, eligible_scopes,
  is_active, is_draft, sort_order
) values
  (
    'CAFE_10DH',
    '10 DH de réduction Café & Food',
    '10 DH Off Coffee & Food',
    'Valable sur les boissons et plats éligibles dès 35 DH d''achat.',
    'Valid on eligible drinks and food on orders of 35 DH or more.',
    20, 1000, 3500, array['drink', 'food'], true, true, 10
  ),
  (
    'CAFE_20DH',
    '20 DH de réduction Café & Food',
    '20 DH Off Coffee & Food',
    'Valable sur les boissons et plats éligibles dès 70 DH d''achat.',
    'Valid on eligible drinks and food on orders of 70 DH or more.',
    40, 2000, 7000, array['drink', 'food'], true, true, 20
  ),
  (
    'MERCH_30DH',
    '30 DH de réduction Merch FROG',
    '30 DH Off FROG Merch',
    'Valable sur le merchandising en boutique dès 150 DH d''achat.',
    'Valid on in-store merchandise on orders of 150 DH or more.',
    60, 3000, 15000, array['merch'], true, true, 30
  )
on conflict (code) do update
set title_fr = excluded.title_fr,
    title_en = excluded.title_en,
    description_fr = excluded.description_fr,
    description_en = excluded.description_en,
    points_cost = excluded.points_cost,
    discount_centimes = excluded.discount_centimes,
    min_eligible_spend_centimes = excluded.min_eligible_spend_centimes,
    eligible_scopes = excluded.eligible_scopes,
    sort_order = excluded.sort_order;

-- 4. Catalog Categories
insert into public.catalog_categories (slug, scope, name_fr, name_en, sort_order, is_active)
values
  ('classic-coffee', 'drink', 'Cafés Classiques', 'Classic Coffee', 10, true),
  ('iced-specialties', 'drink', 'Spécialités Glacées', 'Iced Specialties', 20, true),
  ('signatures', 'drink', 'Signatures FROG', 'FROG Signatures', 30, true),
  ('matcha', 'drink', 'Matcha', 'Matcha', 40, true),
  ('sandwiches', 'food', 'Sandwiches', 'Sandwiches', 50, true),
  ('salads', 'food', 'Salades', 'Salads', 60, true),
  ('bowls', 'food', 'Bowls', 'Bowls', 70, true),
  ('waffles', 'food', 'Gaufres', 'Waffles', 80, true),
  ('bakery', 'food', 'Pâtisseries', 'Bakery', 90, true),
  ('merch-apparel', 'merch', 'Merch & Lifestyle', 'Merch & Lifestyle', 100, true)
on conflict (slug) do update
set name_fr = excluded.name_fr,
    name_en = excluded.name_en,
    sort_order = excluded.sort_order;

-- 5. Catalog Modifiers (Approved milk options & supplements from PROJECT_CONTEXT.md §5)
insert into public.catalog_modifiers (group_code, code, name_fr, name_en, price_delta_centimes, is_active, is_draft, sort_order)
values
  ('milk', 'milk_regular', 'Lait entier', 'Regular Milk', 0, true, false, 10),
  ('milk', 'milk_lactose_free', 'Lait sans lactose', 'Lactose-Free Milk', 0, true, false, 20),
  ('milk', 'milk_oat', 'Lait d''avoine', 'Oat Milk', 0, true, false, 30),
  ('supplement', 'extra_syrup', 'Supplément sirop', 'Extra Syrup', 500, true, false, 40),
  ('supplement', 'extra_sauce', 'Supplément sauce', 'Extra Sauce', 1000, true, false, 50)
on conflict (code) do update
set name_fr = excluded.name_fr,
    name_en = excluded.name_en,
    price_delta_centimes = excluded.price_delta_centimes;

-- 6. Catalog Items (CEO-supplied prices from PROJECT_CONTEXT.md §5; unpriced items strictly in 'draft')
with items_data (cat_slug, slug, scope, name_fr, name_en, desc_fr, desc_en, price_centimes, status, is_sig, tags, sort_order) as (
  values
    -- Classic Coffee
    ('classic-coffee', 'espresso', 'drink', 'Espresso', 'Espresso', null, null, 1600::bigint, 'published', false, '{}'::text[], 10),
    ('classic-coffee', 'double-espresso', 'drink', 'Double Espresso', 'Double Espresso', null, null, 2200, 'published', false, '{}', 20),
    ('classic-coffee', 'ristretto', 'drink', 'Ristretto', 'Ristretto', null, null, 1600, 'published', false, '{}', 30),
    ('classic-coffee', 'lungo', 'drink', 'Lungo', 'Lungo', null, null, 1800, 'published', false, '{}', 40),
    ('classic-coffee', 'americano', 'drink', 'Americano', 'Americano', null, null, 2400, 'published', false, '{}', 50),
    ('classic-coffee', 'cafe-creme', 'drink', 'Café Crème', 'Café Crème', null, null, 2800, 'published', false, '{}', 60),
    ('classic-coffee', 'cappuccino', 'drink', 'Cappuccino', 'Cappuccino', null, null, 3000, 'published', false, '{}', 70),
    ('classic-coffee', 'flat-white', 'drink', 'Flat White', 'Flat White', null, null, 3200, 'published', false, '{}', 80),
    ('classic-coffee', 'cortado', 'drink', 'Cortado', 'Cortado', null, null, 2600, 'published', false, '{}', 90),
    ('classic-coffee', 'cafe-latte', 'drink', 'Café Latte', 'Café Latte', null, null, 3200, 'published', false, '{}', 100),
    ('classic-coffee', 'cafe-macchiato', 'drink', 'Café Macchiato', 'Café Macchiato', null, null, 2400, 'published', false, '{}', 110),
    ('classic-coffee', 'mocha', 'drink', 'Mocha', 'Mocha', null, null, 3800, 'published', false, '{}', 120),
    ('classic-coffee', 'iced-americano', 'drink', 'Iced Americano', 'Iced Americano', null, null, 2600, 'published', false, '{}', 130),
    ('classic-coffee', 'iced-latte', 'drink', 'Iced Latte', 'Iced Latte', null, null, 3400, 'published', false, '{}', 140),
    -- Iced Specialties
    ('iced-specialties', 'iced-cappuccino', 'drink', 'Iced Cappuccino', 'Iced Cappuccino', 'Espresso, lait, glace, mousse froide.', 'Espresso, milk, ice, cold foam.', 3600, 'published', false, '{}', 10),
    ('iced-specialties', 'vanilla-affogato', 'drink', 'Vanilla Affogato', 'Vanilla Affogato', 'Espresso versé sur glace à la vanille.', 'Espresso over vanilla ice cream.', 3800, 'published', false, '{}', 20),
    -- Signatures (priced vs unpriced draft)
    ('signatures', 'pistachio-frog', 'drink', 'Pistachio Frog', 'Pistachio Frog', 'Double espresso, lait, crème de pistache, pistaches concassées.', 'Double espresso, milk, pistachio cream, crushed pistachios.', 4500, 'published', true, '{signature}', 10),
    ('signatures', 'spanish-latte', 'drink', 'Spanish Latte', 'Spanish Latte', 'Double espresso, lait, lait concentré (chaud ou glacé).', 'Double espresso, milk, condensed milk (hot or iced).', 4000, 'published', true, '{hot,iced}', 20),
    ('signatures', 'bamba', 'drink', 'Bamba', 'Bamba', 'Double espresso, sucre brun, lait, mousse froide à la cannelle.', 'Double espresso, brown sugar, milk, cinnamon cold foam.', 4200, 'published', true, '{signature}', 30),
    ('signatures', 'pink-pond', 'drink', 'Pink Pond', 'Pink Pond', 'Purée de fraise, lait froid, matcha.', 'Strawberry purée, cold milk, matcha.', null, 'draft', true, '{price_tbc}', 40),
    ('signatures', 'orange-splash', 'drink', 'Orange Splash', 'Orange Splash', 'Espresso, tonic pétillant, orange, glace.', 'Espresso, sparkling tonic, orange, ice.', null, 'draft', true, '{price_tbc}', 50),
    -- Matcha
    ('matcha', 'classic-matcha-latte', 'drink', 'Classic Matcha Latte', 'Classic Matcha Latte', 'Matcha japonais, lait (chaud ou glacé).', 'Japanese matcha, milk (hot or iced).', 3800, 'published', false, '{hot,iced}', 10),
    ('matcha', 'strawberry-matcha', 'drink', 'Strawberry Matcha', 'Strawberry Matcha', 'Purée de fraise, lait, matcha.', 'Strawberry purée, milk, matcha.', 4400, 'published', false, '{}', 20),
    ('matcha', 'coconut-matcha', 'drink', 'Coconut Matcha', 'Coconut Matcha', 'Matcha, lait de coco, vanille.', 'Matcha, coconut milk, vanilla.', 4400, 'published', false, '{}', 30),
    -- Sandwiches
    ('sandwiches', 'the-italian', 'food', 'The Italian', 'The Italian', 'Ciabatta, mozzarella, tomate, pesto, roquette, huile d''olive.', 'Ciabatta, mozzarella, tomato, pesto, rocket, olive oil.', 5800, 'published', false, '{}', 10),
    ('sandwiches', 'the-turkey-club', 'food', 'The Turkey Club', 'The Turkey Club', 'Pain au levain toasté, dinde, cheddar, laitue, tomate, sauce maison.', 'Toasted sourdough, turkey, cheddar, lettuce, tomato, house sauce.', 6200, 'published', false, '{}', 20),
    ('sandwiches', 'the-chicken-avocado', 'food', 'The Chicken Avocado', 'The Chicken Avocado', 'Poulet grillé, avocat, laitue, parmesan, mayo citronnée.', 'Grilled chicken, avocado, lettuce, parmesan, lemon mayo.', 6800, 'published', false, '{}', 30),
    -- Salads
    ('salads', 'mediterranean-bowl', 'food', 'Mediterranean Bowl', 'Mediterranean Bowl', 'Concombre, tomates cerises, feta, olives, roquette, vinaigrette citron.', 'Cucumber, cherry tomatoes, feta, olives, rocket, lemon dressing.', 5400, 'published', false, '{}', 10),
    ('salads', 'chicken-caesar', 'food', 'Chicken Caesar', 'Chicken Caesar', 'Poulet grillé, romaine, parmesan, croûtons, sauce César.', 'Grilled chicken, romaine, parmesan, croutons, Caesar dressing.', 6800, 'published', false, '{}', 20),
    -- Bowls
    ('bowls', 'berry-good', 'food', 'Berry Good', 'Berry Good', 'Yaourt grec, fraises, myrtilles, granola, miel.', 'Greek yogurt, strawberries, blueberries, granola, honey.', 4200, 'published', false, '{}', 10),
    ('bowls', 'tropical-club', 'food', 'Tropical Club', 'Tropical Club', 'Yaourt grec, mangue, banane, copeaux de coco, granola.', 'Greek yogurt, mango, banana, coconut flakes, granola.', 4000, 'published', false, '{}', 20),
    ('bowls', 'banana-crunch', 'food', 'Banana Crunch', 'Banana Crunch', 'Yaourt grec, banane, beurre de cacahuète, granola, chocolat noir.', 'Greek yogurt, banana, peanut butter, granola, dark chocolate.', 4200, 'published', false, '{}', 30),
    ('bowls', 'granola-nuts-bowl-draft', 'food', 'Honey Mood (Nom à confirmer)', 'Honey Mood (Name TBC)', 'Yaourt grec, granola, noix, graines, miel.', 'Greek yogurt, granola, nuts, seeds, honey.', 4000, 'draft', false, '{name_tbc}', 40),
    -- Waffles
    ('waffles', 'chicken-waffles', 'food', 'Chicken Waffles', 'Chicken Waffles', 'Gaufres dorées, poulet croustillant assaisonné, sirop d''érable.', 'Golden waffles, crispy seasoned chicken, maple syrup.', 6200, 'published', false, '{}', 10),
    ('waffles', 'strawberry-waffles', 'food', 'Strawberry Waffles', 'Strawberry Waffles', 'Gaufres dorées, fraises, chantilly, coulis de fraise.', 'Golden waffles, strawberries, whipped cream, strawberry drizzle.', 5400, 'published', false, '{}', 20),
    -- Bakery (priced vs unpriced draft)
    ('bakery', 'butter-croissant', 'food', 'Croissant au Beurre', 'Butter Croissant', null, null, 1600, 'published', false, '{}', 10),
    ('bakery', 'pain-suisse', 'food', 'Pain Suisse', 'Pain Suisse', null, null, 2000, 'published', false, '{}', 20),
    ('bakery', 'muffin', 'food', 'Muffin', 'Muffin', null, null, 2200, 'published', false, '{}', 30),
    ('bakery', 'cookies', 'food', 'Cookies', 'Cookies', null, null, 1800, 'published', false, '{}', 40),
    ('bakery', 'banana-bread', 'food', 'Banana Bread', 'Banana Bread', 'Favori de la maison.', 'House Favorite.', 2400, 'published', false, '{house_favorite}', 50),
    ('bakery', 'pistachio-blondie', 'food', 'Pistachio Blondie', 'Pistachio Blondie', null, null, null, 'draft', false, '{price_tbc}', 60),
    ('bakery', 'fudgy-brownie', 'food', 'Fudgy Brownie', 'Fudgy Brownie', null, null, null, 'draft', false, '{price_tbc}', 70),
    ('bakery', 'lemon-poppy-cake', 'food', 'Lemon Poppy Cake', 'Lemon Poppy Cake', null, null, null, 'draft', false, '{price_tbc}', 80),
    -- Merch placeholder (draft until D006 confirmed)
    ('merch-apparel', 'demo-zero-hops-tee', 'merch', '[DEMO] T-Shirt Zero Hops Given', '[DEMO] Zero Hops Given Tee', 'Article de démonstration — prix et stock à confirmer.', 'Demo item — price and stock to be confirmed.', null, 'draft', false, '{demo}', 10)
)
insert into public.catalog_items (
  category_id, slug, scope, name_fr, name_en, description_fr, description_en,
  price_centimes, status, is_house_signature, tags, sort_order
)
select
  c.id, d.slug, d.scope, d.name_fr, d.name_en, d.desc_fr, d.desc_en,
  d.price_centimes, d.status, d.is_sig, d.tags, d.sort_order
from items_data d
join public.catalog_categories c on c.slug = d.cat_slug
on conflict (slug) do update
set category_id = excluded.category_id,
    name_fr = excluded.name_fr,
    name_en = excluded.name_en,
    description_fr = excluded.description_fr,
    description_en = excluded.description_en,
    price_centimes = excluded.price_centimes,
    status = excluded.status,
    is_house_signature = excluded.is_house_signature,
    tags = excluded.tags,
    sort_order = excluded.sort_order;

-- 7. Demo Workshops (strictly 'draft' & labeled [DEMO] until CEO confirms schedule/prices — D006)
insert into public.events (
  store_id, slug, title_fr, title_en, description_fr, description_en,
  starts_at, ends_at, capacity, price_centimes, status
)
select
  s.id,
  e.slug,
  e.title_fr,
  e.title_en,
  e.desc_fr,
  e.desc_en,
  e.starts_at,
  e.ends_at,
  e.capacity,
  e.price_centimes,
  'draft'
from public.stores s
cross join (
  values
    (
      'demo-matcha-and-chill',
      '[DEMO] Matcha & Chill',
      '[DEMO] Matcha & Chill',
      'Atelier découverte du fouettage traditionnel matcha (maquette démo).',
      'Hands-on traditional matcha whisking session (demo placeholder).',
      '2027-01-16 10:00:00+00'::timestamptz,
      '2027-01-16 11:30:00+00'::timestamptz,
      12,
      0::bigint
    ),
    (
      'demo-clay-and-coffee',
      '[DEMO] Clay & Coffee',
      '[DEMO] Clay & Coffee',
      'Atelier céramique & dégustation café (maquette démo).',
      'Ceramics & coffee tasting workshop (demo placeholder).',
      '2027-01-23 17:00:00+00'::timestamptz,
      '2027-01-23 19:00:00+00'::timestamptz,
      10,
      0::bigint
    ),
    (
      'demo-vinyl-after-hours',
      '[DEMO] Vinyl After Hours',
      '[DEMO] Vinyl After Hours',
      'Session écoute vinyles en soirée (maquette démo).',
      'Evening analog vinyl listening session (demo placeholder).',
      '2027-01-30 19:30:00+00'::timestamptz,
      '2027-01-30 21:30:00+00'::timestamptz,
      25,
      0::bigint
    )
) as e(slug, title_fr, title_en, desc_fr, desc_en, starts_at, ends_at, capacity, price_centimes)
where s.slug = 'gauthier-casablanca'
on conflict (slug) do nothing;
