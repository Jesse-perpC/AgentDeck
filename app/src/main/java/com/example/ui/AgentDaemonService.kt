package com.example.ui

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Intent
import android.os.IBinder
import android.os.PowerManager
import androidx.core.app.NotificationCompat
import java.io.File

class AgentDaemonService : Service() {
    private var wakeLock: PowerManager.WakeLock? = null
    private var isRunning = false

    companion object {
        const val CHANNEL_ID = "AgentDeckDaemonChannel"
        const val NOTIF_ID = 1001
        const val ACTION_START = "ACTION_START"
        const val ACTION_STOP = "ACTION_STOP"
    }

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onCreate() {
        super.onCreate()
        val powerManager = getSystemService(POWER_SERVICE) as PowerManager
        wakeLock = powerManager.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "AgentDeck::DaemonWakeLock").apply {
            acquire(24 * 60 * 60 * 1000L) // 24 hours max
        }
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        val action = intent?.action
        if (action == ACTION_STOP) {
            stopForeground(true)
            stopSelf()
            return START_NOT_STICKY
        }

        createNotificationChannel()
        val notification = buildNotification()
        startForeground(NOTIF_ID, notification)

        if (!isRunning) {
            isRunning = true
            startGatewayRuntime()
        }

        return START_STICKY
    }

    private fun createNotificationChannel() {
        val channel = NotificationChannel(
            CHANNEL_ID,
            "AgentDeck Daemon Service",
            NotificationManager.IMPORTANCE_LOW
        ).apply {
            description = "Keeps PRoot Linux runtime and Agent Gateway running in background"
        }
        val manager = getSystemService(NotificationManager::class.java)
        manager?.createNotificationChannel(channel)
    }

    private fun buildNotification(): Notification {
        val notificationIntent = Intent(this, MainWebViewActivity::class.java)
        val pendingIntent = PendingIntent.getActivity(
            this, 0, notificationIntent,
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
        )

        val stopIntent = Intent(this, AgentDaemonService::class.java).apply {
            action = ACTION_STOP
        }
        val stopPendingIntent = PendingIntent.getService(
            this, 0, stopIntent,
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
        )

        return NotificationCompat.Builder(this, CHANNEL_ID)
            .setContentTitle("AgentDeck Runtime Active")
            .setContentText("Gateway listening on port 4096 (OpenCode, DeepSeek, OpenClaw, Hermes)")
            .setSmallIcon(android.R.drawable.ic_menu_manage)
            .setContentIntent(pendingIntent)
            .addAction(android.R.drawable.ic_menu_close_clear_cancel, "Stop", stopPendingIntent)
            .setOngoing(true)
            .build()
    }

    private fun startGatewayRuntime() {
        // Run bootstrap.sh if first time or start node /opt/agentdeck/gateway/server.js
        val rootfsDir = File(filesDir, "rootfs")
        val bootstrapScript = File(rootfsDir, "opt/agentdeck/bootstrap.sh")

        val commands = mutableListOf<String>()
        if (bootstrapScript.exists() && !File(rootfsDir, "root/.agentdeck_bootstrapped").exists()) {
            commands.add("bash")
            commands.add("/opt/agentdeck/bootstrap.sh")
            File(rootfsDir, "root/.agentdeck_bootstrapped").writeText("done")
        }
        // Start Node gateway server
        commands.add("node")
        commands.add("/opt/agentdeck/gateway/server.js")

        ProotProcessManager.runCommand(this, commands)
    }

    override fun onDestroy() {
        super.onDestroy()
        ProotProcessManager.stopProcess()
        try {
            wakeLock?.release()
        } catch (_: Exception) {}
    }
}
