# Application Login Authentication — Security Baseline

**Status:** Requirements and implementation snapshot. This document distinguishes the current native implementation from future hardening work.

## 1. Player and Developer authentication are different

### Player sign-in

- Player sign-in requires Android to report a **validated Internet connection** at the moment of sign-in.
- This is only a local connectivity gate. It does **not** contact a server, call an authentication API, send an account ID, perform DNS lookups, or transmit credentials.
- After the connectivity gate passes, native Android checks whether the normalized Player ID exists in the app's local encrypted account vault.
- A Player ID is accepted only when it is present in that local registry.
- The native layer rechecks validated Internet during the visual transition and before allowing the next application flow. If connectivity is lost, the transition is stopped.
- The WebView does not decide whether a Player ID exists or whether Internet is available. It receives only a result code from the native bridge and displays the corresponding visual state.

### Developer sign-in

- Developer sign-in remains local and may work without Internet.
- The Developer ID and password verifier are checked by native Android against the encrypted local vault.
- After successful Developer sign-in, the same chibi stepping-stone journey and cinematic gate transition play; this visual journey does not perform Player Internet checks.
- The password is never sent to a server or embedded in the HTML.

## 2. Native Android trust boundary

Authentication and connectivity checks must run in native Android code, not in HTML or JavaScript.

- Player Internet checks use Android's `ConnectivityManager` and require `NET_CAPABILITY_INTERNET` plus `NET_CAPABILITY_VALIDATED`.
- The app declares `ACCESS_NETWORK_STATE`; this is used to inspect the operating system's network state. It is not permission to send user credentials to a server.
- Player ID matching is performed by `OfflineAuthManager` against the encrypted local vault.
- Keep account records in app-private internal storage.
- The current repository uses an AES-GCM encrypted local vault with a key held by Android Keystore. This is not SQLCipher.
- Prefer StrongBox-backed Keystore when the device supports it. Detect and verify the actual security level at runtime; fall back to TEE-backed Keystore when StrongBox is unavailable. Never report StrongBox protection unless verified.
- Do not use deprecated AndroidX EncryptedSharedPreferences as the foundation for new storage.

## 3. Password verifier

- The current password-verifier flow applies to Developer credentials.
- Never store or embed plaintext passwords in source, assets, logs, analytics, backups, or the APK.
- Store a unique cryptographically random salt and an Argon2id verifier for each Developer account.
- Keep algorithm name, parameters, salt, and verifier in the encrypted local vault.
- Do not replace Argon2id with plain SHA-256 or a fast general-purpose hash.

## 4. Login and transition behavior

- Native Android returns distinct outcomes for validated-Internet failure, missing Player ID, successful authentication, and local authentication errors.
- If Player Internet is unavailable at sign-in, the UI presents a shaking **NO INTERNET DETECTED** dialog.
- If the Player ID is not in the local registry, the chibi cultivator traverses the broken stepping-stone path and stops at a randomly selected internal checkpoint: 70, 79, 85, or 90. These values are animation control points only; no numeric percentage is shown in the UI. The UI then presents a shaking **PLAYER ID NOT FOUND** dialog.
- If the Player ID exists and connectivity remains validated, the chibi completes the path and the app proceeds to the existing Floating Menu step.
- If Internet is disconnected during the animation, native Android detects it at the next checkpoint, stops the transition, and the UI presents the no-Internet dialog.
- Successful Developer sign-in also plays the chibi stepping-stone journey, but it does not require Internet and does not invoke Player connectivity rechecks.
- After either Player or Developer completes the successful chibi journey, the login panels collapse, the view pulls back and moves through the torii toward the moon, the screen fades fully to black, and the account-specific greeting appears in two stages: “Heaven has been shaken”, then “Kami mendengarkan keinginanmu” with the entered account ID. The greeting fades before Floating Menu is revealed.
- A failed or interrupted Player sign-in must never proceed to Floating Menu.

## 5. Remembered state and sessions

