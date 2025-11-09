Dev notes

Commands
- bun install
- bun run dev
- bun test
- bun run build

Testing
- API routes are tested via supertest in __tests__/ using a minimal http server that invokes route handlers.

Architecture
- App Router, simple JSON files for data. Later replace with DB via Prisma.
- openapi.yaml defines contract for /api/v1 endpoints.

Next steps
- Implement advanced filters (topic tags, geography) in the UI.
- Add virtualized rendering and time-scale bands.
- Build ingestion scripts to parse WSWS/SEP foundation pages into JSON.