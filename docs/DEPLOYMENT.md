# Vercel and home server setup

Use one public web domain and one public API domain. Replace the example names throughout. Keep the database, S3 endpoint and cache private.

```text
Browser ── HTTPS ── careeros.mydomain.com.np      → Vercel → Next.js
        └─ HTTPS ── api-careeros.mydomain.com.np  → Cloudflare Tunnel
                                             → Traefik → Axum :8080
                                                           ├─ shared Postgres server / careeros database
                                                           ├─ shared SeaweedFS S3 / careeros bucket
                                                           └─ private Redis cache
```

[compose.prod.yaml](../compose.prod.yaml) manages only the API and Redis. It publishes no host ports and creates no database or storage containers. Keep the existing cloudflared and Traefik deployments. Use the separate [local stack](../compose.yaml) only for development.

## 1. Prepare shared storage

Use your existing PostgreSQL administrator connection to create an isolated login and database. The following commands are for an interactive psql session, once, on the intended instance. Choose unused names if they already exist.

```sql
CREATE ROLE careeros LOGIN;
\password careeros
CREATE DATABASE careeros OWNER careeros;
REVOKE CONNECT ON DATABASE careeros FROM PUBLIC;
GRANT CONNECT ON DATABASE careeros TO careeros;
```

Use a dedicated database. SQLx manages its own migration history and application tables there. Give the API only this project's credentials. Keep the shared server's existing access rules for other databases in place.

Create a private bucket named `careeros` through your existing SeaweedFS administration workflow. Scope the API's S3 credentials to that bucket with list, read, write and delete access. The API uses a signed HEAD request to check bucket access at readiness and stores objects under `careeros/users/<account-id>/documents/`. Do not replace shared server credentials or run a second SeaweedFS instance. The [local mini configuration](https://github.com/seaweedfs/seaweedfs/blob/4.59/weed/command/mini.go) is only used by the development stack.

The API joins three existing Docker networks for Traefik, PostgreSQL and SeaweedFS. Redis connects only to the private CareerOS cache network. Use the PostgreSQL container name or network alias in `DATABASE_URL` and the SeaweedFS container name or network alias in `S3_ENDPOINT`. Both URLs use the containers' internal ports.

If you already created `.env.prod`, replace `STORAGE_NETWORK` with `POSTGRES_NETWORK` and `SEAWEEDFS_NETWORK`. Their defaults match the network names below.

## 2. Configure the API

On the home server, run this once from the repository root. It creates a private `.env.prod` and refuses to overwrite an existing file. Keep it outside the web app and out of source control.

```sh
make prod-init
```

Fill in [the production settings](../deploy/prod.env.example). Public signup is enabled from the start. The first account has no special privileges.

| Field | Example or requirement |
| --- | --- |
| WEB_DOMAIN | careeros.mydomain.com.np |
| API_DOMAIN | api-careeros.mydomain.com.np |
| TRAEFIK_NETWORK | Existing proxy network name |
| TRAEFIK_ENTRYPOINT, TRAEFIK_TLS | web, false for private HTTP from cloudflared to Traefik |
| POSTGRES_NETWORK | postgres-network |
| SEAWEEDFS_NETWORK | seaweedfs-network |
| DATABASE_URL | postgres://careeros:URL_ENCODED_PASSWORD@postgres:5432/careeros |
| S3_ENDPOINT | http://shared-seaweedfs:8333 on the SeaweedFS network |
| S3_BUCKET, S3_REGION | careeros, us-east-1 or the configured region |
| S3_ACCESS_KEY, S3_SECRET_KEY | Private, bucket-scoped credentials |
| RESEND_API_KEY | Server-only Resend sending key |
| SMTP_FROM | `CareerOS <notifications@mydomain.com.np>` using a verified sender domain |

