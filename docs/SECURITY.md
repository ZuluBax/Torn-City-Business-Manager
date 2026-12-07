# Security review

Last full pass: 2026-12-07. The app is a single-user tool: a static page plus `server/server.py` (Python standard library + SQLite) on a home-network Pi. It has no login, by design, so the main risk is a web page on another site making your browser read or change the data. Not reachable from the internet: it listens on the home network, no tunnel runs on the Pi, and the router must not forward its port.

| # | Check | Status | Notes |
|---|---|---|---|
| 1 | Authentication | N/A (by design) | One user on a home network. If the port is ever opened to the internet, add a login first. |
| 2 | Hide API keys | OK | The Torn key is kept on the server; `/api/state` strips it and only reports `tornApiKeySet`. |
| 3 | Lock the database | OK | SQLite file on the Pi; only the server process touches it. |
| 4 | Enforce HTTPS | N/A | Plain HTTP on the home network only. |
| 5 | Hash passwords | N/A | No passwords. |
| 6 | Server-side validation | OK | Body size capped (`MAX_BODY`); `/api/commit` ops and `/api/replace` records are type-checked; version conflicts return 409. |
| 7 | Block XSS | OK | The page builds the UI from its own code and sends `X-Content-Type-Options: nosniff`. |
| 8 | Log suspicious activity | **Fixed** | Failed requests were already logged (never bodies). Refused cross-site and unknown-host requests are now logged as warnings. |
| 9 | Lock admin routes | N/A | No admin area. |
| 10 | Parameterized queries | OK | SQLite queries use `?` placeholders. |
| 11 | Env variables | OK | The Torn key is entered in the app and stored on the Pi, never in the repo. |
| 12 | Rate limiting | OK | Torn calls are paced, with rate-limit backoff. |
| 13 | Restrict CORS | OK | No CORS headers, so other sites can't read responses. |
| 14 | Security headers | OK | `nosniff` and `no-cache` on every response. |
| 15 | Secure cookies | N/A | No cookies. |
| 16 | CSRF protection | **Fixed** | POSTs must be `application/json` (other sites can't send that without a CORS preflight, which is never allowed); a POST whose `Origin` isn't this server gets 403. Before the fix, a text/plain cross-site POST to `/api/replace` could overwrite all data. |
| 17 | Expiring reset links | N/A | No accounts. |
| 18 | Upload limits | OK | Request bodies capped. |
| 19 | Verify prices | N/A | Torn money figures come from Torn; balances are derived from records. |
| 20 | Debug mode off | OK | Errors return "Server error"; details go to the service log only. |
| 21 | Update dependencies | OK | Standard library only. |
| 22 | Remove unused packages | OK | None. |
| 23 | Exposed files | OK | Static files only from `css/`, `js/` and `assets/`; dot-files and `..` are refused. |
| 24 | Scan Git history | OK | gitleaks: nothing found. |
| 25 | Revoke leaked keys | Not needed | Nothing has leaked. |
| 26 | Full security review | Done | This table. |
| 27 | Test + report | Done | See below. |

DNS rebinding (**fixed**): a site can re-point its own domain at the Pi so its page can read `/api/state`. The server now answers only to IP addresses, `localhost` and `.local` names (extra names via `DMS_ALLOWED_HOSTS`).

## Verification (2026-12-07)

- `tests/test_server_security.py` (5 tests, standard library): written first and failed against the old server, proving the cross-site POST and rebinding attacks worked; all pass after the fix. `deploy/deploy.sh` now runs them before every deploy.
- `node --test tests/*.test.js`: 89 passed.
- Throwaway copy on the Pi (port 8011, copied database): the app loaded the real dashboard in Chromium; same-site reads and posts got through the guard.
- Deployed 2026-12-07 with deploy/deploy.sh (commit 3a69ca8). Live checks: page and /api/state 200; same-site JSON POST passes the guard; text/plain POST 415; foreign Origin 403; foreign Host 403; both refusals logged as warnings.
