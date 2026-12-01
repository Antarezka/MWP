package com.merzkava.pocket.review;

import android.app.Activity;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.res.AssetManager;
import android.media.AudioAttributes;
import android.media.AudioFocusRequest;
import android.media.AudioManager;
import android.media.MediaMetadata;
import android.media.session.MediaSession;
import android.media.session.PlaybackState;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.Process;
import android.os.SystemClock;
import android.util.Log;
import android.view.KeyEvent;
import android.webkit.WebView;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.RandomAccessFile;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicLong;

import org.json.JSONObject;

/**
 * Native CRI AtomEx runtime for remaining RPG/native channels. Pocket vinyl playback is migrating to Web Audio.
 * All commands are serialized before entering JNI; channels are isolated players
 * inside the same CRI mixer, not independent Android/WebView audio engines.
 */
public final class PocketCriAudioRuntime {
    private static final String TAG = "PocketCriAudio";
    private static final String MEDIA_CHANNEL_ID = "merzkava-pocket-media";
    private static final int MEDIA_NOTIFICATION_ID = 8210;
    private static volatile PocketCriAudioRuntime activeMediaRuntime;
    private static final int CHANNEL_MUSIC = 0;
    private static final int CHANNEL_VINYL_CRACKLE = 1;
    private static final int CHANNEL_STYLUS = 2;
    private static final int CHANNEL_RECORD = 3;
    private static final int CHANNEL_DOOR_CHIME = 4;
    private static final int CHANNEL_DOOR_RATTLE = 5;
    // The Pocket app retains channels 0–5. The RPG owns isolated CRI players 6–17.
    private static final int GAME_CHANNEL_MUSIC = 6;
    private static final int GAME_CHANNEL_UI = 7;
    private static final int GAME_CHANNEL_COMBAT = 8;
    private static final int GAME_CHANNEL_WORLD = 9;
    private static final int GAME_CHANNEL_FOOTSTEPS = 10;
    private static final int GAME_CHANNEL_AMBIENCE = 11;
    private static final int GAME_CHANNEL_SKILL = 12;
    private static final int GAME_CHANNEL_WEAPON = 13;
    private static final int GAME_CHANNEL_CREATURE = 14;
    private static final int GAME_CHANNEL_VOICE = 15;
    private static final int GAME_CHANNEL_ENVIRONMENT = 16;
    private static final int GAME_CHANNEL_CINEMATIC = 17;
    private static final int FORMAT_ADX = 1;
    private static final int FORMAT_WAVE = 2;
    private static final int BOOT_STREAM_HEAD_BYTES = 512 * 1024;

    private static final Map<String, String> BUILT_IN = new HashMap<>();
    static {
        BUILT_IN.put("happy", "Happy-1a.adx");
        BUILT_IN.put("chill", "chill-1a.adx");
        BUILT_IN.put("retroatrical1", "Retroatrical-1.adx");
        BUILT_IN.put("retroatrical2", "Retroatrical-2.adx");
        BUILT_IN.put("officialtheme1", "merzkava-official-theme-1.adx");
        BUILT_IN.put("officialtheme2", "merzkava-official-theme-2.adx");
        BUILT_IN.put("officialtheme3", "merzkava-official-theme-3.adx");
        BUILT_IN.put("officialtheme4", "merzkava-official-theme-4.adx");
        BUILT_IN.put("officialtheme5", "merzkava-official-theme-5.adx");
        BUILT_IN.put("officialtheme6", "merzkava-official-theme-6.adx");
        BUILT_IN.put("officialtheme7", "merzkava-official-theme-7.adx");
        BUILT_IN.put("vinyl-crackle", "vinyl-surface-noise.adx");
        BUILT_IN.put("stylus-drop", "needle-drop.adx");
        BUILT_IN.put("record-placement", "record-placement.adx");
        BUILT_IN.put("door-chime", "door-chime.adx");
        BUILT_IN.put("door-rattle", "door-rattle.adx");
    }

    private static final String[] CHANNEL_NAMES = {
        "music", "vinyl-crackle", "stylus", "record", "door-chime", "door-rattle",
        "game-music", "game-ui", "game-combat", "game-world", "game-footsteps", "game-ambience",
        "game-skill", "game-weapon", "game-creature", "game-voice", "game-environment", "game-cinematic"
    };
    private static final int[] CHANNELS = {
        CHANNEL_MUSIC, CHANNEL_VINYL_CRACKLE, CHANNEL_STYLUS, CHANNEL_RECORD, CHANNEL_DOOR_CHIME, CHANNEL_DOOR_RATTLE,
        GAME_CHANNEL_MUSIC, GAME_CHANNEL_UI, GAME_CHANNEL_COMBAT, GAME_CHANNEL_WORLD, GAME_CHANNEL_FOOTSTEPS, GAME_CHANNEL_AMBIENCE,
        GAME_CHANNEL_SKILL, GAME_CHANNEL_WEAPON, GAME_CHANNEL_CREATURE, GAME_CHANNEL_VOICE, GAME_CHANNEL_ENVIRONMENT, GAME_CHANNEL_CINEMATIC
    };
    private static final int[] GAME_CHANNELS = {
        GAME_CHANNEL_MUSIC, GAME_CHANNEL_UI, GAME_CHANNEL_COMBAT, GAME_CHANNEL_WORLD,
        GAME_CHANNEL_FOOTSTEPS, GAME_CHANNEL_AMBIENCE, GAME_CHANNEL_SKILL, GAME_CHANNEL_WEAPON,
        GAME_CHANNEL_CREATURE, GAME_CHANNEL_VOICE, GAME_CHANNEL_ENVIRONMENT, GAME_CHANNEL_CINEMATIC
    };

    private static final Map<String, String> GAME_BGM_ASSETS = new HashMap<>();
    static {
        // TEMPORARY BUILD-TEST COPIES ONLY. Replace these when separate final assets arrive.
        GAME_BGM_ASSETS.put("menu", "(Beiming Familia) Bgm-day cycle 3.mp3");
        GAME_BGM_ASSETS.put("beatmap1", "beatmap1.adx");
        GAME_BGM_ASSETS.put("beatmap2", "beatmap2.adx");
        GAME_BGM_ASSETS.put("beatmap3", "beatmap3.adx");
        GAME_BGM_ASSETS.put("beatmap4", "beatmap4.adx");
        GAME_BGM_ASSETS.put("beatmap5", "beatmap5.adx");
        GAME_BGM_ASSETS.put("day", "The Unfortunate Sleeping God.mp3");
    }

    private static final Map<String, String> GAME_SFX_ASSETS = new HashMap<>();
    static {
        // TEMPORARY BUILD-TEST COPIES ONLY. Keep final SFX mapping separate.
        GAME_SFX_ASSETS.put("sound_pressure", "sound pressure.wav");
        GAME_SFX_ASSETS.put("guanghuang_show_start_up", "guanghuang show_start up.wav");
    }

    // Logical buses mapped to dedicated CRI players. These are player-gain routes,
    // not Atom Craft Categories; authored ACF/ACB banks are required for true Categories.
    private static final int BUS_MUSIC = 0;
    private static final int BUS_AMBIENCE = 1;
    private static final int BUS_MECHANICAL = 2;
    private static final int BUS_UI = 3;
    private static final int BUS_SFX = 4;
    private static final int BUS_GAME_MUSIC = 5;
    private static final int BUS_GAME_SFX = 6;
    private static final int[] CHANNEL_BUSES = {
        BUS_MUSIC, BUS_AMBIENCE, BUS_MECHANICAL, BUS_MECHANICAL, BUS_UI, BUS_SFX,
        BUS_GAME_MUSIC, BUS_GAME_SFX, BUS_GAME_SFX, BUS_GAME_SFX, BUS_GAME_SFX, BUS_GAME_SFX,
        BUS_GAME_SFX, BUS_GAME_SFX, BUS_GAME_SFX, BUS_GAME_SFX, BUS_GAME_SFX, BUS_GAME_SFX
    };

    static {
        System.loadLibrary("pocket_cri_audio");
    }

    private static native boolean nativeInit(Context context);
    private static native void nativeShutdown();
    private static native boolean nativePlayFile(int channel, String absolutePath, int format, int numChannels, int samplingRate, long startTimeMs, float volume, float fadeMultiplier, boolean loop);
    private static native void nativeFadeVolume(int channel, int durationMs, float volume);
    private static native void nativeStop(int channel);
    private static native void nativePause(int channel, boolean paused);
    private static native void nativeSetVolume(int channel, float volume);
    private static native int nativeGetStatus(int channel);
    private static native long nativeGetTime(int channel);
    private static native int nativeTakeLoopCycles(int channel);

    private final Activity activity;
    private final WebView webView;
    private final ExecutorService commands = Executors.newSingleThreadExecutor();
    private final ExecutorService pcmDecoder = Executors.newSingleThreadExecutor();
    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private final AtomicLong[] generations = new AtomicLong[18];
    private final AtomicLong[] fadeGenerations = new AtomicLong[18];
    private final Object fadeLock = new Object();
    private final Runnable[] fadeJobs = new Runnable[18];
    private final AtomicLong pauseTransition = new AtomicLong();
    private final int[] lastStatuses = {
        -1, -1, -1, -1, -1, -1, -1, -1, -1,
        -1, -1, -1, -1, -1, -1, -1, -1, -1
    };
    private MediaSession mediaSession;
    private NotificationManager mediaNotificationManager;
    private volatile String currentTrackId = "";
    private volatile String currentTrackTitle = "";
    private volatile String mediaPlaybackStatus = "idle";
    private volatile long currentMusicDurationMs;
    private volatile long mediaPositionBaseMs;
    private volatile long webAudioPositionMs;
    private volatile boolean webAudioMediaMode;
    private volatile long lastMediaNotificationUpdateAt;
    private volatile File currentMusicFile;
    private volatile AudioMetadata currentMusicMetadata;
    private final AudioManager audioManager;
    private final AudioManager.OnAudioFocusChangeListener focusListener = this::onAudioFocusChanged;

    private AudioFocusRequest focusRequest;
    private boolean initialized;
    private boolean disposed;
    private boolean resumeAfterFocusLoss;
    private boolean focusHeld;
    private volatile boolean polling;
    private volatile boolean musicStreamActive;
    private volatile boolean ambienceStreamActive;
    private volatile boolean musicPlaybackReady;
    private volatile boolean musicRequestPreparing;
    private volatile boolean musicStartIssued;
    private volatile boolean pausedByFocusLoss;
    private volatile boolean musicPaused;
    private volatile boolean pauseRequested;
    private boolean musicLibraryPrewarmScheduled;
    private volatile int masterVolume = 100;
    private volatile int musicVolume = 68;
    private volatile int ambienceVolume = 34;
    private volatile int effectsVolume = 76;
    private volatile int gameMusicVolume = 55;
    private volatile int gameEffectsVolume = 80;
    private volatile float gameMusicDuck = 1f;
    private volatile boolean gameMusicPaused;
    private volatile boolean gamePausedByFocusLoss;
    private volatile boolean gameResumeAfterFocusLoss;
    private volatile long gameMusicDurationMs;
    private volatile long gameMusicPositionBaseMs;

    public PocketCriAudioRuntime(Activity activity, WebView webView) {
        this.activity = activity;
        this.webView = webView;
        this.audioManager = (AudioManager) activity.getSystemService(Context.AUDIO_SERVICE);
        for (int i = 0; i < generations.length; i++) {
            generations[i] = new AtomicLong();
            fadeGenerations[i] = new AtomicLong();
        }
    }

