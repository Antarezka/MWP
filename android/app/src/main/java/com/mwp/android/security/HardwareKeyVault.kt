package com.mwp.android.security

import android.os.Build
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyInfo
import android.security.keystore.KeyProperties
import java.security.GeneralSecurityException
import java.security.KeyStore
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.SecretKeyFactory

internal class HardwareKeyVault {
    fun keyForVault(vaultAlreadyExists: Boolean): SecretKey {
        val store = androidKeyStore()
        val existing = store.getKey(KEY_ALIAS, null) as? SecretKey

        if (existing != null) return requireHardwareBacked(existing)
        if (vaultAlreadyExists) {
            throw GeneralSecurityException("Encrypted vault key is missing")
        }

        val generated = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            try {
                generateKey(useStrongBox = true)
            } catch (_: Exception) {
                deleteAlias()
                generateKey(useStrongBox = false)
            }
        } else {
            generateKey(useStrongBox = false)
        }

        return try {
            requireHardwareBacked(generated)
        } catch (error: Exception) {
            deleteAlias()
            throw error
        }
    }

    fun hasKey(): Boolean = androidKeyStore().containsAlias(KEY_ALIAS)

    private fun requireHardwareBacked(key: SecretKey): SecretKey {
        val factory = SecretKeyFactory.getInstance(key.algorithm, ANDROID_KEYSTORE)
        val info = factory.getKeySpec(key, KeyInfo::class.java) as KeyInfo

        val secureHardware = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            info.securityLevel == KeyProperties.SECURITY_LEVEL_TRUSTED_ENVIRONMENT ||
                info.securityLevel == KeyProperties.SECURITY_LEVEL_STRONGBOX
        } else {
            info.isInsideSecureHardware
        }

        if (!secureHardware) {
            throw GeneralSecurityException("Hardware-backed Android Keystore is unavailable")
        }
        return key
    }

    private fun generateKey(useStrongBox: Boolean): SecretKey {
        val generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, ANDROID_KEYSTORE)
        val spec = KeyGenParameterSpec.Builder(
            KEY_ALIAS,
            KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT
        )
            .setKeySize(256)
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
            .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
            .setRandomizedEncryptionRequired(true)

        if (useStrongBox && Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            spec.setIsStrongBoxBacked(true)
        }

        generator.init(spec.build())
        return generator.generateKey()
    }

    private fun androidKeyStore(): KeyStore =
        KeyStore.getInstance(ANDROID_KEYSTORE).apply { load(null) }

    private fun deleteAlias() {
        androidKeyStore().deleteEntry(KEY_ALIAS)
    }

    private companion object {
        const val ANDROID_KEYSTORE = "AndroidKeyStore"
        const val KEY_ALIAS = "mwp.install.v1.vault"
    }
}
