# Security Specification — LokaHadir Public Check-In & Staff Recap

## 1. Data Invariants
1. **Write-Only Public Drop-Box (`/visitors`)**: Any visitor opening the app can submit (`create`) an attendance entry without signing in, provided the payload strictly conforms to `isValidVisitor(incoming())`, enforces `followUpStatus == 'Baru'`, uses `request.time` for `createdAt`/`updatedAt`, and contains no extra shadow fields.
2. **Strict PII Isolation (`/visitors`)**: Visitors and non-staff users can NEVER `get`, `list`, `update`, or `delete` any `/visitors/{visitorId}` document. Only verified staff (`isStaff()` or `isAdmin()`) with `email_verified == true` can read or manage visitor PII (`name`, `phone`, `studentClass`).
3. **Anonymous Access Tracking (`/page_visits`)**: Visitors can log a single non-PII `deviceType` + `request.time` entry on session start; only authorized staff can read/count `/page_visits`.
4. **Public Stand Config (`/stand_config/default`)**: Only non-PII stand metadata (`boothName`, `eventName`, `boothCode`, `location`, `purposeOptions`) is readable via `get` on `configId == 'default'`; only authorized staff can write it.
5. **Admin-Controlled Staff Allowlist (`/staff/{staffEmail}`)**: Only the bootstrapped admin (`noengsiheka@gmail.com` with `email_verified == true`) can create, list, or delete staff accounts. A signed-in user can only `get` their own `/staff/{email}` document to verify authorization.
6. **Terminal State Locking**: Once a visitor record reaches `followUpStatus == 'Sudah Dihubungi'`, non-admin staff cannot modify it (`isAdmin()` override exists).

## 2. Dirty Dozen Attack Vectors (Expected: PERMISSION_DENIED)
1. Public visitor attempting `get` or `list` on `/visitors` to scrape phone numbers.
2. Signed-in non-staff Google user attempting `list` on `/visitors` or `/page_visits`.
3. Spoofed admin email with `email_verified == false`.
4. Public visitor creating `/visitors/{id}` with `followUpStatus: 'Sudah Dihubungi'` instead of `'Baru'`.
5. Public visitor injecting extra fields (`isAdmin: true`) into `/visitors/{id}`.
6. Public visitor submitting invalid phone (`"abc123"`) or oversized `studentClass` (> 50 chars).
7. Public visitor forging `createdAt` in the past/future.
8. Non-admin staff attempting to add themselves to `/staff/{email}`.
9. Non-staff attempting to modify `/stand_config/default`.
10. Non-admin staff attempting to update a visitor whose status is already `'Sudah Dihubungi'`.
11. ID poisoning with oversized (>128 chars) or invalid-character document IDs.
12. Public user attempting `update` or `delete` on `/page_visits/{visitId}`.
