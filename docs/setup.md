# Local setup

Use Node 24 and npm. Run `npm ci` at the repository root. Copy .env.example to .env to override the project or origin. Both SUPABASE_URL and SUPABASE_ANON_KEY are public browser configuration. Never assign a secret or service role key. Use a separate Supabase project for development and apply the migration there.

Run `npm start`. The default origin is http://localhost:3000. Add http://localhost:3000/dashboard.html to the Supabase Auth redirect allowlist for local OAuth. The client uses PKCE. Signup creates a new password account through arena-signup, then immediately starts a password session.

Run `npm test` for validator checks. For the browser test, install Chrome and use three confirmed test accounts on an isolated project. Set QA in the process environment to a JSON array of three objects each containing email and pw. Run `npm run e2e` with the server running. BASE_URL defaults to http://localhost:3000. The suite creates a temporary event with two teams and deletes its own event after testing host confirmation. A failed run may leave test records. Avoid running it against real tournaments.

Drafts require the full event form. Registration windows use local browser inputs converted to UTC, with the deadline no later than the end of the start date in UTC. Use a unique email per player in each tournament. The first player is always the captain and counts toward the minimum and maximum. Players can find their own card under All Registered Tournaments → My registered tournaments using the roster email and player ID from their captain. No automatic payments are made.

Run `node signup-test.cjs` against a test project with its Edge function deployed. This creates a temporary direct-qa account. Remove that account from Auth after testing. The three-account roster test uses normally verified accounts.
