package com.example

import android.content.Intent
import android.os.Bundle
import androidx.activity.ComponentActivity
import com.example.ui.AgentDaemonService
import com.example.ui.MainWebViewActivity

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val daemonIntent = Intent(this, AgentDaemonService::class.java)
        try {
            startForegroundService(daemonIntent)
        } catch (_: Exception) {}

        val intent = Intent(this, MainWebViewActivity::class.java)
        startActivity(intent)
        finish()
    }
}
