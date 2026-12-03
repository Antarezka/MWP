package com.mwp.android.security

import com.lambdapioneer.argon2kt.Argon2Kt
import com.lambdapioneer.argon2kt.Argon2Mode
import com.lambdapioneer.argon2kt.Argon2Version
import java.security.SecureRandom
import java.nio.ByteBuffer
import java.util.Arrays

internal class Argon2PasswordHasher {
    fun createVerifier(password: String): String {
        val passwordBytes = password.toByteArray(Charsets.UTF_8)
        val salt = ByteArray(SALT_BYTES).also { SecureRandom().nextBytes(it) }

        return try {
            val result = Argon2Kt().hash(
                mode = Argon2Mode.ARGON2_ID,
                password = passwordBytes,
                salt = salt,
                tCostInIterations = ITERATIONS,
                mCostInKibibyte = MEMORY_KIB,
                parallelism = LANES,
                hashLengthInBytes = OUTPUT_BYTES,
                version = Argon2Version.V13
            )
            try {
                result.encodedOutputAsString()
            } finally {
                wipeDirectBuffer(result.rawHash)
                wipeDirectBuffer(result.encodedOutput)
            }
        } finally {
            Arrays.fill(passwordBytes, 0)
            Arrays.fill(salt, 0)
        }
    }

    fun deriveKeyBytes(password: String, saltInput: ByteArray): ByteArray {
        require(saltInput.size >= 16) { "Argon2id salt must contain at least 16 bytes" }
        val passwordBytes = password.toByteArray(Charsets.UTF_8)
        val salt = saltInput.copyOf()
        return try {
            val result = Argon2Kt().hash(
                mode = Argon2Mode.ARGON2_ID,
                password = passwordBytes,
                salt = salt,
                tCostInIterations = ITERATIONS,
                mCostInKibibyte = MEMORY_KIB,
                parallelism = LANES,
                hashLengthInBytes = OUTPUT_BYTES,
                version = Argon2Version.V13
            )
            try {
                val view = result.rawHash.duplicate()
                view.position(0)
                ByteArray(view.remaining()).also { view.get(it) }
            } finally {
                wipeDirectBuffer(result.rawHash)
                wipeDirectBuffer(result.encodedOutput)
            }
        } finally {
            Arrays.fill(passwordBytes, 0)
            Arrays.fill(salt, 0)
        }
    }

    fun verify(password: String, encodedVerifier: String): Boolean {
        val passwordBytes = password.toByteArray(Charsets.UTF_8)
        return try {
            Argon2Kt().verify(
                mode = Argon2Mode.ARGON2_ID,
                encoded = encodedVerifier,
                password = passwordBytes
            )
        } finally {
            Arrays.fill(passwordBytes, 0)
        }
    }

    private fun wipeDirectBuffer(buffer: ByteBuffer) {
        if (!buffer.isDirect) return
        val view = buffer.duplicate()
        view.clear()
        while (view.hasRemaining()) view.put(0.toByte())
    }

    private companion object {
        const val SALT_BYTES = 16
        const val OUTPUT_BYTES = 32
        const val MEMORY_KIB = 65_536
        const val ITERATIONS = 3
        const val LANES = 4
    }
}
