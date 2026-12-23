# Security Policy — Qalbe Salim Telegram Bot & Mini App

## Official Bot & Secrets Handling
`@QalbeSalimOfficialBot` uses four pre-configured repository secrets passed strictly through backend environment variables (`process.env`):

- `QALBE_SALIM_BOT_TOKEN` — Telegram Bot API authentication token (backend-only)
- `QALBE_SALIM_OWNER_ID` — Primary Owner numeric Telegram user ID
- `QALBE_SALIM_OWNER_ID_2` — Secondary Owner numeric Telegram user ID
- `QALBE_SALIM_SUPERVISOR_IDS` — Supervisor numeric Telegram user IDs (comma/space/newline separated)

No secret value is ever stored in frontend HTML/JS/CSS, committed to Git, written to logs, or exposed in API responses.

## Access Control (Backend-Enforced RBAC)
- **PRIMARY_OWNER** & **SECONDARY_OWNER**: Equal full administrative authority (stats, full audit log, maintenance mode toggle, owner status view, correction flags).
- **SUPERVISOR**: Limited operational access (admin overview, stats, limited audit log, correction flags). Cannot toggle maintenance mode, cannot view full owner governance, cannot broadcast, and cannot promote anyone to Owner.
- **USER**: Public read-only access to Islamic content (Quran, Hadith, Stories, Akhirah, Duas, Asmaul Husna, Quiz, Policies). Admin panel and privileged API endpoints remain strictly closed.

Every Mini App API request to `/api/auth/session` and `/api/admin/*` verifies Telegram `WebApp.initData` via HMAC-SHA256 using `crypto.timingSafeEqual` and enforces a 24-hour freshness window. Telegram webhook calls verify `X-Telegram-Bot-Api-Secret-Token` and fail closed when `TELEGRAM_WEBHOOK_SECRET` is unset.

## Reporting a Vulnerability
Please report security concerns privately to `alorpoth.family@gmail.com`. Do not open public issues with sensitive details, tokens, or user IDs.
