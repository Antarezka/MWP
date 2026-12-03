# Offline Application Authentication — Security Baseline

**Status:** Security architecture and implementation gate. This document does not claim that offline authentication is implemented.

## Scope

The Application Login Gate must authenticate Developer and Player accounts using data stored on the same device. Authentication must work without network access. The Login Gate UI is unchanged: do not add labels, instructions, status copy, or decorative text.

## Security target

Use OWASP MASVS as the mobile-app security baseline, especially MASVS-AUTH and MASVS-STORAGE. This is a strong engineering baseline, not a claim of certification, legal compliance, or equivalence to a regulated institution's audited environment.

### 1. Native Android trust boundary

Authentication must run in native Android code, not in the HTML mockup or JavaScript.

- Keep account records in app-private internal storage.
- Use an encrypted database such as SQLCipher for sensitive local records.
- Generate a random database-encryption key per installation.
- Wrap that database key with an AES-256-GCM key generated in Android Keystore. Unwrap only when opening the database; keep plaintext key material transient and clear references when finished.
- Prefer StrongBox-backed Keystore when the device supports it. Detect and verify the actual security level at runtime; fall back to TEE-backed Keystore when StrongBox is unavailable. Never report StrongBox protection unless verified.
- Do not use deprecated AndroidX EncryptedSharedPreferences as the foundation for new storage.

### 2. Password verifier

- Never store or embed plaintext passwords in source, assets, logs, analytics, backups, or the APK.
- Store a unique cryptographically random salt and an Argon2id verifier for each account.
- Minimum Argon2id profile: 19 MiB memory, 2 iterations, parallelism 1. Benchmark on supported devices and raise costs where practical without making legitimate login unusable.
- Keep algorithm name, parameters, salt, and verifier in the encrypted local database.
- Compare verifier bytes in constant time.
- Keep any optional pepper separate from the database and protect it with a non-exportable Keystore HMAC key. Treat it as defense in depth, not a replacement for Argon2id.
- Do not replace Argon2id with plain SHA-256 or a fast general-purpose hash.

### 3. Login and session behavior

- Resolve the account by normalized account ID, then verify the supplied password against its stored verifier.
- Use generic authentication failure behavior; do not disclose whether an account ID exists.
- Apply increasing local delays after repeated failures. This is a friction control, not a guarantee against a device owner who can modify app data or reinstall a modified build.
- Keep authenticated state in memory. Clear it on logout, process/session expiry, and relevant security failures.
- Remember Me must not persist the raw password. Prefer remembering the account ID and requiring the password again. If a persistent trusted session is later required, use a revocable, short-lived, device-bound credential protected by Keystore and explicit product/security review.
- Do not treat a locally stored boolean such as `isLoggedIn=true` as proof of authentication.

### 4. Provisioning the initial Developer account

- Provision the initial Developer credential locally during a trusted first-run setup or a controlled offline provisioning step.
- The real password must be entered into the provisioning flow and immediately converted into an Argon2id verifier. Do not put the password, a reusable password hash, or a fixed pepper in Git.
- Do not ship a universal Developer password or shared credential across installations.
- If an account is reset, replace its verifier through an authenticated local administration flow and invalidate existing sessions.

### 5. Backup, recovery, and tamper considerations

- Exclude database files, wrapped keys, credential verifiers, and session material from Android cloud/device backup unless a separately reviewed recovery design exists.
- Treat restore to another device as a fresh installation requiring local provisioning; Keystore-bound keys are not portable.
- Detect database corruption and fail closed. Never silently create a new Developer account or bypass authentication.
- Consider root/debugger/tampering signals as risk indicators only; they are not reliable proof that a device is secure.
- A user with full control of a device can patch a fully offline app or alter its local state. StrongBox/TEE and encrypted storage raise the cost of attacks but cannot provide the same trust boundary as server-side verification on a separately controlled system.

## Current repository implementation gate

The current MWP `main` branch contains the Login Gate as `docs/mockups/application-login.html`, plus navigation/design documentation and game assets. The HTML is a UI mockup: its current Continue/loading interaction is simulated and does not verify credentials against a local account database.

The repository tree does not contain an MWP Android application module, app manifest, native authentication implementation, or production database layer. The only Android project paths are under `reference/merzkava-pocket/review-apk/`, which is a reference snapshot and must not be mistaken for the MWP app runtime or modified as if it were the MWP implementation.

Therefore, implementing genuine Android Keystore-backed offline authentication in the current Login Gate mockup would be misleading and insecure. The native MWP application module must exist first; then implement this design in that module and connect the existing UI without adding any Login Gate text.

## Acceptance tests for the native implementation

- Works in airplane mode after local provisioning.
- Correct Developer credentials proceed to the existing Floating Menu step.
- Incorrect credentials never proceed.
- Player and Developer account types remain separate.
- No plaintext password or reusable credential is present in repository files, APK assets, logs, crash reports, or backups.
- Database contents are unreadable without the installation's Keystore-protected key.
- Runtime reports StrongBox only when the key's actual security level is StrongBox; otherwise it accurately reports TEE/software fallback internally.
- Repeated failures trigger increasing delays without creating a permanent lockout that cannot be recovered offline.
- No new text or visual elements are added to the Login Gate.

## References

- OWASP Password Storage Cheat Sheet: https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html
- OWASP MASVS Authentication: https://mas.owasp.org/MASVS/07-MASVS-AUTH/
- OWASP MASVS Storage: https://mas.owasp.org/MASVS/05-MASVS-STORAGE/
- Android Keystore system: https://developer.android.com/privacy-and-security/keystore
- Android EncryptedSharedPreferences API (deprecated): https://developer.android.com/reference/androidx/security/crypto/EncryptedSharedPreferences
