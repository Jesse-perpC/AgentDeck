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

    private val _processLogs = MutableStateFlow<List<String>>(emptyList())
    val processLogs: StateFlow<List<String>> = _processLogs

    private var currentProcess: Process? = null

    fun runCommand(context: Context, command: List<String>) {
        CoroutineScope(Dispatchers.IO).launch {
            try {
                val nativeLibDir = context.applicationInfo.nativeLibraryDir
                val rootfsDir = File(context.filesDir, "rootfs")
                val workspaceDir = File(context.filesDir, "workspace")
                val prootBin = File(nativeLibDir, "libproot.so")
                val loaderBin = File(nativeLibDir, "libproot-loader.so")

                val prootExecutable = if (prootBin.exists()) prootBin.absolutePath else "proot"

                val cmd = mutableListOf(
                    prootExecutable,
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
                pb.environment()["PROOT_LOADER"] = if (loaderBin.exists()) loaderBin.absolutePath else ""
                pb.environment()["LD_LIBRARY_PATH"] = nativeLibDir
                pb.environment()["PROOT_TMP_DIR"] = File(context.cacheDir, "proot_tmp").absolutePath
                pb.environment()["HOME"] = "/root"
                pb.environment()["PATH"] = "/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin"
                pb.redirectErrorStream(true)

                val process = pb.start()
                currentProcess = process

                BufferedReader(InputStreamReader(process.inputStream)).use { reader ->
                    var line: String?
                    while (reader.readLine().also { line = it } != null) {
                        line?.let { l ->
                            Log.d(TAG, l)
                            val currentList = _processLogs.value.toMutableList()
                            if (currentList.size > 200) currentList.removeAt(0)
                            currentList.add(l)
                            _processLogs.value = currentList
                        }
                    }
                }
                process.waitFor()
            } catch (e: Exception) {
                Log.e(TAG, "Error running proot process", e)
                val currentList = _processLogs.value.toMutableList()
                currentList.add("Error: ${e.message}")
                _processLogs.value = currentList
            }
        }
    }

    fun stopProcess() {
        try {
            currentProcess?.destroy()
            currentProcess = null
        } catch (e: Exception) {
            Log.e(TAG, "Error stopping process", e)
        }
    }
}
