# Database setup

The ArenaOS-Website project already has the schema. For a fresh project use Supabase SQL Editor to run the file under supabase/migrations once, or link Supabase CLI and run supabase db push after checking the target. No seed data is required. Keep private outside the exposed API schemas.

Auth inserts create profiles. A tournament references its owner and records the host display name. Only authenticated users can see published events. Hosts see their own drafts. Only the owner can read teams and their players. Only an empty draft can be deleted. The API sends the caller's access token to Supabase for RLS after getUser verification.

The register_team RPC locks the tournament row, checks the window, state, capacity and roster length, and inserts the team and all players atomically. The normalized team name is unique per event. The registered counter updates in the transaction. No direct roster writes are granted to authenticated clients. Do not change counts manually. Team size is locked after the first registration.

Private poster paths use the user UUID prefix. Express decodes JPEG, PNG and WebP uploads, limits input size and pixels, and encodes WebP. Storage restricts uploads to 5 MB WebP. Signed display links expire after one hour. Refresh to renew them. Replacing a poster or removing an empty draft requests removal of the old object. Check for unused uploads after interrupted saves.

Before collecting personal information, establish consent, retention and deletion procedures for player and captain contact data. Review RLS and the Supabase security advisor after schema changes.
