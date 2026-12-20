# Database setup

The ArenaOS-Website project already has the schema. For a fresh project use Supabase SQL Editor to run every file under supabase/migrations once in filename order, or link Supabase CLI and run supabase db push after checking the target. No seed data is required. Keep private outside the exposed API schemas.

Auth inserts create profiles. A tournament references its owner and records the host display name. Only authenticated users can see published events. Hosts see their own drafts. Only the owner can read teams and their players. Only owners can delete events via delete_event with the exact name and latest update timestamp. Foreign keys cascade to teams and players. The API sends the caller's access token to Supabase for RLS after getUser verification.

The register_team RPC locks the tournament row, checks the window, state, capacity and roster length, and inserts the team and all players atomically. The normalized team name is unique per event. The registered counter updates in the transaction. No direct roster writes are granted to authenticated clients. Do not change counts manually. The minimum and maximum (min_players and players_per_team) are locked after the first registration.

Private poster paths use the user UUID prefix. Express decodes JPEG, PNG and WebP uploads, limits input size and pixels, and encodes WebP. Storage restricts uploads to 5 MB WebP. Signed display links expire after one hour. Refresh to renew them. Replacing a poster or deleting a tournament requests removal of the old object. Check for unused uploads after interrupted saves.

Before collecting personal information, establish consent, retention and deletion procedures for player and captain contact data. Review RLS and the Supabase security advisor after schema changes.

The roster migration was applied before any teams existed. For a separate installation with legacy players, backfill dates of birth and captain identity before adding the required columns. The original size becomes both limits on existing tournaments. The database derives captain contacts from the first player. Age at registration is stored and the host sees the current age based on DOB. Unique player IDs are assigned per registration. A verified roster email grants access to that player's card for published events through my_entries and player_cards. The submitting account and tournament host can also download team cards. Neither RPC exposes dates of birth or contact details.

Accounts created by arena-signup are auto-confirmed and marked arena_direct in server-controlled app metadata. An auto-confirmed address alone never grants access to someone else's player record. Players link their card once with the roster email and player ID supplied privately by their captain. Existing verified users retain automatic matching. The signup rate limiter runs under service_role only and stores short-lived hashed IP buckets.
