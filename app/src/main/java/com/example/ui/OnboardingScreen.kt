package com.example.ui

import android.content.Intent
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.compose.foundation.lazy.items
import kotlinx.coroutines.flow.collectLatest
import kotlinx.coroutines.launch

class OnboardingActivity : ComponentActivity() {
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
                    OnboardingScreen(
                        onInstallComplete = {
                            val intent = Intent(this, MainWebViewActivity::class.java)
                            startActivity(intent)
                            finish()
                        }
                    )
                }
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun OnboardingScreen(onInstallComplete: () -> Unit) {
    val context = androidx.compose.ui.platform.LocalContext.current
    val scope = rememberCoroutineScope()

    var isUbuntu by remember { mutableStateOf(false) }
    var installOpenCode by remember { mutableStateOf(true) }
    var installDeepSeek by remember { mutableStateOf(true) }
    var installOpenClaw by remember { mutableStateOf(true) }
    var installHermes by remember { mutableStateOf(true) }

    var openRouterKey by remember { mutableStateOf("") }
    var deepSeekKey by remember { mutableStateOf("") }
    var anthropicKey by remember { mutableStateOf("") }
    var ollamaUrl by remember { mutableStateOf("http://127.0.0.1:11434") }

    var isInstalling by remember { mutableStateOf(false) }
    var installState by remember { mutableStateOf(InstallProgress("Idle", 0, 0L, 0L, false, null)) }
    val logs by ProotProcessManager.processLogs.collectAsStateWithLifecycle(initialValue = emptyList())

    LaunchedEffect(Unit) {
        RootfsInstaller.installState.collectLatest { state ->
            installState = state
            if (state.isComplete && state.error == null) {
                // Start daemon service
                val intent = Intent(context, AgentDaemonService::class.java)
                context.startForegroundService(intent)
                onInstallComplete()
            }
        }
    }

    if (isInstalling) {
        Box(
            modifier = Modifier
                .fillMaxSize()
                .padding(24.dp),
            contentAlignment = Alignment.Center
        ) {
            Column(
                horizontalAlignment = Alignment.CenterHorizontally,
                modifier = Modifier.fillMaxWidth()
            ) {
                Text(
                    text = installState.stage,
                    color = Color.White,
                    fontSize = 20.sp,
                    fontWeight = FontWeight.Bold
                )
                Spacer(modifier = Modifier.height(16.dp))
                LinearProgressIndicator(
                    progress = { installState.progressPercent / 100f },
                    modifier = Modifier.fillMaxWidth().height(8.dp),
                    color = MaterialTheme.colorScheme.primary,
                )
                Spacer(modifier = Modifier.height(8.dp))
                Text(
                    text = "${installState.progressPercent}%",
                    color = Color.Gray,
                    fontSize = 14.sp
                )
                Spacer(modifier = Modifier.height(24.dp))
                Text(
                    text = "Live Terminal Logs:",
                    color = Color.LightGray,
                    fontWeight = FontWeight.SemiBold,
                    modifier = Modifier.align(Alignment.Start)
                )
                Spacer(modifier = Modifier.height(8.dp))
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(200.dp)
                        .background(Color(0xFF010409), RoundedCornerShape(8.dp))
                        .padding(12.dp)
                ) {
                    LazyColumn {
                        items(logs) { log ->
                            Text(
                                text = log,
                                color = Color(0xFF58A6FF),
                                fontSize = 11.sp
                            )
                        }
                    }
                }
                if (installState.error != null) {
                    Spacer(modifier = Modifier.height(16.dp))
                    Text(
                        text = "Error: ${installState.error}",
                        color = Color(0xFFF85149),
                        fontSize = 14.sp
                    )
                    Spacer(modifier = Modifier.height(16.dp))
                    Button(onClick = { isInstalling = false }) {
                        Text("Back")
                    }
                }
            }
        }
    } else {
        LazyColumn(
            modifier = Modifier
                .fillMaxSize()
                .padding(24.dp),
            verticalArrangement = Arrangement.spacedBy(16.dp)
        ) {
            item {
                Spacer(modifier = Modifier.height(24.dp))
                Text(
                    text = "AgentDeck Setup",
                    fontSize = 28.sp,
                    fontWeight = FontWeight.Bold,
                    color = Color.White
                )
                Text(
                    text = "Embedded PRoot Linux runtime & agent gateway",
                    fontSize = 14.sp,
                    color = Color.Gray
                )
            }

            item {
                Card(
                    colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
                    shape = RoundedCornerShape(12.dp)
                ) {
                    Column(modifier = Modifier.padding(16.dp)) {
                        Text(
                            text = "Choose Linux Distribution",
                            fontWeight = FontWeight.Bold,
                            color = Color.White
                        )
                        Spacer(modifier = Modifier.height(8.dp))
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            Button(
                                onClick = { isUbuntu = false },
                                modifier = Modifier.weight(1f),
                                colors = ButtonDefaults.buttonColors(
                                    containerColor = if (!isUbuntu) MaterialTheme.colorScheme.primary else Color(0xFF21262D)
                                )
                            ) {
                                Text("Alpine Lite (~15MB)")
                            }
                            Button(
                                onClick = { isUbuntu = true },
                                modifier = Modifier.weight(1f),
                                colors = ButtonDefaults.buttonColors(
                                    containerColor = if (isUbuntu) MaterialTheme.colorScheme.primary else Color(0xFF21262D)
                                )
                            ) {
                                Text("Ubuntu Full (~85MB)")
                            }
                        }
                    }
                }
            }

            item {
                Card(
                    colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
                    shape = RoundedCornerShape(12.dp)
                ) {
                    Column(modifier = Modifier.padding(16.dp)) {
                        Text(
                            text = "Select Agents to Install",
                            fontWeight = FontWeight.Bold,
                            color = Color.White
                        )
                        Spacer(modifier = Modifier.height(8.dp))
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Checkbox(checked = installOpenCode, onCheckedChange = { installOpenCode = it })
                            Text("OpenCode CLI", color = Color.White)
                        }
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Checkbox(checked = installDeepSeek, onCheckedChange = { installDeepSeek = it })
                            Text("DeepSeek Harness (dsh)", color = Color.White)
                        }
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Checkbox(checked = installOpenClaw, onCheckedChange = { installOpenClaw = it })
                            Text("OpenClaw", color = Color.White)
                        }
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Checkbox(checked = installHermes, onCheckedChange = { installHermes = it })
                            Text("Hermes Agent", color = Color.White)
                        }
                    }
                }
            }

            item {
                Card(
                    colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
                    shape = RoundedCornerShape(12.dp)
                ) {
                    Column(modifier = Modifier.padding(16.dp)) {
                        Text(
                            text = "API Keys & Provider Configuration",
                            fontWeight = FontWeight.Bold,
                            color = Color.White
                        )
                        Spacer(modifier = Modifier.height(8.dp))
                        OutlinedTextField(
                            value = openRouterKey,
                            onValueChange = { openRouterKey = it },
                            label = { Text("OpenRouter API Key") },
                            modifier = Modifier.fillMaxWidth()
                        )
                        Spacer(modifier = Modifier.height(8.dp))
                        OutlinedTextField(
                            value = deepSeekKey,
                            onValueChange = { deepSeekKey = it },
                            label = { Text("DeepSeek API Key") },
                            modifier = Modifier.fillMaxWidth()
                        )
                        Spacer(modifier = Modifier.height(8.dp))
                        OutlinedTextField(
                            value = anthropicKey,
                            onValueChange = { anthropicKey = it },
                            label = { Text("Anthropic API Key") },
                            modifier = Modifier.fillMaxWidth()
                        )
                        Spacer(modifier = Modifier.height(8.dp))
                        OutlinedTextField(
                            value = ollamaUrl,
                            onValueChange = { ollamaUrl = it },
                            label = { Text("Local Ollama URL") },
                            modifier = Modifier.fillMaxWidth()
                        )
                    }
                }
            }

            item {
                Button(
                    onClick = {
                        isInstalling = true
                        val selected = mutableListOf<String>()
                        if (installOpenCode) selected.add("opencode")
                        if (installDeepSeek) selected.add("deepseek")
                        if (installOpenClaw) selected.add("openclaw")
                        if (installHermes) selected.add("hermes")

                        val keys = mapOf(
                            "OPENROUTER_API_KEY" to openRouterKey,
                            "DEEPSEEK_API_KEY" to deepSeekKey,
                            "ANTHROPIC_API_KEY" to anthropicKey,
                            "OLLAMA_BASE_URL" to ollamaUrl
                        )

                        scope.launch {
                            RootfsInstaller.installRootfs(context, isUbuntu, selected, keys)
                        }
                    },
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(50.dp)
                ) {
                    Text("Initialize & Launch AgentDeck", fontSize = 16.sp, fontWeight = FontWeight.Bold)
                }
                Spacer(modifier = Modifier.height(32.dp))
            }
        }
    }
}
