# Security notes

| Threat | Mitigation | Test |
|---|---|---|
| Forged or replayed ambulance priority request | HMAC token, expiry, registry, active-mission, freshness and one-time nonce checks | `test_priority_accept_forge_replay_expire_stale` |
| Credential guessing | scrypt hashing, identical responses for unknown user / bad password, lock-out, login rate limit, failed logins audited | `test_account_locks_after_repeated_failures`, `test_login_wrong_password_and_unknown_user_look_identical` |
| Stolen or stale account | role and active flag read live per request; short token lifetime; password change, admin reset and sign-out-everywhere revoke all older tokens (token version) | `test_disabled_user_loses_access_immediately`, `test_change_password_revokes_old_tokens`, `test_logout_all_and_admin_reset_revoke_sessions` |
| Clickjacking, MIME sniffing, oversized bodies | CSP with `frame-ancestors 'none'`, `X-Frame-Options`, `nosniff`, 1.5 MB body cap | `test_security_headers_and_body_limit` |
| Privilege misuse | role matrix on every endpoint and the live socket; sensors are write-only | `test_rbac_matrix`, `test_websocket_requires_role_and_streams` |
| Flooding | per-IP rate limit on write endpoints | `test_rate_limit` |
| Path traversal / malicious upload | strict file-name regex, data-URL type and size checks, evidence needs a token | `test_evidence_upload_and_protected_download` |
| Weak deployment secrets | production refuses to start without strong secrets | `test_production_refuses_weak_secrets` |

**Known limits (be honest about them):** the rate limiter is per process (use a gateway or Redis-backed limiter for
many workers); the body-size cap checks the `Content-Length` header, so put a proxy with a hard limit in front for chunked uploads; the CSP still allows inline scripts because the simulator is inline; `/metrics` is unauthenticated and must
only be reachable from your monitoring network; TLS is expected to be terminated by a reverse proxy; the simulated
signal control has not been penetration-tested.
