package com.example.ui

import android.content.Context
import android.system.Os
import android.util.Log
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.withContext
import okhttp3.OkHttpClient
import okhttp3.Request
import org.apache.commons.compress.archivers.tar.TarArchiveInputStream
import org.apache.commons.compress.compressors.gzip.GzipCompressorInputStream
import java.io.File
import java.io.FileOutputStream
import java.io.InputStream
import java.util.concurrent.TimeUnit

data class InstallProgress(
    val stage: String,
    val progressPercent: Int,
    val bytesDownloaded: Long,
    val totalBytes: Long,
    val isComplete: Boolean,
    val error: String? = null
)

object RootfsInstaller {
    private const val TAG = "RootfsInstaller"

    /** Written into the rootfs directory once installation has fully succeeded. */
    private const val INSTALL_MARKER = ".agentdeck_installed"

    private val _installState = MutableStateFlow(InstallProgress("Idle", 0, 0L, 0L, false, null))
    val installState: StateFlow<InstallProgress> = _installState

    /** True when a rootfs has been installed and the app can skip onboarding. */
    fun isInstalled(context: Context): Boolean =
        File(context.filesDir, "rootfs/$INSTALL_MARKER").exists()

    suspend fun installRootfs(
        context: Context,
        isUbuntu: Boolean,
        selectedAgents: List<String>,
        apiKeys: Map<String, String>
    ): Boolean = withContext(Dispatchers.IO) {
        try {
            val rootfsDir = File(context.filesDir, "rootfs")
            if (rootfsDir.exists()) {
                rootfsDir.deleteRecursively()
            }
            rootfsDir.mkdirs()

            val workspaceDir = File(context.filesDir, "workspace")
            workspaceDir.mkdirs()

            val binDir = File(context.filesDir, "bin")
            binDir.mkdirs()

            // 1. Download Rootfs Tarball
            val url = if (isUbuntu) {
                // Ubuntu Base point releases are replaced over time; 24.04.3 is
                // the current published archive (24.04.1 now returns HTTP 404).
                "https://cdimage.ubuntu.com/ubuntu-base/releases/24.04/release/ubuntu-base-24.04.3-base-arm64.tar.gz"
            } else {
                "https://dl-cdn.alpinelinux.org/alpine/v3.20/releases/aarch64/alpine-minirootfs-3.20.3-aarch64.tar.gz"
            }

            _installState.value = InstallProgress("Downloading Linux Rootfs...", 10, 0L, 0L, false)

            val client = OkHttpClient.Builder()
                .connectTimeout(30, TimeUnit.SECONDS)
                .readTimeout(15, TimeUnit.MINUTES)
                .callTimeout(30, TimeUnit.MINUTES)
                .build()
            val request = Request.Builder().url(url).build()
            val tarGzFile = File(context.cacheDir, "rootfs.tar.gz")
            var totalBytes = 0L

            client.newCall(request).execute().use { response ->
                if (!response.isSuccessful) {
                    throw Exception(
                        "Failed to download the rootfs (HTTP ${response.code}). " +
                            "Check the connection and try again."
                    )
                }
                val body = response.body ?: throw Exception("Empty response body")
                totalBytes = body.contentLength()

                body.byteStream().use { input ->
                    FileOutputStream(tarGzFile).use { output ->
                        val buffer = ByteArray(64 * 1024)
                        var bytesRead: Int
                        var downloaded: Long = 0
                        while (input.read(buffer).also { bytesRead = it } != -1) {
                            output.write(buffer, 0, bytesRead)
                            downloaded += bytesRead
                            val percent = if (totalBytes > 0) (downloaded * 50 / totalBytes).toInt() else 25
                            _installState.value = InstallProgress(
                                "Downloading Rootfs...",
                                10 + percent,
                                downloaded,
                                totalBytes,
                                false
                            )
                        }
                    }
                }
            }

            // 2. Extract Tar.gz securely (preventing zip slip, preserving permissions and symlinks)
            _installState.value = InstallProgress("Extracting Rootfs Archive...", 65, 0L, totalBytes, false)

            tarGzFile.inputStream().use { fileIn ->
                GzipCompressorInputStream(fileIn).use { gzipIn ->
                    TarArchiveInputStream(gzipIn).use { tarIn ->
                        var entry = tarIn.nextTarEntry
                        val canonicalRootPath = rootfsDir.canonicalPath
                        while (entry != null) {
                            val f = File(rootfsDir, entry.name)
                            val canonicalDestPath = f.canonicalPath
                            if (!canonicalDestPath.startsWith(canonicalRootPath)) {
                                throw SecurityException("Zip Slip vulnerability detected: ${entry.name}")
                            }

                            if (entry.isDirectory) {
                                f.mkdirs()
                            } else {
                                f.parentFile?.mkdirs()
                                if (entry.isSymbolicLink) {
                                    try {
                                        Os.symlink(entry.linkName, f.absolutePath)
                                    } catch (e: Exception) {
                                        Log.w(TAG, "Failed symlink ${entry.name} -> ${entry.linkName}: ${e.message}")
                                    }
                                } else {
                                    FileOutputStream(f).use { fos ->
                                        val buf = ByteArray(8192)
                                        var len: Int
                                        while (tarIn.read(buf).also { len = it } != -1) {
                                            fos.write(buf, 0, len)
                                        }
                                    }
                                    // Try setting permissions if possible
                                    try {
                                        val mode = entry.mode
                                        if (mode > 0) {
                                            Os.chmod(f.absolutePath, mode)
                                        }
                                    } catch (_: Exception) {}
                                }
                            }
                            entry = tarIn.nextTarEntry
                        }
                    }
                }
            }
            tarGzFile.delete()

            // 3. Write resolv.conf and hosts
            _installState.value = InstallProgress("Configuring Network & DNS...", 80, 0L, totalBytes, false)
            val etcDir = File(rootfsDir, "etc")
            etcDir.mkdirs()
            File(etcDir, "resolv.conf").writeText("nameserver 1.1.1.1\nnameserver 8.8.8.8\n")
            File(etcDir, "hosts").writeText("127.0.0.1 localhost\n::1 localhost\n")

            // 4. Copy bootstrap script and gateway from assets into rootfs /opt/agentdeck
            _installState.value = InstallProgress("Deploying Gateway & Agents...", 90, 0L, totalBytes, false)
            val optDir = File(rootfsDir, "opt/agentdeck")
            optDir.mkdirs()

            // Copy assets runtime files (bootstrap.sh, gateway, pwa)
            copyAssetFolder(context, "runtime", optDir)

            // Write environment variables config file
            val envFile = File(rootfsDir, "root/.agentdeck.env")
            envFile.parentFile?.mkdirs()
            val envContent = StringBuilder()
            envContent.append("export SELECTED_AGENTS=\"${selectedAgents.joinToString(",")}\"\n")
            for ((k, v) in apiKeys) {
                if (v.isNotBlank()) {
                    envContent.append("export $k=\"$v\"\n")
                }
            }
            envFile.writeText(envContent.toString())

            // Ensure the bundled PRoot runtime is actually present (arm64-v8a)
            ensureProotBinaries(context, binDir)

            // Mark the installation as complete so MainActivity skips onboarding
            File(rootfsDir, INSTALL_MARKER).writeText("ok")

            _installState.value = InstallProgress("Installation Complete!", 100, totalBytes, totalBytes, true)
            true
        } catch (e: Exception) {
            Log.e(TAG, "Error installing rootfs", e)
            _installState.value = InstallProgress("Installation Failed", 0, 0L, 0L, true, e.message)
            false
        }
    }

    private fun copyAssetFolder(context: Context, assetPath: String, destDir: File) {
        val assetManager = context.assets
        val assets = assetManager.list(assetPath) ?: return
        if (assets.isEmpty()) {
            // It's a file
            context.assets.open(assetPath).use { input ->
                FileOutputStream(destDir).use { output ->
                    input.copyTo(output)
                }
            }
        } else {
            // It's a directory
            destDir.mkdirs()
            for (asset in assets) {
                val subDest = File(destDir, asset)
                copyAssetFolder(context, "$assetPath/$asset", subDest)
            }
        }
    }

    private fun ensureProotBinaries(context: Context, binDir: File) {
        val proot = ProotProcessManager.prootBinary(context)
        val loader = ProotProcessManager.prootLoader(context)
        if (!proot.exists()) {
            throw IllegalStateException(
                "PRoot runtime is missing (${proot.absolutePath}). " +
                    "The installed APK does not include the arm64-v8a native libraries."
            )
        }
        Log.i(
            TAG,
            "PRoot runtime ready: proot=${proot.absolutePath} " +
                "(${proot.length()} bytes), loader present=${loader.exists()}, binDir=${binDir.absolutePath}"
        )
    }
}
