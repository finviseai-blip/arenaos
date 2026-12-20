# Local setup

Use Node 24 and npm. Run `npm ci` at the repository root. Copy .env.example to .env to override the project or origin. Both SUPABASE_URL and SUPABASE_ANON_KEY are public browser configuration. Never assign a secret or service role key. Use a separate Supabase project for development and apply the migration there.

Run `npm start`. The default origin is http://localhost:3000. Add http://localhost:3000/dashboard.html to the Supabase Auth redirect allowlist for local OAuth. The client uses PKCE. Open email confirmation links in the same browser.

Run `npm test` for validator checks. For the browser test, install Chrome and use two confirmed test accounts on an isolated project. Set QA in the process environment to a JSON array of two objects each containing email and pw. Run `npm run e2e` with the server running. BASE_URL defaults to http://localhost:3000. This creates an unpublished test tournament with two teams and a poster. The script never deletes user data. Avoid running it against real tournaments.

Drafts require the full event form. Registration windows use local browser inputs converted to UTC, with the deadline no later than the end of the start date in UTC. Roster emails must be distinct within a team. The captain can be part of the roster. No automatic payments are made.