    public synchronized boolean initialize() {
        if (disposed) return false;
        if (initialized) return true;
        try {
            copyBundledAudio();
            copyBundledGameAudio();
            // The application Context lets CRI read the handset's real output
            // sample rate and buffer geometry before the native renderer opens.
            boolean ready = nativeInit(activity.getApplicationContext());
            initialized = ready;
            if (ready) {
                for (int channel : CHANNELS) {
                    nativeSetVolume(channel, effectiveChannelVolume(channel));
                }
            }
            if (!ready) {
                publish("music", "error", "CRI ADX LE could not initialize.");
                return false;
            }
            createMediaSession();
            Log.i(TAG, "CRI ADX LE initialized; Pocket uses channels 0–5 and RPG uses isolated channels 6–17.");
            return true;
        } catch (Exception error) {
            Log.e(TAG, "CRI initialization failed", error);
            publish("music", "error", "CRI audio initialization failed: " + safeMessage(error));
            return false;
        }
    }


    private static final class AudioMetadata {
        final int channels;
        final int sampleRate;
        final long durationMs;

        AudioMetadata(int channels, int sampleRate, long durationMs) {
            this.channels = channels;
            this.sampleRate = sampleRate;
            this.durationMs = durationMs;
        }
    }

    private interface AudioPrepared {
        void onReady(File file, AudioMetadata metadata);
        void onError(String message, Exception cause);
    }

    /**
     * Start a one-shot boot warm-up before the splash can request playback.
     * It uses the existing serialized PCM worker, so no extra decoder competes
     * with CRI while a record is audible. The playback request is queued behind
     * this task and starts automatically when the boot cache pass is complete.
     */
    public boolean prewarmMusicLibrary(String selectedTrackId) {
        synchronized (this) {
            if (disposed || !initialized) return false;
            if (musicLibraryPrewarmScheduled) return true;
            musicLibraryPrewarmScheduled = true;
        }
        try {
            pcmDecoder.execute(() -> {
                final int previousPriority;
                try {
                    previousPriority = Process.getThreadPriority(Process.myTid());
                    Process.setThreadPriority(Process.THREAD_PRIORITY_BACKGROUND);
                } catch (Exception ignored) {
                    // Boot warm-up is best-effort and must never affect CRI initialization.
                    runMusicLibraryPrewarm(selectedTrackId);
                    return;
                }
                try {
                    runMusicLibraryPrewarm(selectedTrackId);
                } finally {
                    try { Process.setThreadPriority(previousPriority); } catch (Exception ignored) {}
                }
            });
            return true;
        } catch (RuntimeException error) {
            synchronized (this) { musicLibraryPrewarmScheduled = false; }
            Log.w(TAG, "Could not schedule the boot music-library warm-up.", error);
            return false;
        }
    }

    private void runMusicLibraryPrewarm(String selectedTrackId) {
        final long startedAt = SystemClock.elapsedRealtime();
        final List<File> sources = new ArrayList<>();
        final Set<String> seen = new HashSet<>();
        addMusicPrewarmSource(sources, seen, selectedTrackId);
        final String[] builtInOrder = {
            "happy", "chill", "retroatrical1", "retroatrical2",
            "officialtheme1", "officialtheme2", "officialtheme3", "officialtheme4",
            "officialtheme5", "officialtheme6", "officialtheme7",
            "vinyl-crackle", "stylus-drop", "record-placement", "door-chime", "door-rattle"
        };
        for (String id : builtInOrder) addMusicPrewarmSource(sources, seen, id);

        File musicDirectory = new File(activity.getFilesDir(), "music");
        File[] imported = musicDirectory.listFiles();
        if (imported != null) {
            for (File file : imported) {
                String name = file.getName().toLowerCase(java.util.Locale.ROOT);
                if (file.isFile() && name.matches("[a-f0-9-]{36}\\.(adx|wav)")) {
                    addMusicPrewarmFile(sources, seen, file);
                }
            }
        }

        int ready = 0;
        int failed = 0;
        long cacheBytes = 0L;
        for (File source : sources) {
            if (disposed) return;
            try {
                String lower = source.getName().toLowerCase(java.util.Locale.ROOT);
                File playable = lower.endsWith(".adx")
                    ? ensureDecodedPcmCache(source) : source;
                AudioMetadata metadata = readAudioMetadata(playable, FORMAT_WAVE);
                cacheBytes += warmFileCache(playable);
                ready++;
                Log.d(TAG, "Boot-warmed music source: " + source.getName() +
                    " (" + metadata.sampleRate + " Hz, " + metadata.channels + " ch)");
            } catch (Exception error) {
                failed++;
                Log.w(TAG, "Boot warm-up skipped " + source.getName() + "; normal playback will retry.", error);
            }
        }
        Log.i(TAG, "Boot music warm-up finished: " + ready + "/" + sources.size() +
            " ready, " + failed + " skipped, " + cacheBytes + " bytes read in " +
            (SystemClock.elapsedRealtime() - startedAt) + " ms. CRI playback settings unchanged.");
    }

    private void addMusicPrewarmSource(List<File> sources, Set<String> seen, String trackId) {
        if (trackId == null || trackId.trim().isEmpty()) return;
        String id = trackId.trim().toLowerCase(java.util.Locale.ROOT);
        File source = null;
        if (id.startsWith("custom:")) {
            String customId = id.substring("custom:".length());
            if (!customId.matches("[a-f0-9-]{36}")) return;
            File directory = new File(activity.getFilesDir(), "music");
            File adx = new File(directory, customId + ".adx");
            File wav = new File(directory, customId + ".wav");
            source = adx.isFile() ? adx : wav;
        } else {
            String asset = BUILT_IN.get(id);
            if (asset != null) source = new File(new File(activity.getFilesDir(), "cri-audio"), asset);
        }
        if (source != null) addMusicPrewarmFile(sources, seen, source);
    }

    private static void addMusicPrewarmFile(List<File> sources, Set<String> seen, File source) {
        if (source == null || !source.isFile()) return;
        String path = source.getAbsolutePath();
        if (seen.add(path)) sources.add(source);
    }

    /** Warm only the opening stream window; CRI continues streaming the rest from disk. */
    private static long warmFileCache(File file) throws IOException {
        long warmed = 0L;
        try (InputStream input = new FileInputStream(file)) {
            byte[] buffer = new byte[64 * 1024];
            while (warmed < BOOT_STREAM_HEAD_BYTES) {
                int wanted = (int)Math.min(buffer.length, BOOT_STREAM_HEAD_BYTES - warmed);
                int count = input.read(buffer, 0, wanted);
                if (count < 0) break;
                if (count == 0) continue;
                warmed += count;
            }
        }
        return warmed;
    }

    /**
     * Decode bundled or user-imported ADX to a cached PCM16 WAV on a worker thread. The WAV
     * keeps the source rate/channel layout; CRI remains the only playback engine.
     */
    private void prepareAdxForCri(File source, int channel, long generation, AudioPrepared callback) {
        try {
            pcmDecoder.execute(() -> {
                try {
                    File wav = ensureDecodedPcmCache(source);
                    AudioMetadata metadata = readAudioMetadata(wav, FORMAT_WAVE);
                    AudioMetadata sourceMetadata = readAudioMetadata(source, FORMAT_ADX);
                    if (metadata.channels != sourceMetadata.channels ||
                        metadata.sampleRate != sourceMetadata.sampleRate) {
                        throw new IOException("The decoded WAV metadata does not match the original ADX stream.");
                    }
                    mainHandler.post(() -> {
                        if (disposed || generation != generations[channel].get()) return;
                        callback.onReady(wav, metadata);
                    });
                } catch (Exception error) {
                    mainHandler.post(() -> {
                        if (disposed || generation != generations[channel].get()) return;
                        Log.e(TAG, "Could not decode CRI ADX to PCM WAV", error);
                        callback.onError(safeMessage(error), error);
                    });
                }
            });
        } catch (Exception error) {
            Log.e(TAG, "Could not schedule CRI ADX decoding", error);
            callback.onError(safeMessage(error), error);
        }
    }

    /**
     * Prepare RPG-owned ADX, WAV or MP3 audio as PCM16 WAV for the dedicated
     * CRI game player. WAV/MP3 decoding uses Android MediaCodec, never Pocket's
     * music/vinyl channels.
     */
    private void prepareGameAudioForCri(File source, int channel, long generation, AudioPrepared callback) {
        try {
            pcmDecoder.execute(() -> {
                try {
                    String lower = source.getName().toLowerCase(java.util.Locale.ROOT);
                    final File playable;
                    final AudioMetadata metadata;
                    if (lower.endsWith(".adx")) {
                        playable = ensureDecodedPcmCache(source);
                        metadata = readAudioMetadata(playable, FORMAT_WAVE);
                        AudioMetadata original = readAudioMetadata(source, FORMAT_ADX);
                        if (metadata.channels != original.channels || metadata.sampleRate != original.sampleRate) {
                            throw new IOException("The decoded RPG WAV does not match its source ADX metadata.");
                        }
                    } else if (lower.endsWith(".wav") || lower.endsWith(".mp3")) {
                        File pcmDirectory = new File(activity.getFilesDir(), "cri-audio-pcm");
                        if (!pcmDirectory.isDirectory() && !pcmDirectory.mkdirs()) {
                            throw new IOException("Could not create the RPG decoded-audio cache.");
                        }
                        File decoded = new File(pcmDirectory, source.getName() + ".pcm.wav");
                        boolean needsDecode = !decoded.isFile() || decoded.length() < 44L ||
                            decoded.lastModified() < source.lastModified();
                        if (!needsDecode) {
                            try { readAudioMetadata(decoded, FORMAT_WAVE); }
                            catch (Exception invalidCache) { needsDecode = true; }
                        }
                        if (needsDecode) {
                            PocketAudioImporter.Result result = PocketAudioImporter.decodeToWav(
                                activity, Uri.fromFile(source), decoded);
                            if (!result.ok) throw new IOException(result.message);
                        }
                        playable = decoded;
                        metadata = readAudioMetadata(playable, FORMAT_WAVE);
                    } else {
                        throw new IOException("RPG audio must be ADX, PCM-decodable WAV or MP3.");
                    }
                    mainHandler.post(() -> {
                        if (disposed || generation != generations[channel].get()) return;
                        callback.onReady(playable, metadata);
                    });
                } catch (Exception error) {
                    mainHandler.post(() -> {
                        if (disposed || generation != generations[channel].get()) return;
                        Log.e(TAG, "Could not prepare RPG audio for CRI playback", error);
                        callback.onError(safeMessage(error), error);
                    });
                }
            });
        } catch (Exception error) {
            Log.e(TAG, "Could not schedule RPG audio preparation", error);
            callback.onError(safeMessage(error), error);
        }
    }

