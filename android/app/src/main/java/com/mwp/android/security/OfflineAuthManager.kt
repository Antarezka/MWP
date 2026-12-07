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
        if (state.optInt("developerCredentialVersion", 0) < DEVELOPER_CREDENTIAL_VERSION) {
            state.put(
                "developer",
                JSONObject()
                    .put("id", DEVELOPER_ID)
                    .put("normalizedId", normalize(DEVELOPER_ID))
                    .put("verifier", DEVELOPER_VERIFIER)
            )
            state.put("developerCredentialVersion", DEVELOPER_CREDENTIAL_VERSION)
            state.put("rememberedDeveloperId", "")
            state.remove("rememberedDeveloperPassword")
            state.put("failedAttempts", 0).put("blockedUntil", 0L)
            vault.write(state)
        }
        return JSONObject()
            .put("rememberedDeveloperId", state.optString("rememberedDeveloperId", ""))
            .put("rememberedDeveloperPassword", state.optString("rememberedDeveloperPassword", ""))
    }

    @Synchronized
    fun register(role: String, accountId: String, password: String, remember: Boolean): Boolean {
        val cleanId = validAccountId(accountId) ?: return false
        val normalized = normalize(cleanId)
        val state = vault.read()
        return when (role) {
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
        val cleanId = validAccountId(accountId) ?: return false
        if (password.length > MAX_PASSWORD_LENGTH) return false
        val normalized = normalize(cleanId)
        val state = vault.read()
        if (role == "player") return containsPlayer(state.optJSONArray("players") ?: JSONArray(), normalized)
        if (role != "developer") return false
        val now = System.currentTimeMillis()
        if (now < state.optLong("blockedUntil", 0L)) return false
        val developer = state.optJSONObject("developer")
        val matchesId = developer?.optString("normalizedId", "") == normalized
        val encodedVerifier = developer?.optString("verifier", "").orEmpty()
        val matchesPassword = matchesId && encodedVerifier.isNotEmpty() && passwordHasher.verify(password, encodedVerifier)
        if (!matchesPassword) {
            recordFailure(state, now)
            vault.write(state)
            return false
        }
        state.put("failedAttempts", 0).put("blockedUntil", 0L)
        state.put("rememberedDeveloperId", if (remember) cleanId else "")
        state.put("rememberedDeveloperPassword", if (remember) password else "")
        vault.write(state)
        return true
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
    fun createGameAccount(playerId: String, value: String, passcode: String, allowDeveloperLink: Boolean = false): Boolean {
        val cleanId = validAccountId(playerId) ?: return false
        val ign = validIgn(value) ?: return false
        if (passcode.length != 18) return false
        val state = vault.read()
        val players = state.optJSONArray("players") ?: JSONArray()
        val linkId = normalize(cleanId)
        if (!containsPlayer(players, linkId) && !(allowDeveloperLink && isDeveloperId(state, linkId))) return false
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
    fun rememberGameCredentials(playerId: String, passcode: String, remember: Boolean): Boolean {
        val cleanId = validAccountId(playerId) ?: return false
        val state = vault.read()
        val account = findGameAccount(state.optJSONArray("gameAccounts") ?: JSONArray(), cleanId) ?: return false
        if (remember) {
            if (passcode.length != 18 || !passwordHasher.verify(passcode, account.optString("verifier"))) return false
            state.put("rememberedGamePlayerId", cleanId)
            state.put("rememberedGamePasscode", passcode)
        } else {
            state.remove("rememberedGamePlayerId")
            state.remove("rememberedGamePasscode")
        }
        vault.write(state)
        return true
    }

    @Synchronized
    fun rememberedGameCredentials(playerId: String): JSONObject {
        val cleanId = validAccountId(playerId) ?: return JSONObject().put("remembered", false)
        val state = vault.read()
        val rememberedId = state.optString("rememberedGamePlayerId", "")
        val passcode = state.optString("rememberedGamePasscode", "")
        val matches = rememberedId.equals(cleanId, ignoreCase = true) && passcode.length == 18
        return JSONObject().put("remembered", matches)
            .put("playerId", if (matches) rememberedId else "")
            .put("passcode", if (matches) passcode else "")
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

    /** Developer Database view: public identity fields only, never verifiers, passcodes or save data. */
    @Synchronized
    fun listGameProfiles(): JSONArray {
        val state = vault.read()
        val accounts = state.optJSONArray("gameAccounts") ?: JSONArray()
        val list = JSONArray()
        for (i in 0 until accounts.length()) {
            val account = accounts.optJSONObject(i) ?: continue
            val playerId = account.optString("playerId")
            list.put(
                JSONObject()
                    .put("playerId", playerId)
                    .put("ign", account.optString("ign"))
                    .put("createdAt", account.optLong("createdAt"))
                    .put("developer", isDeveloperId(state, normalize(playerId)))
            )
        }
        return list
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

    private fun isDeveloperId(state: JSONObject, normalizedId: String): Boolean =
        state.optJSONObject("developer")?.optString("normalizedId") == normalizedId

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
        const val DEVELOPER_CREDENTIAL_VERSION = 3
        const val DEVELOPER_ID = "Kōrzova"
        const val DEVELOPER_VERIFIER = "\$argon2id\$v=19\$m=65536,t=3,p=4\$pQmzEXYzznHKAeCxm7Dtog\$j8nuFGpB0ZyISp5HIgyx5SllW5eORW1rFtkxuXUpzV4"
        const val MIN_PASSWORD_LENGTH = 12
        const val MAX_PASSWORD_LENGTH = 128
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
