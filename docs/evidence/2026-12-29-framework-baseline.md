# 2026-12-29: framework baseline (ISO 27001 / SOC 2 / HIPAA alignment)

Done by Claude Code for the owner. First pass; nothing was backdated.

## Checked
- Read the existing security table (2026-12-07) and README backup section.
- `node --test tests/`: 89 passed, 0 failed. `python3 -m unittest tests.test_server_security`: OK.
- Standard library only, so there are no dependencies to audit.

## Changed
- Added `docs/SECURITY_POLICIES.md` and the framework-alignment section in `docs/SECURITY.md`. No code changed, nothing deployed.

## Not verified
- MFA, device encryption, and Pi host settings (kept in the owner's private notes). No restore test run today.