    /**
     * Warm the stylus one-shot while the record-placement cue is playing. The
     * PCM cache is shared with the normal CRI file path, so the later contact
     * sound can start without waiting for a cold ADX conversion.
     */
    private void warmBuiltInAdx(String id) {
        if (disposed) return;
        String asset = BUILT_IN.get(id);
        if (asset == null) return;
        File source = new File(new File(activity.getFilesDir(), "cri-audio"), asset);
        if (!source.isFile()) return;
        try {
            pcmDecoder.execute(() -> {
                if (disposed) return;
                try {
                    File wav = ensureDecodedPcmCache(source);
                    readAudioMetadata(wav, FORMAT_WAVE);
                    Log.d(TAG, "Prewarmed CRI PCM effect: " + id);
                } catch (Exception error) {
                    Log.w(TAG, "Could not prewarm CRI PCM effect: " + id, error);
                }
            });
        } catch (RuntimeException error) {
            Log.w(TAG, "Could not schedule CRI PCM effect prewarm: " + id, error);
        }
    }

    /**
     * Run the contact cue from the native runtime instead of a WebView timer.
     * It therefore remains synchronized when the same WebView is in the mini
     * window or hidden behind the floating bubble. It is armed only after the
     * current native generation has been observed in PLAYING state.
     */
    private void scheduleStylusContact(long musicGeneration, long transition) {
        mainHandler.postDelayed(() -> {
            if (disposed || musicGeneration != generations[CHANNEL_MUSIC].get() ||
                transition != pauseTransition.get() || pauseRequested || musicPaused ||
                !musicPlaybackReady) return;
            playEffect("stylus-drop");
        }, 620L);
    }

    private File ensureDecodedPcmCache(File source) throws IOException {
        File directory = new File(activity.getFilesDir(), "cri-audio-pcm");
        if (!directory.isDirectory() && !directory.mkdirs()) {
            throw new IOException("Could not create the private decoded-audio cache.");
        }
        File wav = new File(directory, source.getName() + ".wav");
        AudioMetadata sourceMetadata = readAudioMetadata(source, FORMAT_ADX);
        boolean needsDecode = !wav.isFile() || wav.length() < 44L ||
            wav.lastModified() < source.lastModified();

        if (!needsDecode) {
            try {
                AudioMetadata cached = readAudioMetadata(wav, FORMAT_WAVE);
                needsDecode = cached.channels != sourceMetadata.channels ||
                    cached.sampleRate != sourceMetadata.sampleRate;
            } catch (Exception invalidCache) {
                needsDecode = true;
            }
        }

        if (needsDecode) {
            PocketAdxDecoder.decodeToWav(source, wav);
        }

        AudioMetadata decoded = readAudioMetadata(wav, FORMAT_WAVE);
        if (decoded.channels != sourceMetadata.channels ||
            decoded.sampleRate != sourceMetadata.sampleRate) {
            if (wav.exists()) wav.delete();
            throw new IOException("The ADX decoder did not preserve the source sample rate and channel count.");
        }
        return wav;
    }

    /**
     * CRI file playback needs format, channel count and sample rate before Start().
     * Read those values from the actual ADX/WAV headers instead of assuming stereo/44.1 kHz.
     */
    private AudioMetadata readAudioMetadata(File file, int format) throws IOException {
        try (RandomAccessFile input = new RandomAccessFile(file, "r")) {
            if (format == FORMAT_ADX) {
                if (input.length() < 16 || input.readUnsignedShort() != 0x8000) {
                    throw new IOException("The ADX file header is invalid.");
                }
                input.seek(4);
                int encoding = input.readUnsignedByte();
                input.seek(7);
                int channels = input.readUnsignedByte();
                long sampleRate = readUInt32BE(input);
                long sampleCount = readUInt32BE(input);
                if (encoding != 3) throw new IOException("The ADX encoding type is not supported.");
                return validateAudioMetadata(channels, sampleRate, sampleCount);
            }

            if (format == FORMAT_WAVE) {
                if (input.length() < 44) throw new IOException("The imported WAV header is incomplete.");
                byte[] riff = new byte[4];
                input.readFully(riff);
                if (!"RIFF".equals(new String(riff, StandardCharsets.US_ASCII))) {
                    throw new IOException("The imported WAV does not have a RIFF header.");
                }
                long riffSize = readUInt32LE(input);
                byte[] wave = new byte[4];
                input.readFully(wave);
                if (!"WAVE".equals(new String(wave, StandardCharsets.US_ASCII))) {
                    throw new IOException("The imported audio is not a WAV file.");
                }
                long riffEnd = riffSize + 8L;
                if (riffEnd < 12L || riffEnd > input.length()) {
                    throw new IOException("The imported WAV file is truncated.");
                }
                int channels = 0;
                long sampleRate = 0L;
                long dataBytes = -1L;
                while (input.getFilePointer() + 8L <= riffEnd) {
                    byte[] chunkName = new byte[4];
                    input.readFully(chunkName);
                    long chunkSize = readUInt32LE(input);
                    long chunkStart = input.getFilePointer();
                    if (chunkSize > riffEnd - chunkStart) {
                        throw new IOException("The imported WAV contains a truncated chunk.");
                    }
                    String chunk = new String(chunkName, StandardCharsets.US_ASCII);
                    if ("fmt ".equals(chunk)) {
                        if (chunkSize < 16L) throw new IOException("The WAV format chunk is incomplete.");
                        int audioFormat = readUInt16LE(input);
                        channels = readUInt16LE(input);
                        sampleRate = readUInt32LE(input);
                        input.seek(chunkStart + 14L);
                        int bitsPerSample = readUInt16LE(input);
                        if (audioFormat != 1 || bitsPerSample != 16) {
                            throw new IOException("Pocket requires imported audio decoded as PCM16 WAV.");
                        }
                    } else if ("data".equals(chunk)) {
                        dataBytes = chunkSize;
                    }
                    input.seek(chunkStart + chunkSize + (chunkSize & 1L));
                }
                if (channels <= 0 || sampleRate <= 0L) throw new IOException("The WAV format chunk could not be found.");
                if (dataBytes < 0L) throw new IOException("The WAV audio data chunk could not be found.");
                long samples = dataBytes / Math.max(1L, channels * 2L);
                return validateAudioMetadata(channels, sampleRate, samples);
            }
            throw new IOException("The CRI audio format is not supported.");
        }
    }

    private static AudioMetadata validateAudioMetadata(int channels, long sampleRate, long sampleCount) throws IOException {
        if (channels < 1 || channels > 2 || sampleRate < 8000L || sampleRate > 192000L) {
            throw new IOException("CRI audio metadata is outside Pocket's supported mono/stereo 8–192 kHz range.");
        }
        long durationMs = sampleCount > 0L
            ? Math.max(0L, Math.round(sampleCount * 1000.0 / sampleRate)) : 0L;
        return new AudioMetadata(channels, (int) sampleRate, durationMs);
    }

    private static long readUInt32BE(RandomAccessFile input) throws IOException {
        return ((long) input.readUnsignedByte() << 24)
            | ((long) input.readUnsignedByte() << 16)
            | ((long) input.readUnsignedByte() << 8)
            | (long) input.readUnsignedByte();
    }

    private static long readUInt32LE(RandomAccessFile input) throws IOException {
        return (long) input.readUnsignedByte()
            | ((long) input.readUnsignedByte() << 8)
            | ((long) input.readUnsignedByte() << 16)
            | ((long) input.readUnsignedByte() << 24);
    }

    private static int readUInt16LE(RandomAccessFile input) throws IOException {
        return input.readUnsignedByte() | (input.readUnsignedByte() << 8);
    }

    private void copyBundledAudio() throws Exception {
        AssetManager assets = activity.getAssets();
        String[] names = assets.list("cri-audio");
        if (names == null || names.length == 0) throw new IllegalStateException("Built-in CRI audio assets are missing.");
        File directory = new File(activity.getFilesDir(), "cri-audio");
        if (!directory.isDirectory() && !directory.mkdirs()) throw new IllegalStateException("Could not create the private CRI audio directory.");
        File pcmDirectory = new File(activity.getFilesDir(), "cri-audio-pcm");
        if (!pcmDirectory.isDirectory() && !pcmDirectory.mkdirs()) {
            throw new IllegalStateException("Could not create the private decoded-audio cache.");
        }
        for (String name : names) {
            if (!name.toLowerCase(java.util.Locale.ROOT).endsWith(".adx")) continue;
            if (!name.matches("[A-Za-z0-9._-]+")) throw new IllegalStateException("Unsafe CRI audio asset name.");
            File target = new File(directory, name);
            File temporary = new File(directory, name + ".tmp");
            try (InputStream input = assets.open("cri-audio/" + name);
                 FileOutputStream output = new FileOutputStream(temporary)) {
                byte[] buffer = new byte[32 * 1024];
                int count;
                while ((count = input.read(buffer)) != -1) output.write(buffer, 0, count);
                output.getFD().sync();
            }
            if (temporary.length() < 32) {
                temporary.delete();
                throw new IllegalStateException("CRI audio asset is unexpectedly small: " + name);
            }
            if (filesEqual(temporary, target)) {
                temporary.delete();
                continue;
            }
            if (target.exists() && !target.delete()) {
                temporary.delete();
                throw new IllegalStateException("Could not replace the previous CRI audio asset: " + name);
            }
            if (!temporary.renameTo(target)) {
                temporary.delete();
                throw new IllegalStateException("Could not install CRI audio asset: " + name);
            }
            // A changed ADX must never reuse a decoded WAV from an older build.
            File decoded = new File(pcmDirectory, name + ".wav");
            if (decoded.exists() && !decoded.delete()) {
                throw new IllegalStateException("Could not invalidate an outdated decoded WAV: " + name);
            }
        }
    }

    private void copyBundledGameAudio() throws Exception {
        AssetManager assets = activity.getAssets();
        String[] names = assets.list("cri-game-audio");
        if (names == null || names.length == 0) {
            Log.w(TAG, "No dedicated RPG audio assets are packaged; RPG audio requests will report missing assets.");
            return;
        }
        File directory = new File(activity.getFilesDir(), "cri-game-audio");
        if (!directory.isDirectory() && !directory.mkdirs()) {
            throw new IllegalStateException("Could not create the private RPG audio directory.");
        }
        File pcmDirectory = new File(activity.getFilesDir(), "cri-audio-pcm");
        if (!pcmDirectory.isDirectory() && !pcmDirectory.mkdirs()) {
            throw new IllegalStateException("Could not create the private RPG decoded-audio cache.");
        }
        int copiedAudioCount = 0;
        for (String name : names) {
            String lower = name.toLowerCase(java.util.Locale.ROOT);
            boolean supported = lower.endsWith(".adx") || lower.endsWith(".wav") || lower.endsWith(".mp3");
            if (!supported) continue;
            if (!name.matches("[A-Za-z0-9._() -]{1,120}") || name.contains("/") || name.contains("\\")) {
                throw new IllegalStateException("Unsafe RPG audio asset name.");
            }
            File target = new File(directory, name);
            File temporary = new File(directory, name + ".tmp");
            try (InputStream input = assets.open("cri-game-audio/" + name);
                 FileOutputStream output = new FileOutputStream(temporary)) {
                byte[] buffer = new byte[32 * 1024];
                int count;
                while ((count = input.read(buffer)) != -1) output.write(buffer, 0, count);
                output.getFD().sync();
            }
            if (temporary.length() < 32) {
                temporary.delete();
                throw new IllegalStateException("RPG audio asset is unexpectedly small: " + name);
            }
            if (filesEqual(temporary, target)) {
                temporary.delete();
                copiedAudioCount++;
                continue;
            }
            if (target.exists() && !target.delete()) {
                temporary.delete();
                throw new IllegalStateException("Could not replace the previous RPG audio asset: " + name);
            }
            if (!temporary.renameTo(target)) {
                temporary.delete();
                throw new IllegalStateException("Could not install RPG audio asset: " + name);
            }
            copiedAudioCount++;
            String cacheSuffix = lower.endsWith(".adx") ? ".wav" : ".pcm.wav";
            File decoded = new File(pcmDirectory, name + cacheSuffix);
            if (decoded.exists() && !decoded.delete()) {
                throw new IllegalStateException("Could not invalidate an outdated RPG decoded WAV: " + name);
            }
        }
        if (copiedAudioCount == 0) {
            Log.w(TAG, "No supported RPG audio files are packaged; RPG music and cues will report missing assets.");
        } else {
            Log.i(TAG, "Installed dedicated RPG audio assets: " + copiedAudioCount);
        }
    }
    private static boolean filesEqual(File first, File second) throws IOException {
        if (first == null || second == null || !first.isFile() || !second.isFile() ||
            first.length() != second.length()) return false;
        try (InputStream left = new java.io.FileInputStream(first);
             InputStream right = new java.io.FileInputStream(second)) {
            byte[] a = new byte[32 * 1024];
            byte[] b = new byte[32 * 1024];
            while (true) {
                int countA = left.read(a);
                int countB = right.read(b);
                if (countA != countB) return false;
                if (countA < 0) return true;
                for (int i = 0; i < countA; i++) {
                    if (a[i] != b[i]) return false;
                }
            }
        }
    }