The production server connects to [Resend SMTP](https://resend.com/docs/send-with-smtp) on port 587 with required STARTTLS. Allow outbound SMTP from the server. Disable click tracking for authentication mail. The browser receives the credential in the URL fragment, removes it from the address bar and sends it only in POST bodies to the API. Opening the page previews the recipient. Confirming the address consumes the link. Keep credentials and link values out of access logs and analytics.

The same server runs the PostgreSQL reminder worker. It skips sample and past events, polls every ten seconds when idle and retries transient failures up to six attempts before event time. The rate limit is 30 attempts per account per hour. SMTP delivery is at least once when retrying after uncertain acknowledgement, so a crash after acceptance can cause a duplicate. Monitor server logs and Resend delivery results. Mailpit runs only during development and tests.

Use bare hostnames for both domain fields. Use URL encoding for PostgreSQL credentials. Single-quote secrets in Compose env files when they contain dollar signs. Validate without printing credentials.

```sh
make prod-check
make prod-up
make prod-ps
```

After pulling updates or changing `.env.prod`, rerun `make prod-up`. It validates the configuration, rebuilds the API and waits for readiness. Use `make prod-logs SERVICE=server` to follow the API logs. Without Make, the equivalent startup command is `docker compose --env-file .env.prod -f compose.prod.yaml up -d --build --wait`.

## 3. Route the existing tunnel

Add **only** the API hostname to the existing tunnel, preserving other projects and their fallback rules. For a locally managed tunnel the additional ingress entry before the catch-all looks like this.

```yaml
- hostname: api-careeros.mydomain.com.np
  service: http://traefik:80
  originRequest:
    httpHostHeader: api-careeros.mydomain.com.np
```

Use the reachable Traefik service and port in your setup. Configure the equivalent public hostname and Host header for a dashboard-managed tunnel. Route that hostname's DNS to the tunnel. Traefik's Docker provider uses the API container labels and forwards the original path to port 8080.

If your proxy redirects all HTTP to HTTPS, target its TLS listener instead. Set `TRAEFIK_ENTRYPOINT=websecure`, `TRAEFIK_TLS=true`, use an HTTPS origin service and set the tunnel's origin server name to match the certificate. Keep certificate verification enabled. Keep public access HTTPS in either configuration.

Forward OPTIONS, Origin, Cookie, Set-Cookie, Content-Type and X-CareerOS-Session through the proxy. Exclude the API from caching and interactive login redirects. Avoid logging cookies or request bodies. Apply edge rate limits for public email requests and link verification.

Set `TRUST_CF_IP=true` only when all traffic reaches Traefik through a trusted Cloudflare tunnel that supplies CF-Connecting-IP. Otherwise the IP rate limit groups requests by immediate peer.

Use two HTTPS hostnames on the same registrable domain when possible. The host-only session cookie uses Secure, HttpOnly and SameSite=Strict. For unrelated domains set `CROSS_SITE_COOKIES=true` to use Secure, SameSite=None and Partitioned. Browser restrictions on cross-site cookies may still prevent login. The API accepts credentials only from the configured web origin.

## 4. Deploy the web app

Import the repository into Vercel with **Root Directory** set to `apps/web`, framework Next.js, default install and build commands. Set the production environment variable before building.

```dotenv
NEXT_PUBLIC_API_ORIGIN=https://api-careeros.mydomain.com.np
```

Attach `careeros.mydomain.com.np` to this project and use Vercel's DNS instructions. This public variable is compiled into browser code. Keep Resend, S3, database and Redis credentials off Vercel. Rebuild after changing the API hostname. The API only allows the configured web origin, so preview deployments require their own server configuration.

For an optional containerized production web build, run from the repository root.

```sh
docker build --build-arg NEXT_PUBLIC_API_ORIGIN=https://api-careeros.mydomain.com.np -t careeros-web ./apps/web
```

## 5. Verify and maintain

- The API endpoints `/healthz` and `/readyz` should return 204. Readiness checks Postgres, Redis and the bucket. Missing or incorrect Origin returns 403 on API routes. A workspace request with the correct origin and no session returns 401.
- Register two accounts in separate browser profiles. Upload a test document and save an application in one. Check the other starts empty. Verify logout, link reuse rejection and a test reminder. Check the configured web domain in the received link.
- Protect backups of the database and bucket together. Redis is disposable.
- Stop only CareerOS with `make prod-down`. External networks and storage services remain in place.

## Upgrade from the previous version

Stop the old API and remove its router before activating the new Traefik route. The migration leaves legacy records and objects untouched. They remain unassigned and inaccessible to new accounts. Browser-only data is never imported automatically.
