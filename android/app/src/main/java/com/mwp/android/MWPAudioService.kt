package com.mwp.android

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.media.AudioAttributes
import android.media.AudioFocusRequest
import android.media.AudioManager
import android.media.MediaMetadata
import android.media.MediaPlayer
import android.media.SoundPool
import android.media.session.MediaSession
import android.media.session.PlaybackState
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.os.SystemClock
import org.json.JSONArray
import java.io.File
import java.security.MessageDigest
import java.util.concurrent.Executors
import kotlin.math.max
import kotlin.math.min

/**
 * Owns MWP's ordinary Android media playback independently from the WebView.
 * This intentionally uses Android MediaPlayer/SoundPool, not CRIWare.
 */
class MWPAudioService : Service() {
    private data class Track(val title: String, val assetPath: String)

    private val handler = Handler(Looper.getMainLooper())
    private val io = Executors.newSingleThreadExecutor()
    private val prefs by lazy { getSharedPreferences("mwp_audio_runtime", Context.MODE_PRIVATE) }
    private val tracks = mutableListOf<Track>()
    private val pendingSfx = mutableListOf<String>()
    private val sampleIds = mutableMapOf<String, Int>()
    private var soundPool: SoundPool? = null
    private var player: MediaPlayer? = null
    private var mediaSession: MediaSession? = null
    private var audioManager: AudioManager? = null
    private var focusRequest: AudioFocusRequest? = null
    private var focusHeld = false
    private var resumeAfterFocusLoss = false
    private var ducked = false
    private var selectedIndex = 0
    private var currentTitle = ""
    private var musicVolume = 0.68f
    private var sfxVolume = 0.76f
    private var playerGain = 0f
    private var crackleStream = 0
    private var crackleRequested = false
    private var isPlaying = false
    private var isPreparing = false
    private var playerPrepared = false
    private var foregroundActive = false
    private var generation = 0
    private var fadeTask: Runnable? = null
    private var progressTask: Runnable? = null

    private val focusListener = AudioManager.OnAudioFocusChangeListener { change ->
        when (change) {
            AudioManager.AUDIOFOCUS_LOSS_TRANSIENT -> {
                resumeAfterFocusLoss = isPlaying
                pauseForInterruption()
            }
            AudioManager.AUDIOFOCUS_LOSS -> {
                resumeAfterFocusLoss = false
                pauseForInterruption()
                abandonAudioFocus()
            }
            AudioManager.AUDIOFOCUS_LOSS_TRANSIENT_CAN_DUCK -> {
                ducked = true
                applyPlayerGain(musicVolume * 0.25f)
            }
            AudioManager.AUDIOFOCUS_GAIN -> {
                ducked = false
                if (resumeAfterFocusLoss) {
                    resumeAfterFocusLoss = false
                    resumePlayback()
                } else if (isPlaying) {
                    applyPlayerGain(musicVolume)
                }
            }
        }
    }

