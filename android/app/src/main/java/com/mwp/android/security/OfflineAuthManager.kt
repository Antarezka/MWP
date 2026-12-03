package com.mwp.android.security

import android.content.Context
import android.util.Base64
import org.json.JSONArray
import org.json.JSONObject
import java.nio.charset.StandardCharsets
import java.security.SecureRandom
import java.text.Normalizer
import java.util.Arrays
import java.util.Locale
import javax.crypto.Cipher
import javax.crypto.spec.GCMParameterSpec
import javax.crypto.spec.SecretKeySpec

internal class OfflineAuthManager(context: Context) {
    private val vault = EncryptedLocalVault(context.noBackupFilesDir)
    private val passwordHasher = Argon2PasswordHasher()

    @Synchronized
    fun bootstrap(): JSONObject {
        val state = vault.read()
        var rememberedId = state.optString("rememberedDeveloperId", "")
        var rememberedPassword = state.optString("rememberedDeveloperPassword", "")

        // Clear any pre-update remembered password before the one-time credential
        // replacement, even if the old account happened to use the same ID text.
        if (state.optInt("developerCredentialVersion", 0) < DEVELOPER_CREDENTIAL_VERSION) {
            rememberedId = ""
            rememberedPassword = ""
            state.put("rememberedDeveloperId", "")
                .put("rememberedDeveloperPassword", "")
                .put("failedAttempts", 0)
                .put("blockedUntil", 0L)
            vault.write(state)
        }

        return JSONObject()
            .put("rememberedDeveloperId", rememberedId)
            .put("rememberedDeveloperPassword", rememberedPassword)
            .put("hasDeveloperAccounts", developerAccounts(state).length > 0)
            .put(
                "requiresDeveloperPasswordSetup",
                state.optInt("developerCredentialVersion", 0) < DEVELOPER_CREDENTIAL_VERSION
            )
    }

    @Synchronized
    fun clearRememberedDeveloperCredentials() {
        val state = vault.read()
        state.put("rememberedDeveloperId", "")
            .put("rememberedDeveloperPassword", "")
        vault.write(state)
    }

    @Synchronized
    fun register(role: String, accountId: String, password: String, remember: Boolean): Boolean {
        val cleanId = validAccountId(accountId) ?: return false
        val normalized = normalize(cleanId)
        val state = vault.read()
        return when (role) {
            "developer" -> {
                // MWP has one local Developer account. This is retained only for
                // an explicit first-time registration path.
                val accounts = developerAccounts(state)
                if (accounts.length > 0 ||
                    cleanId != DEFAULT_DEVELOPER_ID ||
                    password.length !in MIN_PASSWORD_LENGTH..MAX_PASSWORD_LENGTH
                ) return false

                val verifier = passwordHasher.createVerifier(password)
                accounts.put(
                    JSONObject().put("id", DEFAULT_DEVELOPER_ID)
                        .put("normalizedId", normalized)
                        .put("verifier", verifier)
                )
                state.put("developers", accounts)
                state.remove("developer")
                state.put("developerCredentialVersion", DEVELOPER_CREDENTIAL_VERSION)
                state.put("failedAttempts", 0).put("blockedUntil", 0L)
                storeRememberedCredentials(state, DEFAULT_DEVELOPER_ID, password, remember)
                vault.write(state)
                true
            }
            "player" -> {
                val players = state.optJSONArray("players") ?: JSONArray()
                if (containsPlayer(players, normalized)) return false
                players.put(JSONObject().put("id", cleanId).put("normalizedId", normalized))
                state.put("players", players)
                vault.write(state)
                true
            }
            else -> false
        }
    }

    @Synchronized
    fun authenticate(role: String, accountId: String, password: String, remember: Boolean): Boolean {
        if (role == "player") {
            val cleanId = validAccountId(accountId) ?: return false
            return containsPlayer(vault.read().optJSONArray("players") ?: JSONArray(), normalize(cleanId))
        }
        return role == "developer" &&
            authenticateDeveloperResult(accountId, password, remember) == "OK"
    }

