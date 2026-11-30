package com.example.ui

import android.annotation.SuppressLint
import android.os.Bundle
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.viewinterop.AndroidView

// PWA must be served over http(s) so that its fetch()/WebSocket calls to
// /api and /ws resolve against the gateway origin. The bundled asset copy is
// only used as a fallback when the gateway is not (yet) reachable.
private const val GATEWAY_PWA_URL = "http://127.0.0.1:4096/"
private const val LOCAL_PWA_URL = "file:///android_asset/runtime/pwa/index.html"

class MainWebViewActivity : ComponentActivity() {
    private var webViewRef: WebView? = null

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent {
            MaterialTheme(
                colorScheme = darkColorScheme(
                    primary = Color(0xFF3B82F6),
                    background = Color(0xFF0D1117),
                    surface = Color(0xFF161B22)
                )
            ) {
                Surface(
                    modifier = Modifier.fillMaxSize(),
                    color = MaterialTheme.colorScheme.background
                ) {
                    MainScreen(
                        onWebViewCreated = { webViewRef = it }
                    )
                }
            }
        }
    }

    override fun onBackPressed() {
        if (webViewRef?.canGoBack() == true) {
            webViewRef?.goBack()
        } else {
            super.onBackPressed()
        }
    }
}

@SuppressLint("SetJavaScriptEnabled")
@Composable
fun MainScreen(onWebViewCreated: (WebView) -> Unit) {
    var fellBackToLocal by remember { mutableStateOf(false) }
    Box(
        modifier = Modifier
            .fillMaxSize()
            .windowInsetsPadding(WindowInsets.safeDrawing)
    ) {
        AndroidView(
            factory = { ctx ->
                WebView(ctx).apply {
                    settings.javaScriptEnabled = true
                    settings.domStorageEnabled = true
                    settings.databaseEnabled = true
                    settings.mixedContentMode = WebSettings.MIXED_CONTENT_ALWAYS_ALLOW
                    webViewClient = object : WebViewClient() {
                        // If the main-frame request to the gateway fails and we
                        // are still on an http(s) URL, fall back to the local
                        // asset copy of the PWA.
                        override fun onReceivedError(
                            view: WebView,
                            request: WebResourceRequest
                        ) {
                            if (
                                request.isForMainFrame &&
                                request.url?.scheme?.let { it == "http" || it == "https" } == true
                            ) {
                                if (!fellBackToLocal) {
                                    fellBackToLocal = true
                                    view.loadUrl(LOCAL_PWA_URL)
                                }
                            }
                        }
                    }
                    // Load the PWA served by the local gateway, falling back to
                    // the bundled asset copy if the gateway is not running.
                    loadUrl(GATEWAY_PWA_URL)
                    onWebViewCreated(this)
                }
            },
            modifier = Modifier.fillMaxSize()
        )

        // Floating Soft-Keyboard Accessory Bar docked above WindowInsets.ime
        Box(
            modifier = Modifier
                .align(Alignment.BottomCenter)
                .imePadding()
                .fillMaxWidth()
                .background(Color(0xFF161B22).copy(alpha = 0.95f))
                .padding(8.dp)
        ) {
            val keys = listOf("/", "@", "!", "Tab", "Esc", "Ctrl+C", "↑", "↓")
            LazyRow(
                horizontalArrangement = Arrangement.spacedBy(6.dp),
                modifier = Modifier.fillMaxWidth()
            ) {
                items(keys) { key ->
                    Button(
                        onClick = {
                            // Dispatch key event or action
                        },
                        colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF21262D)),
                        shape = RoundedCornerShape(6.dp),
                        contentPadding = PaddingValues(horizontal = 12.dp, vertical = 6.dp)
                    ) {
                        Text(text = key, color = Color.White, fontSize = 12.sp)
                    }
                }
            }
        }
    }
}
