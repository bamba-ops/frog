-- Phase 13 Enhancement: Create public Supabase Storage bucket for workshop/event images
-- Public read for published workshop display; admin-only write/update/delete via private.has_staff_role.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'event-images',
  'event-images',
  true,
  2097152,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

do $$
begin
  if not exists (
    select 1
    from pg_policies
    where schemaname = 'storage'
      and tablename = 'objects'
      and policyname = 'event_images_public_read'
  ) then
    create policy event_images_public_read
      on storage.objects
      for select
      to anon, authenticated
      using (bucket_id = 'event-images');
  end if;

  if not exists (
    select 1
    from pg_policies
    where schemaname = 'storage'
      and tablename = 'objects'
      and policyname = 'event_images_admin_insert'
  ) then
    create policy event_images_admin_insert
      on storage.objects
      for insert
      to authenticated
      with check (
        bucket_id = 'event-images'
        and private.has_staff_role(array['admin'])
      );
  end if;

  if not exists (
    select 1
    from pg_policies
    where schemaname = 'storage'
      and tablename = 'objects'
      and policyname = 'event_images_admin_update'
  ) then
    create policy event_images_admin_update
      on storage.objects
      for update
      to authenticated
      using (
        bucket_id = 'event-images'
        and private.has_staff_role(array['admin'])
      )
      with check (
        bucket_id = 'event-images'
        and private.has_staff_role(array['admin'])
      );
  end if;

  if not exists (
    select 1
    from pg_policies
    where schemaname = 'storage'
      and tablename = 'objects'
      and policyname = 'event_images_admin_delete'
  ) then
    create policy event_images_admin_delete
      on storage.objects
      for delete
      to authenticated
      using (
        bucket_id = 'event-images'
        and private.has_staff_role(array['admin'])
      );
  end if;
end;
$$;