    @Synchronized
    fun authenticateDeveloperResult(accountId: String, password: String, remember: Boolean): String {
        val cleanId = validAccountId(accountId) ?: return "DEVELOPER_ID_NOT_FOUND"
        if (password.length > MAX_PASSWORD_LENGTH) return "DEVELOPER_PASSWORD_INVALID"

        val state = vault.read()
        if (!remember) storeRememberedCredentials(state, "", "", false)
        val now = System.currentTimeMillis()
        if (now < state.optLong("blockedUntil", 0L)) {
            if (!remember) vault.write(state)
            return "AUTH_LOCKED"
        }

        val accounts = developerAccounts(state)
        val normalizedId = normalize(cleanId)

        // One-time replacement of the legacy local Developer credentials.
        // The user enters the intended new password once; no unknown old password
        // is required. After this version marker is written, normal verification
        // against the new salted Argon2id verifier is mandatory.
        if (normalizedId == normalize(DEFAULT_DEVELOPER_ID) &&
            state.optInt("developerCredentialVersion", 0) < DEVELOPER_CREDENTIAL_VERSION &&
            accounts.length <= 1
        ) {
            if (password.length !in MIN_PASSWORD_LENGTH..MAX_PASSWORD_LENGTH) {
                state.put("failedAttempts", 0).put("blockedUntil", 0L)
                vault.write(state)
                return "DEVELOPER_PASSWORD_INVALID"
            }

            val verifier = passwordHasher.createVerifier(password)
            val replacement = JSONArray().put(
                JSONObject()
                    .put("id", DEFAULT_DEVELOPER_ID)
                    .put("normalizedId", normalizedId)
                    .put("verifier", verifier)
            )
            state.put("developers", replacement)
            state.remove("developer")
            state.put("developerCredentialVersion", DEVELOPER_CREDENTIAL_VERSION)
            state.put("failedAttempts", 0).put("blockedUntil", 0L)
            storeRememberedCredentials(state, DEFAULT_DEVELOPER_ID, password, remember)
            vault.write(state)
            return "OK"
        }

        val account = findDeveloperAccount(accounts, normalizedId)
        if (account == null) {
            recordFailure(state, now)
            vault.write(state)
            return "DEVELOPER_ID_NOT_FOUND"
        }

        val verifier = account.optString("verifier", "")
        if (verifier.isEmpty() || !passwordHasher.verify(password, verifier)) {
            recordFailure(state, now)
            vault.write(state)
            return "DEVELOPER_PASSWORD_INVALID"
        }

        state.put("developers", accounts)
        state.remove("developer")
        state.put("developerCredentialVersion", DEVELOPER_CREDENTIAL_VERSION)
        state.put("failedAttempts", 0).put("blockedUntil", 0L)
        storeRememberedCredentials(state, cleanId, password, remember)
        vault.write(state)
        return "OK"
    }

    @Synchronized
    fun addDeveloperAccount(
        adminId: String,
        adminPassword: String,
        newAccountId: String,
        newPassword: String,
        remember: Boolean
    ): String {
        val cleanNewId = validAccountId(newAccountId) ?: return "NEW_DEVELOPER_ID_INVALID"
        if (newPassword.length !in MIN_PASSWORD_LENGTH..MAX_PASSWORD_LENGTH) {
            return "NEW_DEVELOPER_PASSWORD_INVALID"
        }

        // Require an existing Developer credential before another ID can be added.
        val adminResult = authenticateDeveloperResult(adminId, adminPassword, false)
        if (adminResult != "OK") return adminResult

        val state = vault.read()
        val accounts = developerAccounts(state)
        val normalizedNewId = normalize(cleanNewId)
        if (findDeveloperAccount(accounts, normalizedNewId) != null) {
            return "NEW_DEVELOPER_ID_EXISTS"
        }

        val verifier = passwordHasher.createVerifier(newPassword)
        accounts.put(
            JSONObject()
                .put("id", cleanNewId)
                .put("normalizedId", normalizedNewId)
                .put("verifier", verifier)
        )
        state.put("developers", accounts)
        state.remove("developer")
        state.put("developerCredentialVersion", DEVELOPER_CREDENTIAL_VERSION)
        storeRememberedCredentials(state, cleanNewId, newPassword, remember)
        vault.write(state)
        return "OK"
    }

