package com.example

import android.content.Intent
import android.os.Bundle
import androidx.activity.ComponentActivity
import com.example.ui.AgentDaemonService
import com.example.ui.MainWebViewActivity
import com.example.ui.OnboardingActivity
import com.example.ui.RootfsInstaller

/**
 * Entry point: sends the user through onboarding (rootfs download + agent
 * installation) on first launch, and straight to the agent UI afterwards.
 */
class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        val nextIntent = if (RootfsInstaller.isInstalled(this)) {
            try {
                startForegroundService(Intent(this, AgentDaemonService::class.java))
            } catch (_: Exception) {
                // The service may be blocked by background-start restrictions;
                // the WebView UI still loads and the service can be started
                // from the foreground later.
            }
            Intent(this, MainWebViewActivity::class.java)
        } else {
            Intent(this, OnboardingActivity::class.java)
        }

        startActivity(nextIntent)
        finish()
    }
}