    override fun onCreate() {
        super.onCreate()
        activeService = this
        audioManager = getSystemService(AUDIO_SERVICE) as AudioManager
        createNotificationChannel()
        createSoundPool()
        createMediaSession()
        preloadSfx()
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        when (intent?.action) {
            ACTION_PLAY -> {
                parsePlaylist(intent.getStringExtra(EXTRA_PLAYLIST))
                selectedIndex = intent.getIntExtra(EXTRA_INDEX, selectedIndex).coerceAtLeast(0)
                musicVolume = percent(intent.getIntExtra(EXTRA_MUSIC_VOLUME, (musicVolume * 100).toInt()))
                sfxVolume = percent(intent.getIntExtra(EXTRA_SFX_VOLUME, (sfxVolume * 100).toInt()))
                selectedIndex = if (tracks.isEmpty()) 0 else selectedIndex % tracks.size
                persistState(playing = true)
                startForegroundNow()
                requestAudioFocus()
                playTrack(selectedIndex, intent.getIntExtra(EXTRA_FADE_MS, 700))
            }
            ACTION_PAUSE -> pausePlayback(intent.getIntExtra(EXTRA_FADE_MS, 360), releaseFocus = true)
            ACTION_SELECT -> {
                val next = intent.getIntExtra(EXTRA_INDEX, selectedIndex)
                selectTrack(next)
            }
            ACTION_NEXT -> {
                if (tracks.isNotEmpty()) {
                    requestAudioFocus()
                    playTrack((selectedIndex + 1) % tracks.size, 420)
                }
            }
            ACTION_PREVIOUS -> {
                if (tracks.isNotEmpty()) {
                    requestAudioFocus()
                    playTrack((selectedIndex - 1 + tracks.size) % tracks.size, 420)
                }
            }
            ACTION_VOLUMES -> {
                musicVolume = percent(intent.getIntExtra(EXTRA_MUSIC_VOLUME, (musicVolume * 100).toInt()))
                sfxVolume = percent(intent.getIntExtra(EXTRA_SFX_VOLUME, (sfxVolume * 100).toInt()))
                prefs.edit().putInt(KEY_MUSIC_VOLUME, (musicVolume * 100).toInt())
                    .putInt(KEY_SFX_VOLUME, (sfxVolume * 100).toInt()).apply()
                if (isPlaying && !ducked) fadePlayerTo(musicVolume, 90)
                updateCrackleVolume()
                publishState()
            }
            ACTION_SFX -> {
                playOneShot(intent.getStringExtra(EXTRA_SFX).orEmpty())
                stopIdleServiceSoon()
            }
            ACTION_SNAPSHOT -> publishState()
            null -> restoreAfterStickyRestart()
            else -> Unit
        }
        return if (foregroundActive) START_STICKY else START_NOT_STICKY
    }

    private fun restoreAfterStickyRestart() {
        musicVolume = percent(prefs.getInt(KEY_MUSIC_VOLUME, 68))
        sfxVolume = percent(prefs.getInt(KEY_SFX_VOLUME, 76))
        parsePlaylist(prefs.getString(KEY_PLAYLIST, "[]"))
        selectedIndex = prefs.getInt(KEY_INDEX, 0).coerceAtLeast(0)
        if (prefs.getBoolean(KEY_WAS_PLAYING, false) && tracks.isNotEmpty()) {
            startForegroundNow()
            requestAudioFocus()
            playTrack(selectedIndex, 500)
        } else {
            stopSelf()
        }
    }

    private fun parsePlaylist(raw: String?) {
        if (raw.isNullOrBlank()) return
        try {
            val json = JSONArray(raw)
            val parsed = mutableListOf<Track>()
            for (i in 0 until min(json.length(), 24)) {
                val item = json.optJSONObject(i) ?: continue
                val title = item.optString("title").take(100).ifBlank { "MWP Record" }
                val path = item.optString("src").trim()
                val extension = path.substringAfterLast('.', "").lowercase()
                if (!path.startsWith("audio/bgm/") || path.contains("..") || path.contains('\\') ||
                    extension !in setOf("mp3", "ogg", "opus", "m4a") || path.contains(':')) continue
                parsed.add(Track(title, path))
            }
            if (parsed.isNotEmpty()) {
                tracks.clear()
                tracks.addAll(parsed)
                prefs.edit().putString(KEY_PLAYLIST, JSONArray(raw).toString()).apply()
            }
        } catch (_: Exception) {
            // Invalid playlist input is ignored; only packaged asset paths are accepted.
        }
    }

    private fun createSoundPool() {
        val attributes = AudioAttributes.Builder()
            .setUsage(AudioAttributes.USAGE_GAME)
            .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
            .build()
        soundPool = SoundPool.Builder().setMaxStreams(8).setAudioAttributes(attributes).build().also { pool ->
            pool.setOnLoadCompleteListener { _, sampleId, status ->
                if (status != 0) return@setOnLoadCompleteListener
                val name = sampleIds.entries.firstOrNull { it.value == sampleId }?.key ?: return@setOnLoadCompleteListener
                if (name == "crackle" && crackleRequested && isPlaying) startCrackle()
                if (pendingSfx.remove(name)) playOneShot(name)
            }
        }
    }