    public boolean playTrack(String trackId) {
        if (!initialize()) return false;
        final String id = trackId == null ? "" : trackId.trim().toLowerCase(java.util.Locale.ROOT);
        final File file;
        final boolean pcmWave;
        if (id.startsWith("custom:")) {
            String customId = id.substring("custom:".length());
            if (!customId.matches("[a-f0-9-]{36}")) return false;
            File musicDirectory = new File(activity.getFilesDir(), "music");
            File adxSource = new File(musicDirectory, customId + ".adx");
            if (adxSource.isFile()) {
                file = adxSource;
                pcmWave = false;
            } else {
                file = new File(musicDirectory, customId + ".wav");
                pcmWave = true;
            }
        } else {
            String asset = BUILT_IN.get(id);
            if (asset == null || id.equals("vinyl-crackle") || id.equals("stylus-drop") ||
                id.equals("record-placement") || id.equals("door-chime") || id.equals("door-rattle")) return false;
            file = new File(new File(activity.getFilesDir(), "cri-audio"), asset);
            pcmWave = false;
        }
        if (!file.isFile() || file.length() < 32) {
            publish("music", "error", "The selected record is not available on this device.");
            return false;
        }
        currentTrackId = id;
        currentTrackTitle = resolveTrackTitle(id, file);
        mediaPositionBaseMs = 0L;
        try {
            AudioMetadata sourceMetadata = readAudioMetadata(file, pcmWave ? FORMAT_WAVE : FORMAT_ADX);
            currentMusicDurationMs = sourceMetadata.durationMs;
        } catch (Exception ignored) {
            currentMusicDurationMs = 0L;
        }

        // Treat every selection as a fresh CRI transaction. Cancel old fades,
        // SFX and decode callbacks, then stop the previous side before preparing
        // the selected record so the previous song cannot remain audible.
        warmBuiltInAdx("stylus-drop");
        requestMusicFocus();
        pausedByFocusLoss = false;
        final boolean keepPaused = pauseRequested || musicPaused;
        final long generation = generations[CHANNEL_MUSIC].incrementAndGet();
        final long ambienceGeneration = generations[CHANNEL_VINYL_CRACKLE].incrementAndGet();
        final long stylusGeneration = generations[CHANNEL_STYLUS].incrementAndGet();
        final long recordGeneration = generations[CHANNEL_RECORD].incrementAndGet();
        pauseTransition.incrementAndGet();
        musicPlaybackReady = false;
        musicRequestPreparing = true;
        musicStartIssued = false;
        musicPaused = keepPaused;
        pauseRequested = keepPaused;
        cancelChannelFade(CHANNEL_MUSIC);
        cancelChannelFade(CHANNEL_VINYL_CRACKLE);
        cancelChannelFade(CHANNEL_STYLUS);
        cancelChannelFade(CHANNEL_RECORD);
        publish("music", "preparing", "", generation);
        commands.execute(() -> {
            if (disposed || generation != generations[CHANNEL_MUSIC].get()) return;
            nativeStop(CHANNEL_MUSIC);
            nativeStop(CHANNEL_VINYL_CRACKLE);
            nativeStop(CHANNEL_STYLUS);
            nativeStop(CHANNEL_RECORD);
            markChannelActive(CHANNEL_MUSIC, false);
            markChannelActive(CHANNEL_VINYL_CRACKLE, false);
            lastStatuses[CHANNEL_MUSIC] = 0;
            lastStatuses[CHANNEL_VINYL_CRACKLE] = 0;
            lastStatuses[CHANNEL_STYLUS] = 0;
            lastStatuses[CHANNEL_RECORD] = 0;
            publish("vinyl-crackle", "idle", "", ambienceGeneration);
            publish("stylus", "idle", "", stylusGeneration);
            publish("record", "idle", "", recordGeneration);
        });
        if (pcmWave) {
            final AudioMetadata metadata;
            try {
                metadata = readAudioMetadata(file, FORMAT_WAVE);
            } catch (Exception error) {
                musicRequestPreparing = false;
                Log.e(TAG, "Could not read selected PCM WAV metadata", error);
                publish("music", "error", safeMessage(error), generation);
                return false;
            }
            beginMusicPlayback(file, FORMAT_WAVE, metadata, generation, keepPaused, 0L);
        } else {
            prepareAdxForCri(file, CHANNEL_MUSIC, generation, new AudioPrepared() {
                @Override public void onReady(File wav, AudioMetadata metadata) {
                    if (disposed || generation != generations[CHANNEL_MUSIC].get()) return;
                    beginMusicPlayback(wav, FORMAT_WAVE, metadata, generation, keepPaused, 0L);
                }
                @Override public void onError(String message, Exception cause) {
                    if (disposed || generation != generations[CHANNEL_MUSIC].get()) return;
                    musicRequestPreparing = false;
                    musicStartIssued = false;
                    musicPlaybackReady = false;
                    publish("music", "error", "ADX decode failed: " + message, generation);
                }
            });
        }
        return true;
    }

    private void beginMusicPlayback(
            File file, int format, AudioMetadata metadata, long generation,
            boolean keepPaused, long startTimeMs) {
        if (disposed || generation != generations[CHANNEL_MUSIC].get()) return;
        currentMusicFile = file;
        currentMusicMetadata = metadata;
        if (metadata.durationMs > 0L) currentMusicDurationMs = metadata.durationMs;
        startFileAtVolume(CHANNEL_MUSIC, file, format, metadata,
            effectiveChannelVolume(CHANNEL_MUSIC), 0f, true, startTimeMs, generation,
            () -> {
                if (disposed || generation != generations[CHANNEL_MUSIC].get()) return;
                if (keepPaused || pauseRequested || musicPaused) {
                    commands.execute(() -> {
                        if (disposed || generation != generations[CHANNEL_MUSIC].get()) return;
                        nativePause(CHANNEL_MUSIC, true);
                        nativePause(CHANNEL_VINYL_CRACKLE, true);
                        musicPaused = true;
                        pauseRequested = true;
                        musicPlaybackReady = false;
                        publish("music", "paused", "", generation);
                    });
                }
                // The native PLAYING edge owns motor, stylus and BGM fade timing.
            });
  }

    public boolean playAmbience() {
        if (!initialize() || !musicPlaybackReady || pauseRequested || musicPaused) return false;
        File file = new File(new File(activity.getFilesDir(), "cri-audio"), BUILT_IN.get("vinyl-crackle"));
        if (!file.isFile()) {
            publish("vinyl-crackle", "error", "Vinyl surface noise is missing.");
            return false;
        }
        if (ambienceStreamActive) {
            generations[CHANNEL_VINYL_CRACKLE].incrementAndGet(); // invalidate a pending stop transition
            fadeChannelTo(CHANNEL_VINYL_CRACKLE, 1f, 240L, null);
            return true;
        }
        final long generation = generations[CHANNEL_VINYL_CRACKLE].incrementAndGet();
        publish("vinyl-crackle", "preparing", "");
        prepareAdxForCri(file, CHANNEL_VINYL_CRACKLE, generation, new AudioPrepared() {
            @Override public void onReady(File wav, AudioMetadata metadata) {
                startFileAtVolume(CHANNEL_VINYL_CRACKLE, wav, FORMAT_WAVE, metadata,
                    effectiveChannelVolume(CHANNEL_VINYL_CRACKLE), 0f, true, 0L, generation,
                    () -> fadeChannelTo(CHANNEL_VINYL_CRACKLE, 1f, 320L, null));
            }
            @Override public void onError(String message, Exception cause) {
                publish("vinyl-crackle", "error", "ADX decode failed: " + message);
            }
        });
        return true;
    }

    public boolean playEffect(String effectId) {
        if (!initialize()) return false;
        String key = effectId == null ? "" : effectId.trim().toLowerCase(java.util.Locale.ROOT);
        if (("stylus-drop".equals(key) || "record-placement".equals(key)) && !musicPlaybackReady) return false;
        int channel;
        String asset;
        if ("stylus-drop".equals(key)) {
            channel = CHANNEL_STYLUS;
            asset = BUILT_IN.get("stylus-drop");
        } else if ("record-placement".equals(key)) {
            channel = CHANNEL_RECORD;
            asset = BUILT_IN.get(key);
        } else if ("door-chime".equals(key)) {
            channel = CHANNEL_DOOR_CHIME;
            asset = BUILT_IN.get(key);
        } else if ("door-rattle".equals(key)) {
            channel = CHANNEL_DOOR_RATTLE;
            asset = BUILT_IN.get(key);
        } else {
            return false;
        }
        File file = new File(new File(activity.getFilesDir(), "cri-audio"), asset);
        if (!file.isFile()) {
            publish(CHANNEL_NAMES[channel], "error", "Built-in CRI effect is missing: " + asset);
            return false;
        }
        final long generation = generations[channel].incrementAndGet();
        cancelChannelFade(channel);
        publish(CHANNEL_NAMES[channel], "preparing", "");
        prepareAdxForCri(file, channel, generation, new AudioPrepared() {
            @Override public void onReady(File wav, AudioMetadata metadata) {
                enqueuePlay(channel, wav, FORMAT_WAVE, metadata,
                    effectiveChannelVolume(channel), false, "preparing");
            }
            @Override public void onError(String message, Exception cause) {
                publish(CHANNEL_NAMES[channel], "error", "ADX decode failed: " + message);
            }
        });
        if ("record-placement".equals(key)) warmBuiltInAdx("stylus-drop");
        return true;
    }

    private void enqueuePlay(int channel, File file, int format, AudioMetadata metadata, float volume, boolean loop, String initialState) {
        long token = generations[channel].incrementAndGet();
        cancelChannelFade(channel);
        publish(CHANNEL_NAMES[channel], initialState, "");
        commands.execute(() -> {
            if (disposed || token != generations[channel].get()) return;
            boolean started = nativePlayFile(channel, file.getAbsolutePath(), format, metadata.channels, metadata.sampleRate, 0L, volume, 1f, loop);
            if (!started) {
                publish(CHANNEL_NAMES[channel], "error", "CRI could not start this audio stream.");
                return;
            }
            markChannelActive(channel, true);
            lastStatuses[channel] = -1;
            startPolling();
        });
    }