    @Synchronized
    fun isGameIgnAvailable(value: String): Boolean {
        val ign = validIgn(value) ?: return false
        val accounts = vault.read().optJSONArray("gameAccounts") ?: JSONArray()
        for (i in 0 until accounts.length()) {
            if (normalize(accounts.optJSONObject(i)?.optString("normalizedIgn").orEmpty()) == normalize(ign)) return false
        }
        return true
    }

    @Synchronized
    fun createGameAccount(playerId: String, value: String, passcode: String): Boolean {
        val cleanId = validAccountId(playerId) ?: return false
        val ign = validIgn(value) ?: return false
        if (passcode.length != 18) return false
        val state = vault.read()
        val players = state.optJSONArray("players") ?: JSONArray()
        if (!containsPlayer(players, normalize(cleanId))) return false
        val accounts = state.optJSONArray("gameAccounts") ?: JSONArray()
        for (i in 0 until accounts.length()) {
            val account = accounts.optJSONObject(i) ?: continue
            if (normalize(account.optString("normalizedIgn")) == normalize(ign) ||
                normalize(account.optString("playerId")) == normalize(cleanId)) return false
        }
        val verifier = passwordHasher.createVerifier(passcode)
        accounts.put(
            JSONObject()
                .put("playerId", cleanId)
                .put("ign", ign)
                .put("normalizedIgn", normalize(ign))
                .put("verifier", verifier)
                .put("createdAt", System.currentTimeMillis())
                .put("gameSave", JSONObject().put("schema", 1))
        )
        state.put("gameAccounts", accounts)
        vault.write(state)
        return true
    }

    @Synchronized
    fun authenticateGameAccount(playerId: String, passcode: String): Boolean {
        val cleanId = validAccountId(playerId) ?: return false
        if (passcode.length != 18) return false
        val accounts = vault.read().optJSONArray("gameAccounts") ?: JSONArray()
        val account = findGameAccount(accounts, cleanId) ?: return false
        return passwordHasher.verify(passcode, account.optString("verifier"))
    }

    @Synchronized
    fun gameProfile(playerId: String): JSONObject? {
        val cleanId = validAccountId(playerId) ?: return null
        val accounts = vault.read().optJSONArray("gameAccounts") ?: JSONArray()
        val account = findGameAccount(accounts, cleanId) ?: return null
        return JSONObject()
            .put("playerId", account.optString("playerId"))
            .put("ign", account.optString("ign"))
            .put("createdAt", account.optLong("createdAt"))
            .put("gameSave", account.optJSONObject("gameSave") ?: JSONObject())
    }

    @Synchronized
    fun saveGameData(playerId: String, saveJson: String): Boolean {
        val cleanId = validAccountId(playerId) ?: return false
        val save = try { JSONObject(saveJson) } catch (_: Exception) { return false }
        val state = vault.read()
        val accounts = state.optJSONArray("gameAccounts") ?: JSONArray()
        val account = findGameAccount(accounts, cleanId) ?: return false
        account.put("gameSave", save)
        state.put("gameAccounts", accounts)
        vault.write(state)
        return true
    }

