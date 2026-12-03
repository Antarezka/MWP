package com.mwp.android.security

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject
import java.util.Locale

internal class OfflineAuthManager(context: Context) {
    private val vault = EncryptedLocalVault(context.noBackupFilesDir)
    private val passwordHasher = Argon2PasswordHasher()

    @Synchronized
    fun bootstrap(): JSONObject {
        val state = vault.read()
        return JSONObject().put(
            "rememberedDeveloperId",
            state.optString("rememberedDeveloperId", "")
        )
    }

    @Synchronized
    fun register(role: String, accountId: String, password: String, remember: Boolean): Boolean {
        val cleanId = validAccountId(accountId) ?: return false
        val normalized = normalize(cleanId)
        val state = vault.read()

        return when (role) {
            "developer" -> {
                if (state.optJSONObject("developer") != null) return false
                if (password.length !in MIN_PASSWORD_LENGTH..MAX_PASSWORD_LENGTH) return false

                val verifier = passwordHasher.createVerifier(password)
                state.put(
                    "developer",
                    JSONObject()
                        .put("id", cleanId)
                        .put("normalizedId", normalized)
                        .put("verifier", verifier)
                )
                state.put("rememberedDeveloperId", if (remember) cleanId else "")
                state.put("failedAttempts", 0)
                state.put("blockedUntil", 0L)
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
    fun authenticate(
        role: String,
        accountId: String,
        password: String,
        remember: Boolean
    ): Boolean {
        val cleanId = validAccountId(accountId) ?: return false
        if (password.length > MAX_PASSWORD_LENGTH) return false
        val normalized = normalize(cleanId)
        val state = vault.read()

        if (role == "player") {
            val players = state.optJSONArray("players") ?: JSONArray()
            return containsPlayer(players, normalized)
        }
        if (role != "developer") return false

        val now = System.currentTimeMillis()
        if (now < state.optLong("blockedUntil", 0L)) return false

        val developer = state.optJSONObject("developer")
        val matchesId = developer?.optString("normalizedId", "") == normalized
        val encodedVerifier = developer?.optString("verifier", "").orEmpty()
        val matchesPassword = if (matchesId && encodedVerifier.isNotEmpty()) {
            passwordHasher.verify(password, encodedVerifier)
        } else {
            false
        }

        if (!matchesId || !matchesPassword) {
            recordFailure(state, now)
            vault.write(state)
            return false
        }

        state.put("failedAttempts", 0)
        state.put("blockedUntil", 0L)
        state.put("rememberedDeveloperId", if (remember) cleanId else "")
        vault.write(state)
        return true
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
            if (players.optJSONObject(index)?.optString("normalizedId") == normalizedId) {
                return true
            }
        }
        return false
    }

    private fun validAccountId(value: String): String? {
        val clean = value.trim()
        if (clean.length !in 3..64) return null
        if (clean.any { it.isISOControl() || it == '/' || it == '\\' }) return null
        return clean
    }

    private fun normalize(value: String): String = value.lowercase(Locale.ROOT)

    private companion object {
        const val MIN_PASSWORD_LENGTH = 12
        const val MAX_PASSWORD_LENGTH = 128
    }
}