    private void startFileAtVolume(int channel, File file, int format, AudioMetadata metadata, float masterVolume,
                                   float initialFadeMultiplier, boolean loop, long startTimeMs,
                                   long generation, Runnable onStarted) {
        if (disposed || generation != generations[channel].get()) return;
        cancelChannelFade(channel);
        final float safeMasterVolume = Math.max(0f, Math.min(1f, masterVolume));
        final float safeFadeMultiplier = Math.max(0f, Math.min(1f, initialFadeMultiplier));
        commands.execute(() -> {
            if (disposed || generation != generations[channel].get()) return;
            boolean started = nativePlayFile(channel, file.getAbsolutePath(), format, metadata.channels, metadata.sampleRate, startTimeMs, safeMasterVolume, safeFadeMultiplier, loop);
            if (!started) {
                markChannelActive(channel, false);
                if (channel == CHANNEL_MUSIC) {
                    musicRequestPreparing = false;
                    musicStartIssued = false;
                    musicPlaybackReady = false;
                }
                publish(CHANNEL_NAMES[channel], "error", "CRI could not start this audio stream.", generation);
                return;
            }
            markChannelActive(channel, true);
            if (channel == CHANNEL_MUSIC) musicStartIssued = true;
            lastStatuses[channel] = -1;
            startPolling();
            if (onStarted != null && !disposed && generation == generations[channel].get()) onStarted.run();
        });
    }

    private String resolveTrackTitle(String id, File file) {
        if (id != null && id.startsWith("custom:")) {
            String customId = id.substring("custom:".length());
            try {
                String json = activity.getSharedPreferences("merzkava-pocket-access", Context.MODE_PRIVATE)
                    .getString("pocket_custom_music_library_v1", "[]");
                org.json.JSONArray tracks = new org.json.JSONArray(json);
                for (int i = 0; i < tracks.length(); i++) {
                    org.json.JSONObject item = tracks.optJSONObject(i);
                    if (item != null && customId.equalsIgnoreCase(item.optString("id", ""))) {
                        String title = item.optString("title", "").trim();
                        if (!title.isEmpty()) return title;
                    }
                }
            } catch (Exception ignored) {}
        }
        switch (id == null ? "" : id) {
            case "happy": return "Happy-1a";
            case "chill": return "chill-1a";
            case "retroatrical1": return "Retroatrical-1";
            case "retroatrical2": return "Retroatrical-2";
            case "officialtheme1": return "Merzkava Official Theme - 1";
            case "officialtheme2": return "Merzkava Official Theme - 2";
            case "officialtheme3": return "Merzkava Official Theme - 3";
            case "officialtheme4": return "Merzkava Official Theme - 4";
            case "officialtheme5": return "Merzkava Official Theme - 5";
            case "officialtheme6": return "Merzkava Official Theme - 6";
            case "officialtheme7": return "Merzkava Official Theme - 7";
            default: return file == null ? "Pocket Record" : file.getName();
        }
    }

    private void createMediaSession() {
        if (mediaSession != null) return;
        mediaNotificationManager = (NotificationManager) activity.getSystemService(Context.NOTIFICATION_SERVICE);
        if (Build.VERSION.SDK_INT >= 26 && mediaNotificationManager != null) {
            NotificationChannel channel = new NotificationChannel(
                MEDIA_CHANNEL_ID, "Pocket Music", NotificationManager.IMPORTANCE_LOW);
            channel.setDescription("Controls the same vinyl player shown in Pocket Settings.");
            channel.setShowBadge(false);
            channel.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
            mediaNotificationManager.createNotificationChannel(channel);
        }
        mediaSession = new MediaSession(activity, "Merzkava Pocket Vinyl");
        mediaSession.setFlags(MediaSession.FLAG_HANDLES_MEDIA_BUTTONS |
            MediaSession.FLAG_HANDLES_TRANSPORT_CONTROLS);
        mediaSession.setCallback(new MediaSession.Callback() {
            @Override public void onPlay() { sendMediaCommand("play"); }
            @Override public void onPause() { sendMediaCommand("pause"); }
            @Override public void onSkipToNext() { sendMediaCommand("next"); }
            @Override public void onSkipToPrevious() { sendMediaCommand("previous"); }
            @Override public void onRewind() { sendMediaCommand("rewind"); }
            @Override public void onFastForward() { sendMediaCommand("forward"); }
            @Override public boolean onMediaButtonEvent(Intent intent) {
                KeyEvent event = intent == null ? null : intent.getParcelableExtra(Intent.EXTRA_KEY_EVENT);
                if (event == null || event.getAction() != KeyEvent.ACTION_DOWN) return false;
                dispatchMediaKey(event.getKeyCode());
                return true;
            }
        });
        Intent launch = activity.getPackageManager().getLaunchIntentForPackage(activity.getPackageName());
        if (launch != null) {
            PendingIntent content = PendingIntent.getActivity(activity, MEDIA_NOTIFICATION_ID,
                launch, PendingIntent.FLAG_UPDATE_CURRENT |
                    (Build.VERSION.SDK_INT >= 23 ? PendingIntent.FLAG_IMMUTABLE : 0));
            mediaSession.setSessionActivity(content);
        }
        activeMediaRuntime = this;
    }

    public static void dispatchMediaCommand(Context context, String command) {
        PocketCriAudioRuntime runtime = activeMediaRuntime;
        if (runtime != null && !runtime.disposed) runtime.sendMediaCommand(command);
    }

    private static void dispatchMediaKey(int keyCode) {
        PocketCriAudioRuntime runtime = activeMediaRuntime;
        if (runtime == null || runtime.disposed) return;
        switch (keyCode) {
            case KeyEvent.KEYCODE_MEDIA_PLAY:
                runtime.sendMediaCommand("play"); break;
            case KeyEvent.KEYCODE_MEDIA_PAUSE:
                runtime.sendMediaCommand("pause"); break;
            case KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE:
                runtime.sendMediaCommand("toggle"); break;
            case KeyEvent.KEYCODE_MEDIA_NEXT:
                runtime.sendMediaCommand("next"); break;
            case KeyEvent.KEYCODE_MEDIA_PREVIOUS:
                runtime.sendMediaCommand("previous"); break;
            case KeyEvent.KEYCODE_MEDIA_REWIND:
                runtime.sendMediaCommand("rewind"); break;
            case KeyEvent.KEYCODE_MEDIA_FAST_FORWARD:
                runtime.sendMediaCommand("forward"); break;
            default: break;
        }
    }

    private void sendMediaCommand(String command) {
        WebView target = webView;
        if (target == null || command == null) return;
        String script = "window.PocketNativeCallbacks?.mediaControl?.(" +
            JSONObject.quote(command) + ",0);";
        target.post(() -> {
            if (webView == target && !disposed) target.evaluateJavascript(script, null);
        });
    }

    private PendingIntent mediaActionIntent(String command, int requestCode) {
        Intent intent = new Intent(activity, PocketMediaActionReceiver.class);
        intent.setAction(PocketMediaActionReceiver.ACTION_COMMAND);
        intent.putExtra(PocketMediaActionReceiver.EXTRA_COMMAND, command);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT |
            (Build.VERSION.SDK_INT >= 23 ? PendingIntent.FLAG_IMMUTABLE : 0);
        return PendingIntent.getBroadcast(activity, requestCode, intent, flags);
    }

    private long currentMediaPositionMs() {
        if (webAudioMediaMode) return Math.max(0L, webAudioPositionMs);
        long duration = currentMusicDurationMs;
        if (duration <= 0L || !initialized || disposed) return 0L;
        long elapsed = nativeGetTime(CHANNEL_MUSIC);
        if (elapsed < 0L) return Math.min(mediaPositionBaseMs, duration);
        return Math.max(0L, (mediaPositionBaseMs + elapsed) % duration);
    }

    private void updateMediaNotification() {
        if (disposed || mediaSession == null || mediaNotificationManager == null) return;
        boolean active = "playing".equals(mediaPlaybackStatus) ||
            "paused".equals(mediaPlaybackStatus) || "preparing".equals(mediaPlaybackStatus) ||
            "error".equals(mediaPlaybackStatus);
        if (!active || currentTrackTitle.isEmpty()) {
            mediaSession.setActive(false);
            mediaSession.setPlaybackState(new PlaybackState.Builder()
                .setActions(PlaybackState.ACTION_PLAY | PlaybackState.ACTION_PLAY_PAUSE)
                .setState(PlaybackState.STATE_STOPPED, 0L, 0f).build());
            mediaNotificationManager.cancel(MEDIA_NOTIFICATION_ID);
            return;
        }

        long duration = currentMusicDurationMs;
        long position = currentMediaPositionMs();
        MediaMetadata metadata = new MediaMetadata.Builder()
            .putString(MediaMetadata.METADATA_KEY_TITLE, currentTrackTitle)
            .putString(MediaMetadata.METADATA_KEY_DISPLAY_TITLE, currentTrackTitle)
            .putString(MediaMetadata.METADATA_KEY_ARTIST, "MERZKAVA POCKET")
            .putString(MediaMetadata.METADATA_KEY_ALBUM, "VINYL LIBRARY")
            .putLong(MediaMetadata.METADATA_KEY_DURATION, duration)
            .build();
        mediaSession.setMetadata(metadata);

        long actions = PlaybackState.ACTION_PLAY | PlaybackState.ACTION_PAUSE |
            PlaybackState.ACTION_PLAY_PAUSE | PlaybackState.ACTION_SKIP_TO_NEXT |
            PlaybackState.ACTION_SKIP_TO_PREVIOUS | PlaybackState.ACTION_REWIND |
            PlaybackState.ACTION_FAST_FORWARD;
        int state = "playing".equals(mediaPlaybackStatus) ? PlaybackState.STATE_PLAYING :
            "paused".equals(mediaPlaybackStatus) ? PlaybackState.STATE_PAUSED :
            "error".equals(mediaPlaybackStatus) ? PlaybackState.STATE_ERROR :
            PlaybackState.STATE_BUFFERING;
        mediaSession.setPlaybackState(new PlaybackState.Builder()
            .setActions(actions)
            .setState(state, position, state == PlaybackState.STATE_PLAYING ? 1f : 0f,
                SystemClock.elapsedRealtime())
            .build());
        mediaSession.setActive(true);

        if (Build.VERSION.SDK_INT >= 33 &&
            activity.checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            return;
        }
        Notification.Builder builder = Build.VERSION.SDK_INT >= 26
            ? new Notification.Builder(activity, MEDIA_CHANNEL_ID)
            : new Notification.Builder(activity);
        Notification.MediaStyle style = new Notification.MediaStyle()
            .setMediaSession(mediaSession.getSessionToken())
            .setShowActionsInCompactView(0, 2, 4);
        int playIcon = state == PlaybackState.STATE_PLAYING
            ? android.R.drawable.ic_media_pause : android.R.drawable.ic_media_play;
        String playLabel = state == PlaybackState.STATE_PLAYING ? "Pause" : "Play";
        builder.setSmallIcon(R.drawable.ic_notification_tv)
            .setContentTitle(currentTrackTitle)
            .setContentText("Merzkava Pocket · Vinyl Library")
            .setCategory(Notification.CATEGORY_TRANSPORT)
            .setVisibility(Notification.VISIBILITY_PUBLIC)
            .setOnlyAlertOnce(true)
            .setOngoing(state == PlaybackState.STATE_PLAYING || state == PlaybackState.STATE_BUFFERING)
            .setShowWhen(false)
            .setStyle(style)
            .addAction(android.R.drawable.ic_media_previous, "Previous track",
                mediaActionIntent("previous", MEDIA_NOTIFICATION_ID + 1))
            .addAction(android.R.drawable.ic_media_rew, "Back 10 seconds",
                mediaActionIntent("rewind", MEDIA_NOTIFICATION_ID + 2))
            .addAction(playIcon, playLabel,
                mediaActionIntent(state == PlaybackState.STATE_PLAYING ? "pause" : "play", MEDIA_NOTIFICATION_ID + 3))
            .addAction(android.R.drawable.ic_media_ff, "Forward 10 seconds",
                mediaActionIntent("forward", MEDIA_NOTIFICATION_ID + 4))
            .addAction(android.R.drawable.ic_media_next, "Next track",
                mediaActionIntent("next", MEDIA_NOTIFICATION_ID + 5));
        mediaNotificationManager.notify(MEDIA_NOTIFICATION_ID, builder.build());
    }