    @Synchronized
    fun exportKorz(playerId: String, backupPassword: String): String {
        require(backupPassword.length in MIN_BACKUP_PASSWORD_LENGTH..MAX_PASSWORD_LENGTH) {
            "Backup password must contain at least 12 characters."
        }
        val cleanId = validAccountId(playerId) ?: throw IllegalArgumentException("Player ID is invalid.")
        val state = vault.read()
        val account = findGameAccount(state.optJSONArray("gameAccounts") ?: JSONArray(), cleanId)
            ?: throw IllegalArgumentException("No game identity exists for this Player ID.")
        val player = findPlayer(state.optJSONArray("players") ?: JSONArray(), cleanId)
            ?: throw IllegalStateException("The linked application Player ID is missing.")
        val payload = JSONObject()
            .put("format", "MWP-KORZ")
            .put("version", KORZ_VERSION)
            .put("playerAccount", JSONObject(player.toString()))
            .put("gameAccount", JSONObject(account.toString()))
            .put("createdAt", System.currentTimeMillis())
        val salt = ByteArray(KORZ_SALT_BYTES).also { SecureRandom().nextBytes(it) }
        val iv = ByteArray(KORZ_IV_BYTES).also { SecureRandom().nextBytes(it) }
        val keyBytes = passwordHasher.deriveKeyBytes(backupPassword, salt)
        val clear = payload.toString().toByteArray(StandardCharsets.UTF_8)
        return try {
            val cipher = Cipher.getInstance("AES/GCM/NoPadding")
            cipher.init(Cipher.ENCRYPT_MODE, SecretKeySpec(keyBytes, "AES"), GCMParameterSpec(128, iv))
            val encrypted = cipher.doFinal(clear)
            try {
                JSONObject()
                    .put("magic", "KORZ")
                    .put("version", KORZ_VERSION)
                    .put("kdf", "Argon2id")
                    .put("argonVersion", 19)
                    .put("timeCost", KORZ_TIME_COST)
                    .put("memoryKiB", KORZ_MEMORY_KIB)
                    .put("parallelism", KORZ_PARALLELISM)
                    .put("cipher", "AES-256-GCM")
                    .put("salt", Base64.encodeToString(salt, Base64.NO_WRAP))
                    .put("iv", Base64.encodeToString(iv, Base64.NO_WRAP))
                    .put("data", Base64.encodeToString(encrypted, Base64.NO_WRAP))
                    .toString()
            } finally {
                Arrays.fill(encrypted, 0)
            }
        } finally {
            Arrays.fill(salt, 0)
            Arrays.fill(iv, 0)
            Arrays.fill(keyBytes, 0)
            Arrays.fill(clear, 0)
        }
    }

    @Synchronized
    fun inspectKorz(envelopeJson: String, backupPassword: String): JSONObject {
        val payload = decryptKorz(envelopeJson, backupPassword)
        val account = payload.getJSONObject("gameAccount")
        val playerId = account.getString("playerId")
        val ign = account.getString("ign")
        val state = vault.read()
        val accounts = state.optJSONArray("gameAccounts") ?: JSONArray()
        val exists = findGameAccount(accounts, playerId) != null ||
            (0 until accounts.length()).any { normalize(accounts.optJSONObject(it)?.optString("normalizedIgn").orEmpty()) == normalize(ign) }
        return JSONObject().put("playerId", playerId).put("ign", ign).put("exists", exists)
    }

    @Synchronized
    fun restoreKorz(envelopeJson: String, backupPassword: String, typedPlayerId: String): Boolean {
        val payload = decryptKorz(envelopeJson, backupPassword)
        val account = payload.getJSONObject("gameAccount")
        val player = payload.getJSONObject("playerAccount")
        val playerId = account.getString("playerId")
        val ign = validIgn(account.getString("ign")) ?: return false
        val state = vault.read()
        val accounts = state.optJSONArray("gameAccounts") ?: JSONArray()
        val existing = findGameAccount(accounts, playerId) != null ||
            (0 until accounts.length()).any { normalize(accounts.optJSONObject(it)?.optString("normalizedIgn").orEmpty()) == normalize(ign) }
        if (existing && typedPlayerId.trim() != playerId) return false
        val players = state.optJSONArray("players") ?: JSONArray()
        if (!containsPlayer(players, normalize(playerId))) {
            players.put(JSONObject(player.toString()))
        }
        val keptAccounts = JSONArray()
        for (i in 0 until accounts.length()) {
            val old = accounts.optJSONObject(i) ?: continue
            if (normalize(old.optString("playerId")) != normalize(playerId) &&
                normalize(old.optString("normalizedIgn")) != normalize(ign)) keptAccounts.put(old)
        }
        keptAccounts.put(account)
        state.put("players", players).put("gameAccounts", keptAccounts)
        vault.write(state)
        return true
    }