    private fun preloadSfx() {
        val assets = mapOf(
            "needle" to "audio/sfx/needle-drop.mp3",
            "placement" to "audio/sfx/record-placement.mp3",
            "crackle" to "audio/sfx/vinyl-surface-noise.ogg"
        )
        for ((name, path) in assets) {
            io.execute {
                val file = cacheAsset(path) ?: return@execute
                handler.post {
                    val id = soundPool?.load(file.absolutePath, 1) ?: 0
                    if (id > 0) sampleIds[name] = id
                }
            }
        }
    }

    private fun cacheAsset(path: String): File? {
        return try {
            val digest = MessageDigest.getInstance("SHA-256")
                .digest(path.toByteArray(Charsets.UTF_8))
                .joinToString("") { "%02x".format(it) }
            val target = File(cacheDir, "mwp-audio-$digest")
            if (!target.isFile || target.length() == 0L) {
                assets.open(path).use { input ->
                    target.outputStream().use { output -> input.copyTo(output) }
                }
            }
            target
        } catch (_: Exception) {
            null
        }
    }

    private fun playOneShot(name: String) {
        if (sfxVolume <= 0f || name !in setOf("needle", "placement")) return
        val sample = sampleIds[name]
        if (sample == null) {
            if (name !in pendingSfx) pendingSfx.add(name)
            return
        }
        soundPool?.play(sample, sfxVolume, sfxVolume, 2, 0, 1f)
    }

    private fun startCrackle() {
        crackleRequested = true
        if (crackleStream != 0 || sfxVolume <= 0f) return
        val sample = sampleIds["crackle"] ?: return
        val gain = sfxVolume * 0.16f
        crackleStream = soundPool?.play(sample, gain, gain, 1, -1, 1f) ?: 0
    }

    private fun stopCrackle() {
        crackleRequested = false
        if (crackleStream != 0) soundPool?.stop(crackleStream)
        crackleStream = 0
    }

    private fun updateCrackleVolume() {
        if (crackleStream != 0) {
            val gain = sfxVolume * 0.16f
            soundPool?.setVolume(crackleStream, gain, gain)
        } else if (isPlaying && sfxVolume > 0f) {
            startCrackle()
        } else if (sfxVolume <= 0f) {
            stopCrackle()
        }
    }

