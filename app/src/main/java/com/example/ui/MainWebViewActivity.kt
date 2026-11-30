package com.example.ui

import android.annotation.SuppressLint
import android.os.Bundle
import android.webkit.WebResourceRequest
import android.webkit.WebResourceError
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
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.isActive
import kotlinx.coroutines.withContext
import java.net.HttpURLConnection
import java.net.URL

// The PWA must be served over http(s) for its fetch()/WebSocket calls to
// /api and /ws to resolve against the gateway origin. The bundled asset copy
// is shown while the local gateway is still booting.
private const val GATEWAY_PWA_URL = "http://127.0.0.1:4096/"
private const val GATEWAY_HEALTH_URL = "http://127.0.0.1:4096/health"
private const val LOCAL_PWA_URL = "file:///android_asset/runtime/pwa/index.html"
private const val GATEWAY_PROBE_INTERVAL_MS = 3_000L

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
    val webView = remember { mutableStateOf<WebView?>(null) }

    // Show the bundled PWA immediately, then switch to the gateway-served PWA
    // as soon as the local gateway answers its health check. This avoids the
    // "connection refused" flash while the daemon is still starting.
    LaunchedEffect(Unit) {
        while (isActive) {
            val view = webView.value
            if (view != null && gatewayIsUp()) {
                view.loadUrl(GATEWAY_PWA_URL)
                break
            }
            delay(GATEWAY_PROBE_INTERVAL_MS)
        }
    }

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
                        // If the gateway dies or the page fails to load, fall
                        // back to the bundled copy instead of showing an error.
                        override fun onReceivedError(
                            view: WebView,
                            request: WebResourceRequest,
                            error: WebResourceError
                        ) {
                            val scheme = request.url?.scheme ?: return
                            if (request.isForMainFrame && (scheme == "http" || scheme == "https")) {
                                view.loadUrl(LOCAL_PWA_URL)
                            }
                        }
                    }
                    loadUrl(LOCAL_PWA_URL)
                    webView.value = this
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

private suspend fun gatewayIsUp(): Boolean = withContext(Dispatchers.IO) {
    try {
        val connection = (URL(GATEWAY_HEALTH_URL).openConnection() as HttpURLConnection).apply {
            connectTimeout = 1_000
            readTimeout = 1_000
            requestMethod = "GET"
        }
        try {
            connection.responseCode == HttpURLConnection.HTTP_OK
        } finally {
            connection.disconnect()
        }
    } catch (_: Exception) {
        false
    }
}