    private fun decryptKorz(envelopeJson: String, backupPassword: String): JSONObject {
        require(backupPassword.length in MIN_BACKUP_PASSWORD_LENGTH..MAX_PASSWORD_LENGTH) {
            "Backup password must contain at least 12 characters."
        }
        val envelope = JSONObject(envelopeJson)
        require(envelope.optString("magic") == "KORZ" && envelope.optInt("version") == KORZ_VERSION) {
            "Unsupported .Korz archive."
        }
        require(envelope.optString("kdf") == "Argon2id" &&
            envelope.optInt("argonVersion") == 19 &&
            envelope.optInt("timeCost") == KORZ_TIME_COST &&
            envelope.optInt("memoryKiB") == KORZ_MEMORY_KIB &&
            envelope.optInt("parallelism") == KORZ_PARALLELISM &&
            envelope.optString("cipher") == "AES-256-GCM") {
            "The .Korz security parameters are not recognized."
        }
        val salt = Base64.decode(envelope.getString("salt"), Base64.NO_WRAP)
        val iv = Base64.decode(envelope.getString("iv"), Base64.NO_WRAP)
        val encrypted = Base64.decode(envelope.getString("data"), Base64.NO_WRAP)
        require(salt.size == KORZ_SALT_BYTES && iv.size == KORZ_IV_BYTES && encrypted.size >= 16) {
            "The .Korz archive is incomplete."
        }
        val keyBytes = passwordHasher.deriveKeyBytes(backupPassword, salt)
        val clear = try {
            val cipher = Cipher.getInstance("AES/GCM/NoPadding")
            cipher.init(Cipher.DECRYPT_MODE, SecretKeySpec(keyBytes, "AES"), GCMParameterSpec(128, iv))
            cipher.doFinal(encrypted)
        } catch (_: Exception) {
            throw IllegalArgumentException("Backup password is incorrect or the archive was altered.")
        } finally {
            Arrays.fill(keyBytes, 0)
            Arrays.fill(salt, 0)
            Arrays.fill(iv, 0)
            Arrays.fill(encrypted, 0)
        }
        return try {
            val payload = JSONObject(String(clear, StandardCharsets.UTF_8))
            require(payload.optString("format") == "MWP-KORZ" && payload.optInt("version") == KORZ_VERSION)
            val account = payload.getJSONObject("gameAccount")
            require(account.has("verifier") && account.has("playerId") && account.has("ign"))
            payload
        } finally {
            Arrays.fill(clear, 0)
        }
    }

    private fun validIgn(value: String): String? {
        val clean = Normalizer.normalize(value.trim(), Normalizer.Form.NFC)
        if (clean.isEmpty() || clean.codePointCount(0, clean.length) > 12) return null
        var offset = 0
        while (offset < clean.length) {
            val cp = clean.codePointAt(offset)
            val script = Character.UnicodeScript.of(cp)
            val type = Character.getType(cp)
            val isMark = type == Character.NON_SPACING_MARK.toInt() ||
                type == Character.COMBINING_SPACING_MARK.toInt() ||
                type == Character.ENCLOSING_MARK.toInt()
            if (!isMark && script !in ALLOWED_IGN_SCRIPTS) return null
            offset += Character.charCount(cp)
        }
        return clean
    }

