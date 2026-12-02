# Admin sign-in configuration

Set these values in the PHP server environment before using the admin pages.
Keep the values in the hosting provider's private configuration.

| Admin page | Environment variables |
| --- | --- |
| `/admin/` | `NFC_ADMIN_KAJAIA_HASH` and `NFC_ADMIN_MANAGADZE_HASH`. Supply the PHP `password_hash()` verifier for each username. Both are required. |
| `/Bake_And_Melt/admin/` | `BAKE_MELT_ADMIN_USERNAME`, `BAKE_MELT_ADMIN_SALT` (32 hex characters), and `BAKE_MELT_ADMIN_HASH` (64 lowercase hex characters). The verifier uses PBKDF2-SHA256 with 600,000 iterations and the decoded salt. |

Sign-in stays disabled for each admin page until its credentials are configured.
