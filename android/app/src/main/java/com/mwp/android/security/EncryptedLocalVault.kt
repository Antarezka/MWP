package com.mwp.android.security

import android.util.AtomicFile
import java.io.File
import java.nio.ByteBuffer
import java.security.GeneralSecurityException
import java.util.Arrays
import javax.crypto.Cipher
import javax.crypto.SecretKey
import org.json.JSONArray
import org.json.JSONObject

internal class EncryptedLocalVault(noBackupDirectory: File) {
    private val file = AtomicFile(File(noBackupDirectory, FILE_NAME))
    private val keys = HardwareKeyVault()

    @Synchronized
    fun read(): JSONObject {
        val exists = file.baseFile.exists() || File(file.baseFile.path + ".bak").exists()
        if (!exists) {
            if (keys.hasKey()) {
                throw GeneralSecurityException("Vault file is missing while its key still exists")
            }
            return emptyState()
        }

        val key = keys.keyForVault(vaultAlreadyExists = true)
        val packed = file.openRead().use { it.readBytes() }
        if (packed.size < MAGIC.size + IV_BYTES + MIN_CIPHERTEXT_BYTES) {
            throw GeneralSecurityException("Encrypted vault is incomplete")
        }

        val input = ByteBuffer.wrap(packed)
        val magic = ByteArray(MAGIC.size).also { input.get(it) }
        if (!magic.contentEquals(MAGIC)) {
            throw GeneralSecurityException("Encrypted vault format is not recognized")
        }

        val iv = ByteArray(IV_BYTES).also { input.get(it) }
        val ciphertext = ByteArray(input.remaining()).also { input.get(it) }
        val cleartext = try {
            val cipher = Cipher.getInstance(TRANSFORMATION)
            cipher.init(Cipher.DECRYPT_MODE, key, javax.crypto.spec.GCMParameterSpec(TAG_BITS, iv))
            cipher.doFinal(ciphertext)
        } finally {
            Arrays.fill(ciphertext, 0)
            Arrays.fill(packed, 0)
        }

        return try {
            JSONObject(String(cleartext, Charsets.UTF_8))
        } finally {
            Arrays.fill(cleartext, 0)
        }
    }

    @Synchronized
    fun write(state: JSONObject) {
        val exists = file.baseFile.exists() || File(file.baseFile.path + ".bak").exists()
        val key = keys.keyForVault(vaultAlreadyExists = exists)
        val cleartext = state.toString().toByteArray(Charsets.UTF_8)

        try {
            val cipher = Cipher.getInstance(TRANSFORMATION)
            cipher.init(Cipher.ENCRYPT_MODE, key)
            val iv = cipher.iv
            if (iv == null || iv.size != IV_BYTES) {
                throw GeneralSecurityException("Unexpected AES-GCM nonce size")
            }

            val ciphertext = cipher.doFinal(cleartext)
            try {
                val packed = ByteBuffer.allocate(MAGIC.size + iv.size + ciphertext.size)
                    .put(MAGIC)
                    .put(iv)
                    .put(ciphertext)
                    .array()

                var stream: java.io.FileOutputStream? = null
                try {
                    stream = file.startWrite()
                    stream.write(packed)
                    file.finishWrite(stream)
                } catch (error: Exception) {
                    if (stream != null) file.failWrite(stream)
                    throw error
                } finally {
                    Arrays.fill(packed, 0)
                }
            } finally {
                Arrays.fill(ciphertext, 0)
            }
        } finally {
            Arrays.fill(cleartext, 0)
        }
    }

    private fun emptyState(): JSONObject = JSONObject()
        .put("schema", 1)
        .put("developer", JSONObject.NULL)
        .put("players", JSONArray())
        .put("rememberedDeveloperId", "")
        .put("rememberedDeveloperPassword", "")
        .put("developers", JSONArray())
        .put("failedAttempts", 0)
        .put("blockedUntil", 0L)

    private companion object {
        const val FILE_NAME = "mwp-local-vault.bin"
        const val TRANSFORMATION = "AES/GCM/NoPadding"
        const val IV_BYTES = 12
        const val TAG_BITS = 128
        const val MIN_CIPHERTEXT_BYTES = 16
        val MAGIC = byteArrayOf(0x4D, 0x57, 0x50, 0x31)
    }
}
