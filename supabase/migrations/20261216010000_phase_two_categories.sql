-- Phase 2 vendor categories from the project plan (mirrored in packages/shared/src/domain.ts).
--
-- Postgres cannot use a new enum value in the transaction that adds it, so this file only adds
-- the values. The next migration seeds public.vendor_categories, which keeps these three closed
-- until an admin opens them.

alter type public.vendor_category add value if not exists 'bridal_wear';     -- saree dressers, Osariya, bridal makeup, groom suits
alter type public.vendor_category add value if not exists 'invitations';     -- printed cards and digital invitations
alter type public.vendor_category add value if not exists 'other_services';  -- Ashtaka chanting, MCs, event security, transport
