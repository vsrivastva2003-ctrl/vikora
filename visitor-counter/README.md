# Vikora visitor counter API

A small PostgreSQL-backed counter for https://vikora.in.

## Render service configuration
- Runtime: Docker
- Docker context: `visitor-counter`
- Dockerfile: `visitor-counter/Dockerfile`
- Health check path: `/health`
- Required environment variable: `DATABASE_URL` (Render PostgreSQL internal connection string)
- Optional: `ALLOWED_ORIGINS` (comma-separated; defaults to vikora.in and www.vikora.in)

The website counts at most one page visit per browser session using sessionStorage. The API stores only the aggregate total; it does not store visitor IP addresses or personal identifiers.

The total starts when this counter is first enabled. It cannot reconstruct visits from before installation.