    private fun developerAccounts(state: JSONObject): JSONArray {
        val accounts = state.optJSONArray("developers") ?: JSONArray()
        val legacy = state.optJSONObject("developer")
        if (legacy != null) {
            val legacyId = legacy.optString("normalizedId", normalize(legacy.optString("id", "")))
            if (legacyId.isNotEmpty() && findDeveloperAccount(accounts, legacyId) == null) {
                accounts.put(JSONObject(legacy.toString()).put("normalizedId", legacyId))
            }
            state.put("developers", accounts)
            state.remove("developer")
        }
        return accounts
    }

    private fun findDeveloperAccount(accounts: JSONArray, normalizedId: String): JSONObject? {
        for (index in 0 until accounts.length()) {
            val account = accounts.optJSONObject(index) ?: continue
            val accountId = account.optString("normalizedId", normalize(account.optString("id", "")))
            if (accountId == normalizedId) return account
        }
        return null
    }

    private fun storeRememberedCredentials(
        state: JSONObject,
        accountId: String,
        password: String,
        remember: Boolean
    ) {
        state.put("rememberedDeveloperId", if (remember) accountId else "")
        // This value exists only inside the AES-GCM vault protected by the Android Keystore key.
        state.put("rememberedDeveloperPassword", if (remember) password else "")
    }

    private fun findGameAccount(accounts: JSONArray, playerId: String): JSONObject? {
        for (i in 0 until accounts.length()) {
            val account = accounts.optJSONObject(i) ?: continue
            if (normalize(account.optString("playerId")) == normalize(playerId)) return account
        }
        return null
    }

    private fun findPlayer(players: JSONArray, playerId: String): JSONObject? {
        for (i in 0 until players.length()) {
            val player = players.optJSONObject(i) ?: continue
            if (normalize(player.optString("id")) == normalize(playerId)) return player
        }
        return null
    }

    private fun recordFailure(state: JSONObject, now: Long) {
        val attempts = state.optInt("failedAttempts", 0) + 1
        val delay = when {
            attempts >= 10 -> 5 * 60_000L
            attempts >= 8 -> 60_000L
            attempts >= 5 -> 5_000L
            else -> 0L
        }
        state.put("failedAttempts", attempts)
        state.put("blockedUntil", if (delay == 0L) 0L else now + delay)
    }

    private fun containsPlayer(players: JSONArray, normalizedId: String): Boolean {
        for (index in 0 until players.length()) {
            if (players.optJSONObject(index)?.optString("normalizedId") == normalizedId) return true
        }
        return false
    }

    private fun validAccountId(value: String): String? {
        val clean = value.trim()
        if (clean.length !in 3..64 || clean.any { it.isISOControl() || it == '/' || it == '\\' }) return null
        return clean
    }

    private fun normalize(value: String): String = value.lowercase(Locale.ROOT)

    private companion object {
        const val MIN_PASSWORD_LENGTH = 12
        const val MAX_PASSWORD_LENGTH = 128
        const val DEFAULT_DEVELOPER_ID = "Kōrzova"
        const val DEVELOPER_CREDENTIAL_VERSION = 2
        const val MIN_BACKUP_PASSWORD_LENGTH = 12
        const val KORZ_VERSION = 1
        const val KORZ_SALT_BYTES = 16
        const val KORZ_IV_BYTES = 12
        const val KORZ_TIME_COST = 3
        const val KORZ_MEMORY_KIB = 65_536
        const val KORZ_PARALLELISM = 4
        val ALLOWED_IGN_SCRIPTS = setOf(
            Character.UnicodeScript.LATIN,
            Character.UnicodeScript.HIRAGANA,
            Character.UnicodeScript.KATAKANA,
            Character.UnicodeScript.HAN,
            Character.UnicodeScript.HANGUL,
            Character.UnicodeScript.CYRILLIC
        )
    }
}