    private fun playTrack(index: Int, fadeInMs: Int) {
        if (tracks.isEmpty()) return
        selectedIndex = ((index % tracks.size) + tracks.size) % tracks.size
        val track = tracks[selectedIndex]
        currentTitle = track.title
        generation += 1
        val token = generation
        cancelFade()
        stopCrackle()
        releasePlayer()
        isPlaying = false
        isPreparing = true
        playerPrepared = false
        persistState(playing = true)
        publishState()
        io.execute {
            val file = cacheAsset(track.assetPath)
            handler.post {
                if (token != generation) return@post
                if (file == null) {
                    isPreparing = false
                    persistState(playing = false)
                    publishState(error = "The selected packaged BGM could not be opened.")
                    return@post
                }
                try {
                    val next = MediaPlayer()
                    player = next
                    next.setAudioAttributes(
                        AudioAttributes.Builder()
                            .setUsage(AudioAttributes.USAGE_MEDIA)
                            .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC)
                            .build()
                    )
                    next.setDataSource(file.absolutePath)
                    next.setOnPreparedListener { prepared ->
                        if (token != generation) {
                            prepared.release()
                            return@setOnPreparedListener
                        }
                        playerPrepared = true
                        isPreparing = false
                        requestAudioFocus()
                        try {
                            prepared.setVolume(0f, 0f)
                            prepared.start()
                            isPlaying = true
                            persistState(playing = true)
                            startCrackle()
                            if (fadeInMs > 0) fadePlayerTo(if (ducked) musicVolume * 0.25f else musicVolume, fadeInMs)
                            else applyPlayerGain(if (ducked) musicVolume * 0.25f else musicVolume)
                            publishState()
                            scheduleProgressUpdates()
                        } catch (_: Exception) {
                            isPlaying = false
                            publishState(error = "The selected BGM could not start.")
                        }
                    }
                    next.setOnCompletionListener {
                        if (token == generation && tracks.isNotEmpty()) {
                            // MWP keeps its existing three-track playlist order and wraps to track one.
                            playTrack((selectedIndex + 1) % tracks.size, 420)
                        }
                    }
                    next.setOnErrorListener { _, _, _ ->
                        if (token == generation) {
                            isPreparing = false
                            isPlaying = false
                            playerPrepared = false
                            stopCrackle()
                            persistState(playing = false)
                            publishState(error = "This BGM file could not be decoded.")
                        }
                        true
                    }
                    next.prepareAsync()
                } catch (_: Exception) {
                    releasePlayer()
                    isPreparing = false
                    isPlaying = false
                    persistState(playing = false)
                    publishState(error = "The selected BGM could not be prepared.")
                }
            }
        }
    }

    private fun selectTrack(index: Int) {
        if (tracks.isEmpty()) {
            if (!foregroundActive) stopSelf()
            return
        }
        selectedIndex = ((index % tracks.size) + tracks.size) % tracks.size
        currentTitle = tracks[selectedIndex].title
        persistState(playing = false)
        if (isPlaying) {
            fadePlayerTo(0f, 260) {
                generation += 1
                try { player?.pause(); player?.seekTo(0) } catch (_: Exception) {}
                applyPlayerGain(musicVolume)
                isPlaying = false
                isPreparing = false
                stopCrackle()
                abandonAudioFocus()
                publishState()
            }
        } else {
            generation += 1
            cancelFade()
            releasePlayer()
            isPreparing = false
            playerPrepared = false
            stopCrackle()
            publishState()
        }
    }

    private fun pausePlayback(durationMs: Int, releaseFocus: Boolean) {
        persistState(playing = false)
        if (!isPlaying && !isPreparing) {
            stopCrackle()
            if (releaseFocus) abandonAudioFocus()
            publishState()
            return
        }
        if (isPreparing) {
            generation += 1
            releasePlayer()
            isPreparing = false
            isPlaying = false
            stopCrackle()
            if (releaseFocus) abandonAudioFocus()
            publishState()
            return
        }
        fadePlayerTo(0f, durationMs.coerceIn(0, 1500)) {
            try { player?.pause() } catch (_: Exception) {}
            applyPlayerGain(musicVolume)
            isPlaying = false
            stopCrackle()
            if (releaseFocus) abandonAudioFocus()
            publishState()
        }
    }

    private fun pauseForInterruption() {
        pausePlayback(180, releaseFocus = false)
    }

    private fun resumePlayback() {
        if (tracks.isEmpty()) return
        if (!playerPrepared || player == null) {
            requestAudioFocus()
            playTrack(selectedIndex, 360)
            return
        }
        requestAudioFocus()
        try {
            player?.setVolume(0f, 0f)
            player?.start()
            isPlaying = true
            persistState(playing = true)
            startCrackle()
            fadePlayerTo(if (ducked) musicVolume * 0.25f else musicVolume, 260)
            publishState()
            scheduleProgressUpdates()
        } catch (_: Exception) {
            playTrack(selectedIndex, 360)
        }
    }

    private fun fadePlayerTo(target: Float, durationMs: Int, onComplete: (() -> Unit)? = null) {
        cancelFade()
        val active = player
        if (active == null || durationMs <= 0) {
            applyPlayerGain(target)
            onComplete?.invoke()
            return
        }
        val start = playerGain
        val end = target.coerceIn(0f, 1f)
        val startedAt = SystemClock.uptimeMillis()
        lateinit var task: Runnable
        task = Runnable {
            if (player !== active) {
                fadeTask = null
                return@Runnable
            }
            val fraction = min(1f, (SystemClock.uptimeMillis() - startedAt).toFloat() / durationMs.toFloat())
            applyPlayerGain(start + (end - start) * fraction)
            if (fraction < 1f) {
                handler.postDelayed(task, 24L)
            } else {
                fadeTask = null
                onComplete?.invoke()
            }
        }
        fadeTask = task
        handler.post(task)
    }

    private fun cancelFade() {
        fadeTask?.let(handler::removeCallbacks)
        fadeTask = null
    }

    private fun applyPlayerGain(value: Float) {
        playerGain = value.coerceIn(0f, 1f)
        try { player?.setVolume(playerGain, playerGain) } catch (_: Exception) {}
    }

    private fun releasePlayer() {
        try { player?.setOnPreparedListener(null); player?.setOnCompletionListener(null); player?.setOnErrorListener(null); player?.release() } catch (_: Exception) {}
        player = null
        playerPrepared = false
        playerGain = 0f
    }

    private fun requestAudioFocus() {
        if (focusHeld) return
        val manager = audioManager ?: return
        if (Build.VERSION.SDK_INT >= 26) {
            val attributes = AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_MEDIA)
                .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC)
                .build()
            val request = AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN)
                .setAudioAttributes(attributes)
                .setWillPauseWhenDucked(true)
                .setOnAudioFocusChangeListener(focusListener, handler)
                .build()
            focusRequest = request
            focusHeld = manager.requestAudioFocus(request) == AudioManager.AUDIOFOCUS_REQUEST_GRANTED
        } else {
            @Suppress("DEPRECATION")
            focusHeld = manager.requestAudioFocus(focusListener, AudioManager.STREAM_MUSIC, AudioManager.AUDIOFOCUS_GAIN) == AudioManager.AUDIOFOCUS_REQUEST_GRANTED
        }
    }

    private fun abandonAudioFocus() {
        val manager = audioManager ?: return
        if (Build.VERSION.SDK_INT >= 26) {
            focusRequest?.let(manager::abandonAudioFocusRequest)
            focusRequest = null
        } else if (focusHeld) {
            @Suppress("DEPRECATION")
            manager.abandonAudioFocus(focusListener)
        }
        focusHeld = false
        ducked = false
    }

    private fun createMediaSession() {
        mediaSession = MediaSession(this, "MWP Audio Player").apply {
            setFlags(MediaSession.FLAG_HANDLES_MEDIA_BUTTONS or MediaSession.FLAG_HANDLES_TRANSPORT_CONTROLS)
            setCallback(object : MediaSession.Callback() {
                override fun onPlay() = resumePlayback()
                override fun onPause() = pausePlayback(360, releaseFocus = true)
                override fun onSkipToNext() {
                    if (tracks.isNotEmpty()) playTrack((selectedIndex + 1) % tracks.size, 420)
                }
                override fun onSkipToPrevious() {
                    if (tracks.isNotEmpty()) playTrack((selectedIndex - 1 + tracks.size) % tracks.size, 420)
                }
            })
            val launch = Intent(this@MWPAudioService, MainActivity::class.java)
                .addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP)
            val content = PendingIntent.getActivity(
                this@MWPAudioService, NOTIFICATION_ID, launch,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
            setSessionActivity(content)
        }
    }

    private fun createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= 26) {
            val channel = NotificationChannel(CHANNEL_ID, "MWP Music Playback", NotificationManager.IMPORTANCE_LOW)
            channel.description = "Controls for the MWP background music player."
            channel.setShowBadge(false)
            channel.lockscreenVisibility = Notification.VISIBILITY_PUBLIC
            (getSystemService(NOTIFICATION_SERVICE) as NotificationManager).createNotificationChannel(channel)
        }
    }

    private fun startForegroundNow() {
        val notification = buildNotification()
        if (Build.VERSION.SDK_INT >= 29) {
            startForeground(NOTIFICATION_ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK)
        } else {
            startForeground(NOTIFICATION_ID, notification)
        }
        foregroundActive = true
    }

    private fun buildNotification(): Notification {
        val builder = if (Build.VERSION.SDK_INT >= 26) Notification.Builder(this, CHANNEL_ID) else Notification.Builder(this)
        val playing = isPlaying || isPreparing
        val sessionToken = mediaSession?.sessionToken
        val style = Notification.MediaStyle()
        if (sessionToken != null) style.setMediaSession(sessionToken)
        style.setShowActionsInCompactView(0, 1, 2)
        val playIcon = if (playing) android.R.drawable.ic_media_pause else android.R.drawable.ic_media_play
        val playLabel = if (playing) "Pause" else "Play"
        val flags = PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        fun actionIntent(action: String, request: Int) =
            PendingIntent.getService(this, request, Intent(this, MWPAudioService::class.java).setAction(action), flags)
        return builder
            .setSmallIcon(R.drawable.ic_notification_grimoire)
            .setContentTitle(currentTitle.ifBlank { "MWP Music" })
            .setContentText(if (playing) "MWP · Playing in background" else "MWP · Playback paused")
            .setCategory(Notification.CATEGORY_TRANSPORT)
            .setVisibility(Notification.VISIBILITY_PUBLIC)
            .setOnlyAlertOnce(true)
            .setOngoing(playing)
            .setShowWhen(false)
            .setStyle(style)
            .addAction(android.R.drawable.ic_media_previous, "Previous", actionIntent(ACTION_PREVIOUS, NOTIFICATION_ID + 1))
            .addAction(playIcon, playLabel, actionIntent(if (playing) ACTION_PAUSE else ACTION_PLAY, NOTIFICATION_ID + 2))
            .addAction(android.R.drawable.ic_media_next, "Next", actionIntent(ACTION_NEXT, NOTIFICATION_ID + 3))
            .build()
    }

    private fun updateNotification() {
        val session = mediaSession ?: return
        if (currentTitle.isBlank()) return
        val state = when {
            isPreparing -> PlaybackState.STATE_BUFFERING
            isPlaying -> PlaybackState.STATE_PLAYING
            else -> PlaybackState.STATE_PAUSED
        }
        val position = try { if (playerPrepared) player?.currentPosition?.toLong() ?: 0L else 0L } catch (_: Exception) { 0L }
        session.setMetadata(
            MediaMetadata.Builder()
                .putString(MediaMetadata.METADATA_KEY_TITLE, currentTitle)
                .putString(MediaMetadata.METADATA_KEY_DISPLAY_TITLE, currentTitle)
                .putString(MediaMetadata.METADATA_KEY_ARTIST, "MWP")
                .putString(MediaMetadata.METADATA_KEY_ALBUM, "MWP BGM LIBRARY")
                .build()
        )
        session.setPlaybackState(
            PlaybackState.Builder()
                .setActions(
                    PlaybackState.ACTION_PLAY or PlaybackState.ACTION_PAUSE or PlaybackState.ACTION_PLAY_PAUSE or
                        PlaybackState.ACTION_SKIP_TO_NEXT or PlaybackState.ACTION_SKIP_TO_PREVIOUS
                )
                .setState(state, position, if (isPlaying) 1f else 0f, SystemClock.elapsedRealtime())
                .build()
        )
        session.isActive = true
        (getSystemService(NOTIFICATION_SERVICE) as NotificationManager).notify(NOTIFICATION_ID, buildNotification())
    }

    private fun scheduleProgressUpdates() {
        progressTask?.let(handler::removeCallbacks)
        val task = object : Runnable {
            override fun run() {
                if (!isPlaying && !isPreparing) return
                publishState()
                handler.postDelayed(this, 1000L)
            }
        }
        progressTask = task
        handler.postDelayed(task, 1000L)
    }

    private fun publishState(error: String = "") {
        updateNotification()
        val position = try { if (playerPrepared) player?.currentPosition ?: 0 else 0 } catch (_: Exception) { 0 }
        val duration = try { if (playerPrepared) player?.duration ?: 0 else 0 } catch (_: Exception) { 0 }
        val state = Intent(ACTION_STATE).setPackage(packageName)
            .putExtra(EXTRA_INDEX, selectedIndex)
            .putExtra(EXTRA_TITLE, currentTitle)
            .putExtra(EXTRA_PLAYING, isPlaying)
            .putExtra(EXTRA_PREPARING, isPreparing)
            .putExtra(EXTRA_POSITION, position)
            .putExtra(EXTRA_DURATION, duration)
            .putExtra(EXTRA_ERROR, error)
        sendBroadcast(state)
    }

    private fun persistState(playing: Boolean) {
        prefs.edit()
            .putInt(KEY_INDEX, selectedIndex)
            .putBoolean(KEY_WAS_PLAYING, playing)
            .putInt(KEY_MUSIC_VOLUME, (musicVolume * 100).toInt())
            .putInt(KEY_SFX_VOLUME, (sfxVolume * 100).toInt())
            .apply()
    }

    private fun stopIdleServiceSoon() {
        if (foregroundActive || isPlaying || isPreparing) return
        handler.postDelayed({
            if (!foregroundActive && !isPlaying && !isPreparing) stopSelf()
        }, 2500L)
    }

    private fun percent(value: Int) = max(0, min(100, value)) / 100f

    override fun onDestroy() {
        generation += 1
        cancelFade()
        progressTask?.let(handler::removeCallbacks)
        progressTask = null
        handler.removeCallbacksAndMessages(null)
        stopCrackle()
        releasePlayer()
        try { soundPool?.release() } catch (_: Exception) {}
        soundPool = null
        abandonAudioFocus()
        try {
            mediaSession?.setActive(false)
            mediaSession?.release()
        } catch (_: Exception) {}
        mediaSession = null
        io.shutdownNow()
        (getSystemService(NOTIFICATION_SERVICE) as NotificationManager).cancel(NOTIFICATION_ID)
        foregroundActive = false
        if (activeService === this) activeService = null
        super.onDestroy()
    }

    override fun onBind(intent: Intent?): IBinder? = null

    companion object {
        const val ACTION_STATE = "com.mwp.android.AUDIO_STATE"
        const val ACTION_PLAY = "com.mwp.android.AUDIO_PLAY"
        const val ACTION_PAUSE = "com.mwp.android.AUDIO_PAUSE"
        const val ACTION_SELECT = "com.mwp.android.AUDIO_SELECT"
        const val ACTION_NEXT = "com.mwp.android.AUDIO_NEXT"
        const val ACTION_PREVIOUS = "com.mwp.android.AUDIO_PREVIOUS"
        const val ACTION_VOLUMES = "com.mwp.android.AUDIO_VOLUMES"
        const val ACTION_SFX = "com.mwp.android.AUDIO_SFX"
        const val ACTION_SNAPSHOT = "com.mwp.android.AUDIO_SNAPSHOT"
        const val EXTRA_PLAYLIST = "playlist"
        const val EXTRA_INDEX = "index"
        const val EXTRA_MUSIC_VOLUME = "music_volume"
        const val EXTRA_SFX_VOLUME = "sfx_volume"
        const val EXTRA_FADE_MS = "fade_ms"
        const val EXTRA_SFX = "sfx"
        const val EXTRA_TITLE = "title"
        const val EXTRA_PLAYING = "playing"
        const val EXTRA_PREPARING = "preparing"
        const val EXTRA_POSITION = "position"
        const val EXTRA_DURATION = "duration"
        const val EXTRA_ERROR = "error"
        private const val CHANNEL_ID = "mwp_audio_playback"
        private const val NOTIFICATION_ID = 7401
        private const val KEY_PLAYLIST = "playlist"
        private const val KEY_INDEX = "index"
        private const val KEY_WAS_PLAYING = "was_playing"
        private const val KEY_MUSIC_VOLUME = "music_volume"
        private const val KEY_SFX_VOLUME = "sfx_volume"

        @Volatile private var activeService: MWPAudioService? = null

        fun requestSnapshot() {
            activeService?.publishState()
        }
    }
}