    private void markChannelActive(int channel, boolean active) {
        if (channel == CHANNEL_MUSIC) musicStreamActive = active;
        else if (channel == CHANNEL_VINYL_CRACKLE) ambienceStreamActive = active;
    }

    private void cancelChannelFade(int channel) {
        fadeGenerations[channel].incrementAndGet();
        synchronized (fadeLock) {
            Runnable running = fadeJobs[channel];
            if (running != null) mainHandler.removeCallbacks(running);
            fadeJobs[channel] = null;
        }
    }

    /** Delegate the complete fade ramp to CRI Tween; Java only tracks completion/cancellation. */
    private void fadeChannelTo(int channel, float target, long durationMs, Runnable onComplete) {
        if (disposed || channel < 0 || channel >= CHANNELS.length) return;
        final float end = Math.max(0f, Math.min(1f, target));
        final int duration = (int) Math.max(0L, Math.min(65535L, durationMs));
        final long token = fadeGenerations[channel].incrementAndGet();
        final Runnable completion = () -> {
            synchronized (fadeLock) {
                if (token != fadeGenerations[channel].get()) return;
                fadeJobs[channel] = null;
            }
            if (!disposed && onComplete != null) onComplete.run();
        };
        synchronized (fadeLock) {
            Runnable previous = fadeJobs[channel];
            if (previous != null) mainHandler.removeCallbacks(previous);
            fadeJobs[channel] = completion;
        }
        try {
            commands.execute(() -> {
                if (disposed || token != fadeGenerations[channel].get()) return;
                nativeFadeVolume(channel, duration, end);
            });
            mainHandler.postDelayed(completion, duration);
        } catch (RuntimeException error) {
            synchronized (fadeLock) {
                if (token == fadeGenerations[channel].get()) fadeJobs[channel] = null;
            }
            Log.w(TAG, "Could not queue CRI Tween fade for " + CHANNEL_NAMES[channel], error);
        }
    }

    public boolean seekMusicRelative(long offsetMs) {
        if (!initialized || disposed || offsetMs == 0L) return false;
        final File file = currentMusicFile;
        final AudioMetadata metadata = currentMusicMetadata;
        final long duration = currentMusicDurationMs;
        if (file == null || !file.isFile() || metadata == null || duration <= 0L ||
            (!"playing".equals(mediaPlaybackStatus) && !"paused".equals(mediaPlaybackStatus))) return false;

        final long current = currentMediaPositionMs();
        final long target = Math.max(0L, Math.min(duration - 1L, current + offsetMs));
        final boolean keepPaused = pauseRequested || musicPaused || "paused".equals(mediaPlaybackStatus);
        final long generation = generations[CHANNEL_MUSIC].incrementAndGet();
        pauseTransition.incrementAndGet();
        mediaPositionBaseMs = target;
        musicPlaybackReady = false;
        musicRequestPreparing = true;
        musicStartIssued = false;
        musicPaused = keepPaused;
        pauseRequested = keepPaused;
        cancelChannelFade(CHANNEL_MUSIC);
        publish("music", "preparing", "", generation);
        startFileAtVolume(CHANNEL_MUSIC, file, FORMAT_WAVE, metadata,
            effectiveChannelVolume(CHANNEL_MUSIC), 0f, true, target, generation, () -> {
                if (disposed || generation != generations[CHANNEL_MUSIC].get()) return;
                if (keepPaused || pauseRequested || musicPaused) {
                    commands.execute(() -> {
                        if (disposed || generation != generations[CHANNEL_MUSIC].get()) return;
                        nativePause(CHANNEL_MUSIC, true);
                        musicPaused = true;
                        pauseRequested = true;
                        musicPlaybackReady = false;
                        publish("music", "paused", "", generation);
                    });
                }
            });
        return true;
    }

    public void pauseMusic(boolean paused) {
        if (!initialized || disposed) return;
        final long transition = pauseTransition.incrementAndGet();
        if (paused) {
            pauseRequested = true;
            musicPlaybackReady = false;
            fadeChannelTo(CHANNEL_MUSIC, 0f, 170L, null);
            fadeChannelTo(CHANNEL_VINYL_CRACKLE, 0f, 170L, null);
            mainHandler.postDelayed(() -> {
                if (disposed || transition != pauseTransition.get()) return;
                commands.execute(() -> {
                    if (disposed || transition != pauseTransition.get()) return;
                    nativePause(CHANNEL_MUSIC, true);
                    nativePause(CHANNEL_VINYL_CRACKLE, true);
                    musicPaused = true;
                    musicPlaybackReady = false;
                    publish("music", "paused", "", generations[CHANNEL_MUSIC].get());
                });
            }, 185L);
            return;
        }
        pauseRequested = false;
        musicPaused = false;
        pausedByFocusLoss = false;
        musicPlaybackReady = false;
        commands.execute(() -> {
            if (disposed || transition != pauseTransition.get()) return;
            nativePause(CHANNEL_MUSIC, false);
            if (ambienceStreamActive) nativePause(CHANNEL_VINYL_CRACKLE, false);
            lastStatuses[CHANNEL_MUSIC] = -1;
            startPolling();
        });
    }

    public void stopMusic() {
        if (!initialized || disposed) return;
        pauseRequested = false;
        musicPaused = false;
        musicPlaybackReady = false;
        musicRequestPreparing = false;
        musicStartIssued = false;
        final long transition = pauseTransition.incrementAndGet();
        final long musicGeneration = generations[CHANNEL_MUSIC].incrementAndGet();
        final long ambienceGeneration = generations[CHANNEL_VINYL_CRACKLE].incrementAndGet();
        final long stylusGeneration = generations[CHANNEL_STYLUS].incrementAndGet();
        final long recordGeneration = generations[CHANNEL_RECORD].incrementAndGet();
        fadeChannelTo(CHANNEL_MUSIC, 0f, 150L, null);
        fadeChannelTo(CHANNEL_VINYL_CRACKLE, 0f, 150L, null);
        cancelChannelFade(CHANNEL_STYLUS);
        cancelChannelFade(CHANNEL_RECORD);
        mainHandler.postDelayed(() -> commands.execute(() -> {
            if (disposed || transition != pauseTransition.get() ||
                musicGeneration != generations[CHANNEL_MUSIC].get() ||
                ambienceGeneration != generations[CHANNEL_VINYL_CRACKLE].get() ||
                stylusGeneration != generations[CHANNEL_STYLUS].get() ||
                recordGeneration != generations[CHANNEL_RECORD].get()) return;
            nativeStop(CHANNEL_MUSIC);
            nativeStop(CHANNEL_VINYL_CRACKLE);
            nativeStop(CHANNEL_STYLUS);
            nativeStop(CHANNEL_RECORD);
            lastStatuses[CHANNEL_MUSIC] = 0;
            lastStatuses[CHANNEL_VINYL_CRACKLE] = 0;
            lastStatuses[CHANNEL_STYLUS] = 0;
            lastStatuses[CHANNEL_RECORD] = 0;
            markChannelActive(CHANNEL_MUSIC, false);
            markChannelActive(CHANNEL_VINYL_CRACKLE, false);
            publish("music", "idle", "", musicGeneration);
            publish("vinyl-crackle", "idle", "", ambienceGeneration);
            publish("stylus", "idle", "", stylusGeneration);
            publish("record", "idle", "", recordGeneration);
            if (!webAudioMediaMode) abandonMusicFocus();
        }), 170L);
    }

    /** Starts one of the owner-supplied RPG BGM tracks on its isolated native music player. */
    /** Starts one of the dedicated RPG BGM tracks on its isolated native music player. */
    public boolean gamePlayTrack(String trackId, boolean loop, long startTimeMs, int fadeMs, float volume) {
        if (!initialize()) return false;
        final String id = trackId == null ? "" : trackId.trim().toLowerCase(java.util.Locale.ROOT);
        final String asset = GAME_BGM_ASSETS.get(id);
        if (asset == null) {
            publish("game-music", "error", "Unknown RPG BGM track: " + id);
            return false;
        }
        final File file = new File(new File(activity.getFilesDir(), "cri-game-audio"), asset);
        if (!file.isFile() || file.length() < 32) {
            publish("game-music", "error", "RPG BGM asset is missing from the dedicated game-audio bank: " + asset);
            return false;
        }
        final String lower = asset.toLowerCase(java.util.Locale.ROOT);
        final boolean isAdx = lower.endsWith(".adx");
        final boolean isWave = lower.endsWith(".wav");
        final boolean isMp3 = lower.endsWith(".mp3");
        if (!isAdx && !isWave && !isMp3) {
            publish("game-music", "error", "Unsupported RPG BGM file type: " + asset);
            return false;
        }
        final AudioMetadata sourceMetadata;
        try {
            // WAV inputs are normalized by the MediaCodec preparation path below;
            // only ADX needs source metadata before asynchronous preparation.
            sourceMetadata = isAdx ? readAudioMetadata(file, FORMAT_ADX) : null;
        } catch (Exception error) {
            publish("game-music", "error", "Invalid RPG audio asset: " + safeMessage(error));
            return false;
        }
        gameMusicDurationMs = sourceMetadata == null ? 0L : sourceMetadata.durationMs;
        gameMusicVolume = Math.round(Math.max(0f, Math.min(1f, volume)) * 100f);
        requestMusicFocus();
        gameMusicPositionBaseMs = Math.max(0L, startTimeMs);
        final long generation = generations[GAME_CHANNEL_MUSIC].incrementAndGet();
        cancelChannelFade(GAME_CHANNEL_MUSIC);
        publish("game-music", "preparing", "", generation);
        prepareGameAudioForCri(file, GAME_CHANNEL_MUSIC, generation, new AudioPrepared() {
            @Override public void onReady(File wav, AudioMetadata metadata) {
                if (disposed || generation != generations[GAME_CHANNEL_MUSIC].get()) return;
                gameMusicDurationMs = metadata.durationMs;
                long requestedStartMs = Math.max(0L, startTimeMs);
                if (gameMusicDurationMs > 0L) requestedStartMs = Math.min(requestedStartMs, gameMusicDurationMs - 1L);
                gameMusicPositionBaseMs = requestedStartMs;
                float safeVolume = effectiveChannelVolume(GAME_CHANNEL_MUSIC);
                float initialDuck = Math.max(0f, Math.min(1f, gameMusicDuck));
                Runnable onStarted = () -> {
                    if (fadeMs > 0) fadeChannelTo(GAME_CHANNEL_MUSIC, gameMusicDuck, fadeMs, null);
                    if (gameMusicPaused || gamePausedByFocusLoss) {
                        commands.execute(() -> {
                            if (!disposed && generation == generations[GAME_CHANNEL_MUSIC].get()) nativePause(GAME_CHANNEL_MUSIC, true);
                        });
                    }
                };
                startFileAtVolume(GAME_CHANNEL_MUSIC, wav, FORMAT_WAVE, metadata, safeVolume,
                    fadeMs > 0 ? 0f : initialDuck, loop, requestedStartMs, generation, onStarted);
            }
            @Override public void onError(String message, Exception cause) {
                if (disposed || generation != generations[GAME_CHANNEL_MUSIC].get()) return;
                publish("game-music", "error", "RPG audio preparation failed: " + message, generation);
            }
        });
        return true;
    }

