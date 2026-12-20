# Arena OS by FinviseAI

Host a tournament, join with a roster within the host’s limits, browse published tournaments with entries, and manage hosted tournaments. Players can download their tournament ID from All Registered Tournaments → My registered tournaments.

Node 24 serves Bootstrap 5 pages and the Express API from one origin. Supabase provides Auth, PostgreSQL and private poster storage. Fees are informational in INR.

- [Setup](docs/setup.md)
- [Database and policies](docs/database.md)
- [Deployment](docs/deployment.md)

Run `npm ci`, `npm test`, then `npm start`. Open http://localhost:3000. Use a dedicated test project for integration tests. Never commit credentials. The default configuration targets the Arena OS Supabase project with a public anonymous key.
