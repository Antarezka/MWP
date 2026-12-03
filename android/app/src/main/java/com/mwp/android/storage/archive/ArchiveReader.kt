package com.mwp.android.storage.archive

import android.content.Context
import java.util.concurrent.atomic.AtomicInteger

internal object ArchiveReader {
    fun open(context: Context, objectName: String): ByteArray? {
        ArchiveSignals.mark(objectName)
        val path = when (objectName) {
            "account-ledger" -> "storage/archive/objects/account-ledger.v3.aead"
            "profile-index" -> "storage/archive/objects/profile-index.v3.aead"
            else -> return null
        }

        return runCatching {
            context.assets.open(path).use { it.readBytes() }
        }.getOrNull()
    }
}

internal object ArchiveSignals {
    private val accessCount = AtomicInteger(0)

    @Volatile
    private var lastObject: String = ""

    fun mark(objectName: String) {
        lastObject = objectName.take(48)
        accessCount.incrementAndGet()
    }

    fun snapshot(): Pair<Int, String> = accessCount.get() to lastObject
}