    /** One-shot RPG SFX on dedicated role-based game channels, independent of Pocket vinyl and app FX. */
    public boolean gamePlayEffect(String effectId, float volume) {
        if (!initialize()) return false;
        final String key = effectId == null ? "" : effectId.trim().toLowerCase(java.util.Locale.ROOT);
        if (!key.matches("[a-z0-9][a-z0-9_-]{0,63}")) return false;
        final int channel;
        if (key.startsWith("footstep-") || key.startsWith("footstep_")) channel = GAME_CHANNEL_FOOTSTEPS;
        else if ("sound_pressure".equals(key) || "thud".equals(key) || "coin".equals(key)) channel = GAME_CHANNEL_COMBAT;
        else if ("guanghuang_show_start_up".equals(key)) channel = GAME_CHANNEL_WORLD;
        else if (key.startsWith("ambience-") || key.startsWith("ambient_")) channel = GAME_CHANNEL_AMBIENCE;
        else if (key.startsWith("skill-") || key.startsWith("skill_")) channel = GAME_CHANNEL_SKILL;
        else if (key.startsWith("weapon-") || key.startsWith("weapon_")) channel = GAME_CHANNEL_WEAPON;
        else if (key.startsWith("creature-") || key.startsWith("creature_")) channel = GAME_CHANNEL_CREATURE;
        else if (key.startsWith("voice-") || key.startsWith("voice_")) channel = GAME_CHANNEL_VOICE;
        else if (key.startsWith("environment-") || key.startsWith("environment_")) channel = GAME_CHANNEL_ENVIRONMENT;
        else if (key.startsWith("cinematic-") || key.startsWith("cinematic_")) channel = GAME_CHANNEL_CINEMATIC;
        else channel = GAME_CHANNEL_UI;
        // Future cue IDs default to <cue-id>.adx; uploaded test cues use exact temporary WAV names.
        final String asset = GAME_SFX_ASSETS.containsKey(key) ? GAME_SFX_ASSETS.get(key) : key + ".adx";
        final File file = new File(new File(activity.getFilesDir(), "cri-game-audio"), asset);
        gameEffectsVolume = Math.round(Math.max(0f, Math.min(1f, volume)) * 100f);
        if (!file.isFile() || file.length() < 32) {
            publish(CHANNEL_NAMES[channel], "error", "RPG audio effect asset is missing: " + asset);
            return false;
        }
        final long generation = generations[channel].incrementAndGet();
        cancelChannelFade(channel);
        publish(CHANNEL_NAMES[channel], "preparing", "", generation);
        prepareGameAudioForCri(file, channel, generation, new AudioPrepared() {
            @Override public void onReady(File wav, AudioMetadata metadata) {
                if (disposed || generation != generations[channel].get()) return;
                startFileAtVolume(channel, wav, FORMAT_WAVE, metadata, effectiveChannelVolume(channel), 1f, false, 0L, generation, null);
            }
            @Override public void onError(String message, Exception cause) {
                if (disposed || generation != generations[channel].get()) return;
                publish(CHANNEL_NAMES[channel], "error", "RPG audio effect preparation failed: " + message, generation);
            }
        });
        return true;
    }

    public boolean gamePauseMusic(boolean paused) {
        if (!initialized || disposed) return false;
        gameMusicPaused = paused;
        final boolean effectivePause = gameMusicPaused || gamePausedByFocusLoss;
        commands.execute(() -> {
            if (disposed) return;
            nativePause(GAME_CHANNEL_MUSIC, effectivePause);
            publish("game-music", effectivePause ? "paused" : "playing", "");
        });
        return true;
    }

    public boolean gameSetMusicVolume(float value, int durationMs) {
        if (!initialized || disposed) return false;
        final float safe = Math.max(0f, Math.min(1f, value));
        gameMusicVolume = Math.round(safe * 100f);
        // The player base gain follows the Music slider. CRI Tween is reserved
        // for separate day/night mood ducking so the two controls never multiply twice.
        setChannelVolume(GAME_CHANNEL_MUSIC, effectiveChannelVolume(GAME_CHANNEL_MUSIC));
        return true;
    }

    public boolean gameSetMusicDuck(float value, int durationMs) {
        if (!initialized || disposed) return false;
        gameMusicDuck = Math.max(0f, Math.min(1f, value));
        fadeChannelTo(GAME_CHANNEL_MUSIC, gameMusicDuck, Math.max(0, durationMs), null);
        return true;
    }

    public long gameMusicPositionMs() {
        if (!initialized || disposed) return -1L;
        long elapsed = nativeGetTime(GAME_CHANNEL_MUSIC);
        if (elapsed < 0L) return gameMusicPositionBaseMs;
        long position = Math.max(0L, gameMusicPositionBaseMs + elapsed);
        if (gameMusicDurationMs > 0L) position %= gameMusicDurationMs;
        return position;
    }

    public boolean gameStopMusic(int fadeMs) {
        if (!initialized || disposed) return false;
        final long generation = generations[GAME_CHANNEL_MUSIC].incrementAndGet();
        cancelChannelFade(GAME_CHANNEL_MUSIC);
        Runnable stop = () -> commands.execute(() -> {
            if (disposed || generation != generations[GAME_CHANNEL_MUSIC].get()) return;
            nativeStop(GAME_CHANNEL_MUSIC);
            gameMusicPaused = false;
            lastStatuses[GAME_CHANNEL_MUSIC] = 0;
            publish("game-music", "idle", "", generation);
        });
        if (fadeMs > 0) fadeChannelTo(GAME_CHANNEL_MUSIC, 0f, fadeMs, stop);
        else stop.run();
        return true;
    }

    public boolean gameEnter() {
        if (!initialize()) return false;
        gameMusicDuck = 1f;
        gameMusicPaused = false;
        gamePausedByFocusLoss = false;
        gameResumeAfterFocusLoss = false;
        return true;
    }

    public void gameExit() {
        if (!initialized || disposed) return;
        gameMusicDuck = 1f;
        for (int channel : GAME_CHANNELS) {
            final long generation = generations[channel].incrementAndGet();
            cancelChannelFade(channel);
            commands.execute(() -> {
                if (disposed || generation != generations[channel].get()) return;
                nativeStop(channel);
                lastStatuses[channel] = 0;
                if (channel == GAME_CHANNEL_MUSIC) gameMusicPaused = false;
                publish(CHANNEL_NAMES[channel], "idle", "", generation);
            });
        }
        // Keep Android audio focus only when the Pocket vinyl/music domain is still active.
        if (!webAudioMediaMode && !musicStreamActive && !ambienceStreamActive) abandonMusicFocus();
    }

    public void setMasterVolume(int value) {
        masterVolume = clampPercent(value);
        for (int channel : CHANNELS) setChannelVolume(channel, effectiveChannelVolume(channel));
    }

    public void setMusicVolume(int value) {
        musicVolume = clampPercent(value);
        setChannelVolume(CHANNEL_MUSIC, effectiveChannelVolume(CHANNEL_MUSIC));
    }

    public void setAmbienceVolume(int value) {
        ambienceVolume = clampPercent(value);
        setChannelVolume(CHANNEL_VINYL_CRACKLE, effectiveChannelVolume(CHANNEL_VINYL_CRACKLE));
    }

    public void setEffectsVolume(int value) {
        effectsVolume = clampPercent(value);
        for (int channel = CHANNEL_STYLUS; channel <= CHANNEL_DOOR_RATTLE; channel++) {
            setChannelVolume(channel, effectiveChannelVolume(channel));
        }
    }

    private void setChannelVolume(int channel, float value) {
        if (!initialized || disposed) return;
        final float clamped = Math.max(0f, Math.min(1f, value));
        commands.execute(() -> {
            if (!disposed) nativeSetVolume(channel, clamped);
        });
    }

    private void stopChannel(int channel, String state) {
        generations[channel].incrementAndGet();
        cancelChannelFade(channel);
        if (!initialized || disposed) return;
        commands.execute(() -> {
            if (disposed) return;
            nativeStop(channel);
            markChannelActive(channel, false);
            lastStatuses[channel] = 0;
            publish(CHANNEL_NAMES[channel], state, "");
        });
    }

    private synchronized void startPolling() {
        if (polling || disposed) return;
        polling = true;
        mainHandler.post(pollStatus);
    }

    private final Runnable pollStatus = new Runnable() {
        @Override public void run() {
            if (disposed || !initialized) { polling = false; return; }
            commands.execute(() -> {
                if (disposed) return;
                boolean active = false;
                for (int channel : CHANNELS) {
                    final long generation = generations[channel].get();
                    int status = nativeGetStatus(channel);
                    if (generation != generations[channel].get()) continue;
                    // Mask any old player's state until this generation has actually started.
                    if (channel == CHANNEL_MUSIC && musicRequestPreparing) {
                        if (!musicStartIssued || status == 0 || status == 1) status = 1;
                        else if (status == 2 || status == 3 || status == 4) musicRequestPreparing = false;
                    }
                    if (status == 1 || status == 2) active = true;
                    if (channel == CHANNEL_MUSIC && musicRequestPreparing) active = true;
                    if (channel == CHANNEL_MUSIC || channel == CHANNEL_VINYL_CRACKLE) {
                        markChannelActive(channel, status == 1 || status == 2);
                    }
                    if (channel == CHANNEL_MUSIC) musicPlaybackReady = status == 2 && !pauseRequested && !musicPaused;
                    int completedLoops = nativeTakeLoopCycles(channel);
                    if (channel == CHANNEL_MUSIC && completedLoops > 0) {
                        publish("music", "cycle", "", generation);
                        if (status == 1 && lastStatuses[channel] == 2) status = 2;
                    }
                    final int previousStatus = lastStatuses[channel];
                    if (channel == CHANNEL_MUSIC && status == 2 && previousStatus != 2 && musicPlaybackReady) {
                        scheduleStylusContact(generation, pauseTransition.get());
                        mainHandler.postDelayed(() -> {
                            if (disposed || generation != generations[CHANNEL_MUSIC].get() ||
                                !musicPlaybackReady || pauseRequested || musicPaused) return;
                            fadeChannelTo(CHANNEL_MUSIC, 1f, 760L, null);
                        }, 820L);
                    }
                    if (status != lastStatuses[channel]) {
                        lastStatuses[channel] = status;
                        publish(CHANNEL_NAMES[channel], stateForStatus(channel, status), "", generation);
                    }
                }
                long now = SystemClock.elapsedRealtime();
                if (now - lastMediaNotificationUpdateAt >= 900L) {
                    lastMediaNotificationUpdateAt = now;
                    mainHandler.post(PocketCriAudioRuntime.this::updateMediaNotification);
                }
                if (!active) {
                    mainHandler.post(() -> {
                        synchronized (PocketCriAudioRuntime.this) {
                            polling = false;
                            mainHandler.removeCallbacks(pollStatus);
                        }
                        commands.execute(() -> {
                            if (disposed) return;
                            boolean activeAgain = musicRequestPreparing;
                            for (int channel : CHANNELS) {
                                int status = nativeGetStatus(channel);
                                if (status == 1 || status == 2) activeAgain = true;
                            }
                            if (activeAgain) startPolling();
                        });
                    });
                }
            });
            mainHandler.postDelayed(this, 120);
        }
    };

