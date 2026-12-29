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

## Framework alignment (ISO 27001 / SOC 2 / HIPAA), first pass 2026-12-29

Built to align with ISO 27001, SOC 2 and HIPAA controls. **Not certified or audited.** HIPAA does not apply: no health data. Policies: `docs/SECURITY_POLICIES.md`. Dated proof: `docs/evidence/`. Pi host details are kept out of this public file.

| # | Control | Status | Evidence / notes |
|---|---|---|---|
| 1 | Least privilege and roles | OK | Single user; the server answers only to local-network hosts and same-site JSON posts (check 16 above). Torn key should be a limited-access key. |
| 2 | Multi-factor authentication | Open: needs the user | GitHub and the Pi account: confirm MFA / key-only login. |
| 3 | Session timeout | N/A | No sessions (no login by design). |
| 4 | Access reviews | Open: needs the user | Next due 2027-06-29. |
| 5 | Unique IDs / traceability | N/A | One user. |
| 6 | Data classification | Done | Torn key = secret; company records = internal. |
| 7 | Encryption in transit / at rest | Open | Plain HTTP on the home network, database file not encrypted, Torn key stored in it. Acceptable only while the app stays off the internet. |
| 8 | Minimum necessary | OK | Only what the company manager needs; `/api/state` strips the key. |
| 9 | Retention and deletion | OK | Owner controls all data; delete the database file to erase it. |
| 10 | Backups and restore tests | Partly | Daily copy, last 5 kept, on the same Pi. **Open:** copy off the Pi and record a dated restore test. |
| 11 | Change control | OK | Git, `deploy/deploy.sh` runs the tests, deploys replace only `app/` and leave data alone. |
| 12 | Audit logging | Partly | Failed and refused requests logged (bodies never). Journald retention is the host default. |
| 13 | Monitoring and alerting | Open | No alert if the service stops. |
| 14 | Vulnerability management | OK | No third-party dependencies (standard library only); host patching is on the Pi (private notes). |
| 15 | Incident response plan | Done | `docs/SECURITY_POLICIES.md` section 6. |
| 16 | Continuity / disaster recovery | Partly | README restore steps; not rehearsed from an off-Pi copy. |
| 17 | Clean builds | OK | No build step. |
| 18 | Risk register | Done | Below. |
| 19 | Vendor review | OK | Only Torn API and GitHub; no data of others, no PHI. |
| 20 | Asset inventory | Done | Pi service, SQLite database and backups, Torn key, GitHub repo. |
| 21 | Written policies | Done | `docs/SECURITY_POLICIES.md`. |
| 22 | Device hygiene | Open: needs the user | Confirm disk encryption and screen lock on the PC and laptop. |
| 23 | Physical | Open: needs the user | Pi at home; if lost, revoke the Torn key. |

### Risk register (reviewed 2026-12-29, next review 2027-06-29)

| Risk | Likelihood | Impact | Control | Status |
|---|---|---|---|---|
| Cross-site page reads/changes data | Low | Medium | JSON-only POST, Origin and Host checks, tests | Fixed 2026-12-07 |
| Port exposed to the internet by mistake | Low | High | No tunnels, no router forwarding (owner to confirm) | Open: confirm |
| Pi SD card fails, backups lost with it | Medium | Medium | Daily copy on the same card | Open: copy off the Pi |
| Torn key leaks from the database file | Low | Low | Limited-access key, revocable | OK |
| Public repo leaks private details | Low | Medium | Pre-commit grep rule | OK |