- When Developer Remember Me is enabled, the Developer ID and password are retained only inside the app's AES-GCM encrypted local vault. The vault key is protected by Android Keystore.
- The remembered password is not stored in WebView storage, HTML/JavaScript assets, logs, analytics, crash reports, or backup archives. It is returned to the app-owned WebView only at startup so the local login fields can be restored.
- Turning Remember Me off clears both remembered values from the encrypted vault. A login attempt with Remember Me unchecked also clears them.
- Remember Me is a convenience for this installation, not an authenticated session or a server credential.
- Keep authenticated state in memory. Clear it on logout, process/session expiry, and relevant security failures.
- Do not treat a locally stored boolean such as `isLoggedIn=true` as proof of authentication.

## 6. Provisioning and Player ID registry

- Player IDs must be present in the app's local registry before Player sign-in can succeed.
- The current Player registration method can add a Player ID to the local vault. If Player IDs are intended to be issued only by the Developer, this registration path should be restricted or replaced with a trusted provisioning/import flow before release.
- MWP uses one local Developer account with the fixed account ID `Kōrzova`.
- On a fresh installation, the first Developer sign-in with `Kōrzova` provisions the password entered by the owner and immediately converts it into a salted Argon2id verifier in the encrypted vault.
- On an existing installation with one legacy Developer account, the first login submitted as `Kōrzova` replaces the legacy ID and password verifier in one local migration. The owner enters the intended new password once; native Android hashes it with Argon2id and stores only the verifier in the encrypted vault. The unknown legacy password is not required.
- Never put a Developer password, a reusable password hash, or a fixed pepper in Git. Do not ship a universal Developer password or shared credential across installations.

## 7. Backup, recovery, and tamper considerations

- Exclude the local vault, wrapped keys, credential verifiers, and session material from Android cloud/device backup unless a separately reviewed recovery design exists.
- Treat restore to another device as a fresh installation requiring local provisioning; Keystore-bound keys are not portable.
- Detect vault corruption and fail closed. Never silently create a new Developer account or bypass authentication.
- Consider root/debugger/tampering signals as risk indicators only; they are not reliable proof that a device is secure.
- A user with full control of a device can patch a fully local app or alter its local state. StrongBox/TEE and encrypted storage raise the cost of attacks but cannot make a local-only account registry equivalent to server-side verification on a separately controlled system.

## 8. Current repository implementation snapshot

Relevant implementation paths on `main`:

- `android/app/src/main/java/com/mwp/android/MainActivity.kt` — native bridge and worker-thread handling.
- `android/app/src/main/java/com/mwp/android/NetworkAvailability.kt` — validated Internet state check; no server request.
- `android/app/src/main/java/com/mwp/android/security/OfflineAuthManager.kt` — local Player ID and multi-Developer credential checks, first-run provisioning, authorized Developer account addition, and remembered credential state.
- `android/app/src/main/java/com/mwp/android/security/EncryptedLocalVault.kt` and `HardwareKeyVault.kt` — encrypted local vault and Keystore key handling.
- `android/app/src/main/assets/index.html` — Login Gate presentation, chibi stepping-stone animation, and error dialogs. Authentication decisions are not implemented here.

This implementation has not been device-tested in this update. Do not describe it as production-certified or as a remote/server authentication system.

## 9. Acceptance tests

- Player sign-in is denied when Android does not report validated Internet.
- Player sign-in is denied if the ID is absent from the local registry.
- No Player ID or password is transmitted to any server.
- Disconnecting Internet during the chibi transition stops the transition and shows the no-Internet dialog.
- A valid Player ID with validated Internet completes the path and proceeds to Floating Menu.
- Missing Player IDs stop at one of the internal random checkpoints (70, 79, 85, 90), without showing numeric percentages.
- Developer authentication remains local and works without Internet.
- A valid Developer login plays the chibi route and shared cinematic greeting before Floating Menu, without Player Internet checks.
- Incorrect credentials never proceed.
- Player and Developer account types remain separate.
- No plaintext Developer password or reusable credential is present in repository files, APK assets, logs, crash reports, or backups.
- Vault contents are unreadable without the installation's Keystore-protected key.

## References

- OWASP Password Storage Cheat Sheet: https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html
- OWASP MASVS Authentication: https://mas.owasp.org/MASVS/07-MASVS-AUTH/
- OWASP MASVS Storage: https://mas.owasp.org/MASVS/05-MASVS-STORAGE/
- Android Keystore system: https://developer.android.com/privacy-and-security/keystore
- Android network capabilities: https://developer.android.com/reference/android/net/NetworkCapabilities