    private String stateForStatus(int channel, int status) {
        if (channel == CHANNEL_MUSIC && (musicPaused || pauseRequested)) return "paused";
        if (channel == GAME_CHANNEL_MUSIC && (gameMusicPaused || gamePausedByFocusLoss)) return "paused";
        switch (status) {
            case 1: return "preparing";
            case 2: return "playing";
            case 3: return "ended";
            case 4: return "error";
            default: return "idle";
        }
    }

    /** Request Android audio focus for browser-based Pocket playback. */
    public boolean requestWebAudioFocus() {
        if (!initialize()) return false;
        requestMusicFocus();
        return focusHeld;
    }

    /** Release focus only when neither the Pocket native channels nor RPG channels are active. */
    public void releaseWebAudioFocus() {
        if (musicStreamActive || ambienceStreamActive) return;
        if (initialized && !disposed) {
            for (int channel : GAME_CHANNELS) {
                int status = nativeGetStatus(channel);
                if (status == 1 || status == 2) return;
            }
        }
        abandonMusicFocus();
    }

    /** Keep Android's media notification/session synchronized with the Web Audio vinyl player. */
    public void updateWebAudioMediaState(String title, String state, long positionMs) {
        final String safeTitle = title == null ? "" : title.trim();
        final String safeState = state == null ? "idle" : state.trim().toLowerCase(java.util.Locale.ROOT);
        final long safePosition = Math.max(0L, positionMs);
        mainHandler.post(() -> {
            if (disposed) return;
            webAudioMediaMode = true;
            currentTrackTitle = safeTitle;
            mediaPlaybackStatus = safeState;
            webAudioPositionMs = safePosition;
            currentMusicDurationMs = 0L;
            if ("idle".equals(safeState) || "error".equals(safeState)) {
                webAudioMediaMode = false;
                currentTrackTitle = "";
                mediaPlaybackStatus = "idle";
            }
            updateMediaNotification();
        });
    }

    private void requestMusicFocus() {
        if (audioManager == null || focusHeld) return;
        if (Build.VERSION.SDK_INT >= 26) {
            AudioAttributes attributes = new AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_MEDIA)
                .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC)
                .build();
            focusRequest = new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN)
                .setAudioAttributes(attributes)
                .setWillPauseWhenDucked(true)
                .setOnAudioFocusChangeListener(focusListener)
                .build();
            int result = audioManager.requestAudioFocus(focusRequest);
            focusHeld = result == AudioManager.AUDIOFOCUS_REQUEST_GRANTED;
            if (!focusHeld) Log.w(TAG, "Audio focus was not granted; playback will remain under the system mix policy.");
        } else {
            focusHeld = audioManager.requestAudioFocus(focusListener, AudioManager.STREAM_MUSIC, AudioManager.AUDIOFOCUS_GAIN) == AudioManager.AUDIOFOCUS_REQUEST_GRANTED;
        }
    }

    private void abandonMusicFocus() {
        if (audioManager == null) return;
        if (Build.VERSION.SDK_INT >= 26 && focusRequest != null) {
            audioManager.abandonAudioFocusRequest(focusRequest);
            focusRequest = null;
        } else if (focusHeld) {
            audioManager.abandonAudioFocus(focusListener);
        }
        focusHeld = false;
    }

    private void dispatchPocketAudioFocusChange(String change) {
        WebView target = webView;
        if (target == null || change == null) return;
        String script = "window.dispatchEvent(new CustomEvent('pocket:audio-focus',{detail:{change:" +
            JSONObject.quote(change) + "}}));";
        target.post(() -> {
            if (webView == target && !disposed) target.evaluateJavascript(script, null);
        });
    }

    private void onAudioFocusChanged(int change) {
        if (change == AudioManager.AUDIOFOCUS_LOSS_TRANSIENT || change == AudioManager.AUDIOFOCUS_LOSS) {
            dispatchPocketAudioFocusChange(
                change == AudioManager.AUDIOFOCUS_LOSS_TRANSIENT ? "loss-transient" : "loss");
            resumeAfterFocusLoss = change == AudioManager.AUDIOFOCUS_LOSS_TRANSIENT &&
                !musicPaused && musicStreamActive;
            pausedByFocusLoss = true;
            gameResumeAfterFocusLoss = change == AudioManager.AUDIOFOCUS_LOSS_TRANSIENT && !gameMusicPaused;
            gamePausedByFocusLoss = true;
            if (initialized && !disposed) {
                commands.execute(() -> {
                    if (!disposed) nativePause(GAME_CHANNEL_MUSIC, true);
                });
            }
            pauseMusic(true);
        } else if (change == AudioManager.AUDIOFOCUS_GAIN) {
            dispatchPocketAudioFocusChange("gain");
            // Restore the complete CRI mix smoothly after ducking or interruption.
            fadeChannelTo(CHANNEL_STYLUS, 1f, 180L, null);
            fadeChannelTo(CHANNEL_RECORD, 1f, 180L, null);
            fadeChannelTo(CHANNEL_DOOR_CHIME, 1f, 180L, null);
            fadeChannelTo(CHANNEL_DOOR_RATTLE, 1f, 180L, null);
            if (resumeAfterFocusLoss) {
                resumeAfterFocusLoss = false;
                pausedByFocusLoss = false;
                pauseMusic(false);
            } else if (!pausedByFocusLoss) {
                fadeChannelTo(CHANNEL_MUSIC, 1f, 180L, null);
                fadeChannelTo(CHANNEL_VINYL_CRACKLE, 1f, 180L, null);
            }
            if (gameResumeAfterFocusLoss) gamePausedByFocusLoss = false;
            gameResumeAfterFocusLoss = false;
            if (initialized && !disposed) {
                final boolean effectivePause = gameMusicPaused || gamePausedByFocusLoss;
                commands.execute(() -> {
                    if (!disposed) nativePause(GAME_CHANNEL_MUSIC, effectivePause);
                });
            }
            fadeChannelTo(GAME_CHANNEL_MUSIC, gameMusicDuck, 180L, null);
        } else if (change == AudioManager.AUDIOFOCUS_LOSS_TRANSIENT_CAN_DUCK) {
            dispatchPocketAudioFocusChange("duck");
            fadeChannelTo(CHANNEL_MUSIC, 0.25f, 150L, null);
            fadeChannelTo(CHANNEL_VINYL_CRACKLE, 0.25f, 150L, null);
            fadeChannelTo(CHANNEL_STYLUS, 0.25f, 150L, null);
            fadeChannelTo(CHANNEL_RECORD, 0.25f, 150L, null);
            fadeChannelTo(CHANNEL_DOOR_CHIME, 0.25f, 150L, null);
            fadeChannelTo(CHANNEL_DOOR_RATTLE, 0.25f, 150L, null);
            fadeChannelTo(GAME_CHANNEL_MUSIC, gameMusicDuck * 0.25f, 150L, null);
        }
    }

    private int channelIndex(String channel) {
        for (int index = 0; index < CHANNEL_NAMES.length; index++) if (CHANNEL_NAMES[index].equals(channel)) return index;
        return -1;
    }

    private void publish(String channel, String state, String error) {
        int index = channelIndex(channel);
        long generation = index >= 0 ? generations[index].get() : 0L;
        publish(channel, state, error, generation);
    }

    private void publish(String channel, String state, String error, long generation) {
        if ("music".equals(channel) && !"cycle".equals(state)) {
            mediaPlaybackStatus = state == null ? "idle" : state;
            mainHandler.post(PocketCriAudioRuntime.this::updateMediaNotification);
        }
        WebView target = webView;
        if (target == null || !target.isAttachedToWindow()) return;
        final String callback = channel != null && channel.startsWith("game-") ? "gameAudioState" : "audioState";
        final String js = "window.PocketNativeCallbacks?." + callback + "?.(" +
            JSONObject.quote(channel) + "," + JSONObject.quote(state) + "," +
            JSONObject.quote(error == null ? "" : error) + "," + generation + ");";
        target.post(() -> {
            int index = channelIndex(channel);
            if (webView == target && !disposed && (index < 0 || generation == generations[index].get())) {
                target.evaluateJavascript(js, null);
            }
        });
    }

    private float effectiveChannelVolume(int channel) {
        if (channel < 0 || channel >= CHANNEL_BUSES.length) return 0f;
        final int busVolume;
        switch (CHANNEL_BUSES[channel]) {
            case BUS_MUSIC: busVolume = musicVolume; break;
            case BUS_AMBIENCE: busVolume = ambienceVolume; break;
            case BUS_MECHANICAL:
            case BUS_UI:
            case BUS_SFX: busVolume = effectsVolume; break;
            case BUS_GAME_MUSIC: busVolume = gameMusicVolume; break;
            case BUS_GAME_SFX: busVolume = gameEffectsVolume; break;
            default: busVolume = 0; break;
        }
        return volume(masterVolume) * volume(busVolume);
    }

    private static float volume(int percent) {
        return Math.max(0f, Math.min(1f, percent / 100f));
    }

    private static int clampPercent(int value) {
        return Math.max(0, Math.min(100, value));
    }

    private static String safeMessage(Exception error) {
        return error.getMessage() == null ? error.getClass().getSimpleName() : error.getMessage();
    }

    public void dispose() {
        synchronized (this) {
            if (disposed) return;
            disposed = true;
        }
        for (AtomicLong generation : generations) generation.incrementAndGet();
        for (int channel = 0; channel < fadeGenerations.length; channel++) cancelChannelFade(channel);
        mainHandler.removeCallbacks(pollStatus);
        polling = false;
        if (activeMediaRuntime == this) activeMediaRuntime = null;
        if (mediaSession != null) {
            try {
                mediaSession.setActive(false);
                mediaSession.setCallback(null);
                mediaSession.release();
            } catch (Exception ignored) {}
            mediaSession = null;
        }
        if (mediaNotificationManager != null) {
            try { mediaNotificationManager.cancel(MEDIA_NOTIFICATION_ID); } catch (Exception ignored) {}
        }
        pcmDecoder.shutdownNow();
        abandonMusicFocus();
        try {
            commands.execute(() -> {
                try {
                    if (initialized) nativeShutdown();
                } catch (Exception error) {
                    Log.e(TAG, "CRI shutdown failed", error);
                } finally {
                    initialized = false;
                    commands.shutdown();
                }
            });
        } catch (Exception ignored) {
            commands.shutdownNow();
        }
    }
}
