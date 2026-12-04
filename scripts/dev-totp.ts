/**
 * Print the current 6-digit code for the dev admin account's fixed TOTP secret.
 *
 * Usage: bun scripts/dev-totp.ts
 */

import { DEV_TOTP_SECRET } from "./dev-accounts";
import { totpCode } from "./totp";

console.log(totpCode(DEV_TOTP_SECRET));
