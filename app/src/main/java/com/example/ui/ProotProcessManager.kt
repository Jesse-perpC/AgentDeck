package com.example.ui

import android.content.Context
import android.util.Log
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.launch
import java.io.BufferedReader
import java.io.File
import java.io.InputStreamReader

object ProotProcessManager {
    private const val TAG = "ProotProcessManager"

    /** Upper bound for the in-memory console log so long sessions cannot grow unbounded. */
    private const val MAX_LOG_LINES = 400

    /** PRoot is bundled in jniLibs/arm64-v8a under a lib*.so name so that the
     *  Android installer extracts it into the exec-permitted nativeLibraryDir. */
    const val PROOT_BINARY_NAME = "libproot.so"
    const val PROOT_LOADER_NAME = "libproot-loader.so"

    private val _processLogs = MutableStateFlow<List<String>>(emptyList())
    val processLogs: StateFlow<List<String>> = _processLogs

    private var currentProcess: Process? = null

    fun prootBinary(context: Context): File =
        File(context.applicationInfo.nativeLibraryDir, PROOT_BINARY_NAME)

    fun prootLoader(context: Context): File =
        File(context.applicationInfo.nativeLibraryDir, PROOT_LOADER_NAME)

    fun isProotAvailable(context: Context): Boolean = prootBinary(context).exists()

    fun runCommand(context: Context, command: List<String>) {
        CoroutineScope(Dispatchers.IO).launch {
            try {
                val prootBin = prootBinary(context)
                val loaderBin = prootLoader(context)

                if (!prootBin.exists()) {
                    throw IllegalStateException(
                        "PRoot runtime not found at ${prootBin.absolutePath}. " +
                            "This build does not contain the arm64-v8a native runtime."
                    )
                }

                // nativeLibraryDir is normally executable already; this is a
                // best-effort guard for unusual install layouts.
                runCatching { prootBin.setExecutable(true, false) }
                if (loaderBin.exists()) {
                    runCatching { loaderBin.setExecutable(true, false) }
                }

                val rootfsDir = File(context.filesDir, "rootfs")
                val workspaceDir = File(context.filesDir, "workspace").apply { mkdirs() }
                val tmpDir = File(context.cacheDir, "proot_tmp").apply { mkdirs() }

                val cmd = mutableListOf(
                    prootBin.absolutePath,
                    "-r", rootfsDir.absolutePath,
                    "-b", "/dev",
                    "-b", "/proc",
                    "-b", "/sys",
                    "-b", "${workspaceDir.absolutePath}:/workspace",
                    "-0",
                    "-w", "/root"
                )
                cmd.addAll(command)

                val pb = ProcessBuilder(cmd)
                pb.environment().apply {
                    // On Android 10+ the loader embedded in proot cannot be
                    // executed from the app's private data directory (W^X), so
                    // always point PROOT_LOADER at the pre-extracted copy.
                    if (loaderBin.exists()) {
                        put("PROOT_LOADER", loaderBin.absolutePath)
                    }
                    put("PROOT_TMP_DIR", tmpDir.absolutePath)
                    put("HOME", "/root")
                    put("PATH", "/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin")
                    put("TERM", "xterm-256color")
                    put("LANG", "C.UTF-8")
                    put("LC_ALL", "C.UTF-8")
                }
                pb.redirectErrorStream(true)

                val process = pb.start()
                currentProcess = process

                BufferedReader(InputStreamReader(process.inputStream)).use { reader ->
                    var line: String?
                    while (reader.readLine().also { line = it } != null) {
                        line?.let { l ->
                            Log.d(TAG, l)
                            _processLogs.value = (_processLogs.value + l).takeLast(MAX_LOG_LINES)
                        }
                    }
                }
                process.waitFor()
            } catch (e: Exception) {
                Log.e(TAG, "Error running proot process", e)
                _processLogs.value =
                    (_processLogs.value + "Error: ${e.message ?: e.javaClass.simpleName}").takeLast(MAX_LOG_LINES)
            } finally {
                currentProcess = null
            }
        }
    }

    fun stopProcess() {
        val process = currentProcess ?: return
        currentProcess = null
        try {
            process.destroy()
            if (!process.waitFor(3, java.util.concurrent.TimeUnit.SECONDS)) {
                process.destroyForcibly()
            }
        } catch (e: Exception) {
            Log.e(TAG, "Error stopping process", e)
        }
    }
}
