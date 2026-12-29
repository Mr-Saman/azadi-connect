package org.azadi.connect

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Intent
import androidx.core.net.toUri
import android.os.Build
import android.os.SystemClock
import android.provider.Settings
import androidx.activity.ComponentActivity
import androidx.activity.SystemBarStyle
import androidx.activity.enableEdgeToEdge
import androidx.compose.animation.core.*
import androidx.compose.foundation.Image
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.foundation.text.KeyboardOptions
import androidx.core.graphics.drawable.toBitmap
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.foundation.selection.selectable
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.*
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.SharedFlow
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.util.Locale

class Words(val fa: Boolean) { operator fun invoke(fa: String, en: String) = if (this.fa) fa else en }
data class InstalledApp(val id: String, val label: String)
@OptIn(ExperimentalMaterial3Api::class)
@Composable fun AzadiApp(vault: Vault, messages: SharedFlow<String>, onConnect: () -> Unit, onFile: (String, String) -> Unit) {
    val context = LocalContext.current
    val data by vault.data.collectAsState()
    val tunnel by Tunnel.state.collectAsState()
    val w = Words(data.language == "fa")
    var page by rememberSaveable { mutableStateOf("home") }
    var importing by remember { mutableStateOf(false) }
    var importingBusy by remember { mutableStateOf(false) }
    var remove by remember { mutableStateOf<Profile?>(null) }
    val snack = remember { SnackbarHostState() }
    val scope = rememberCoroutineScope()
    val updater = remember { AndroidUpdater(context.applicationContext) }
    val update by updater.state.collectAsState()
    val locked = tunnel.status in listOf("connected", "connecting")
    var now by remember { mutableLongStateOf(SystemClock.elapsedRealtime()) }
    fun tell(message: String) { scope.launch { snack.showSnackbar(message, withDismissAction = true) } }
    fun save(change: (AppData) -> AppData) { scope.launch { try { withContext(Dispatchers.IO) { vault.update(change) } } catch (_: Exception) { tell(w("ذخیره‌سازی انجام نشد.", "Could not save securely.")) } } }
    fun connect() {
        if (data.profiles.none { it.id == data.selectedId }) tell(w("ابتدا یک پروفایل انتخاب کن.", "Choose a profile first."))
        else if (data.mode == "apps" && data.apps.isEmpty()) tell(w("حداقل یک برنامه انتخاب کن.", "Choose at least one application."))
        else onConnect()
    }
    fun stop() { context.startService(Intent(context, AzadiVpnService::class.java).setAction(AzadiVpnService.STOP)) }
    LaunchedEffect(data.dark) {
        val style = if (data.dark) SystemBarStyle.dark(android.graphics.Color.TRANSPARENT) else SystemBarStyle.light(android.graphics.Color.TRANSPARENT, android.graphics.Color.TRANSPARENT)
        (context as? ComponentActivity)?.enableEdgeToEdge(statusBarStyle = style, navigationBarStyle = style)
    }
    LaunchedEffect(updater) { delay(15000); runCatching { updater.check() } }
    LaunchedEffect(Unit) { messages.collect { snack.showSnackbar(it, withDismissAction = true) } }
    var previous by remember { mutableStateOf("disconnected") }
    LaunchedEffect(tunnel.status) {
        if (tunnel.status == "error") tell(w("اتصال تأیید نشد؛ جزئیات را بررسی کن.", "Connection was not verified. See diagnostics."))
        else if (tunnel.status != previous && tunnel.status == "connected") tell(w("اتصال VPN تأیید شد.", "VPN connection verified."))
        previous = tunnel.status
    }
    LaunchedEffect(locked) { while (locked) { now = SystemClock.elapsedRealtime(); delay(1000) } }
    AzadiTheme(data.dark, w.fa) {
        CompositionLocalProvider(LocalLayoutDirection provides if (w.fa) LayoutDirection.Rtl else LayoutDirection.Ltr) {
            var intro by rememberSaveable { mutableStateOf(true) }
            if (intro) {
                val reveal = remember { Animatable(0f) }
                LaunchedEffect(Unit) {
                    reveal.animateTo(1f, tween(1050, easing = FastOutSlowInEasing))
                    intro = false
                }
                Box(Modifier.fillMaxSize()) {
                    Landscape(false, intro=true)
                    Column(Modifier.fillMaxSize().padding(bottom=100.dp), verticalArrangement=Arrangement.Center, horizontalAlignment=Alignment.CenterHorizontally) {
                    Box(contentAlignment = Alignment.Center) {
                        CircularProgressIndicator(progress = { reveal.value }, modifier = Modifier.size(154.dp), color = Mint, strokeWidth = 2.dp)
                        Image(painterResource(R.drawable.ic_azadi), null, Modifier.size(112.dp).graphicsLayer {
                            alpha = reveal.value
                            scaleX = .65f + .35f * reveal.value
                            scaleY = scaleX
                        })
                    }
                    Spacer(Modifier.height(24.dp))
                    Text("AZADI CONNECT", color = Color.White, fontWeight = FontWeight.Bold, letterSpacing = 3.sp)
                }
                }
                return@CompositionLocalProvider
            }
            Scaffold(containerColor = MaterialTheme.colorScheme.background,
                topBar = {
                    KashiBar(w, language = { save { it.copy(language = if (w.fa) "en" else "fa") } },
                        theme = { save { it.copy(dark = !it.dark) } })
                },
                bottomBar = {
                    NavigationBar(containerColor = MaterialTheme.colorScheme.surface, tonalElevation = 0.dp) {
                        listOf(
                            Triple("home", R.drawable.line_grid, w("اتصال", "Connect")),
                            Triple("profiles", R.drawable.line_layers, w("پروفایل‌ها", "Profiles")),
                            Triple("apps", R.drawable.line_apps, w("برنامه‌ها", "Apps")),
                            Triple("updates", R.drawable.line_download, w("آپدیت", "Updates")),
                            Triple("settings", R.drawable.line_settings, w("تنظیمات", "Settings"))
                        ).forEach { (id, icon, label) ->
                            NavigationBarItem(selected = page == id, onClick = { page = id }, icon = {
                                BadgedBox(badge = { if (id=="updates" && update.status in listOf("available","ready")) Badge() }) {
                                    LineIcon(icon, side=22)
                                }
                            }, label = { Text(label, maxLines = 1, style = MaterialTheme.typography.labelSmall) })
                        }
                    }
                },
                snackbarHost = { SnackbarHost(snack) { item -> Snackbar(Modifier.padding(12.dp), shape = RoundedCornerShape(18.dp), action = { TextButton(onClick = { item.dismiss() }) { Text(w("بستن", "Dismiss")) } }) { Text(item.visuals.message) } } }
            ) { inset ->
                when (page) {
                    "home" -> LazyColumn(Modifier.padding(inset).fillMaxSize(), contentPadding = PaddingValues(horizontal=16.dp,vertical=10.dp), verticalArrangement = Arrangement.spacedBy(16.dp)) {
                        item {
                            Text(w("اتصال، به سبک خودت.", "Connect on your terms."), style=MaterialTheme.typography.headlineMedium, fontWeight=FontWeight.Bold)
                        }
                        item { ConnectionBanner(w, tunnel.status, locked, tunnel.country) {
                            when {
                                locked -> stop()
                                data.profiles.isEmpty() -> importing = true
                                data.profiles.none { it.id == data.selectedId } -> page="profiles"
                                data.mode == "apps" && data.apps.isEmpty() -> page="apps"
                                else -> connect()
                            }
                        } }
                        item {
                            val time = if (tunnel.status=="connected") elapsed((now-tunnel.startedAt).coerceAtLeast(0)) else "00:00:00"
                            Column(verticalArrangement=Arrangement.spacedBy(10.dp)) {
                                Row(horizontalArrangement=Arrangement.spacedBy(10.dp)) {
                                    Metric(w("دانلود","Download"), bytes(tunnel.download), R.drawable.line_arrowdown, Mint, Modifier.weight(1f))
                                    Metric(w("آپلود","Upload"), bytes(tunnel.upload), R.drawable.line_arrowup, Violet, Modifier.weight(1f))
                                }
                                Row(horizontalArrangement=Arrangement.spacedBy(10.dp)) {
                                    Metric(w("تأخیر","Latency"), tunnel.latency?.let { "$it ms" } ?: "— ms", R.drawable.line_pulse, Color(0xfff6be69), Modifier.weight(1f))
                                    Metric(w("مدت اتصال","Session"), time, R.drawable.line_clock, Color(0xffb3de69), Modifier.weight(1f))
                                }
                                if (tunnel.status=="connected" && tunnel.deadline > 0) Text(w("باقی‌مانده", "Remaining") + " · " + elapsed((tunnel.deadline - now).coerceAtLeast(0)), style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.primary)
                            }
                        }
                        if (tunnel.status=="connected") item { Panel {
                            val country = if (tunnel.country.isNotEmpty()) Locale.Builder().setRegion(tunnel.country).build().getDisplayCountry(Locale(data.language)) else w("نامشخص","Unknown")
                            Text(tunnel.profileName, fontWeight=FontWeight.Bold,maxLines=1,overflow=TextOverflow.Ellipsis)
                            Text(w("کشور خروجی","Exit country")+" · "+country+"  ↻ "+tunnel.switches,style=MaterialTheme.typography.bodySmall)
                            if (tunnel.latency == null) Text(w("مسیر پاسخ نمی‌دهد. تونل باز است.","Route unresponsive. Tunnel held open."),color=MaterialTheme.colorScheme.error)
                            Spacer(Modifier.height(12.dp))
                            LiveTraffic(tunnel,w)
                        } }
                        item {
                            Panel {
                                KashiTitle(R.drawable.line_globe,w("پروفایل اتصال","Connection profile"))
                                val selected = data.profiles.find { it.id == data.selectedId }
                                if (selected == null) {
                                    Text(w("هنوز پروفایلی نداری.", "Your first connection starts here."), style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                    OutlinedButton(onClick = { importing = true }, enabled = !locked, modifier = Modifier.fillMaxWidth()) { Icon(Icons.Default.Add, null); Text(w("افزودن پروفایل", "Add profile")) }
                                } else {
                                    Text(selected.name, fontWeight = FontWeight.SemiBold, modifier = Modifier.padding(top = 8.dp))
                                    Text(selected.server, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                                        AssistChip(onClick = { page = "profiles" }, label = { Text(selected.protocol.uppercase()) })
                                        TextButton(onClick = { page = "profiles" }, enabled = !locked) { Text(w("تغییر پروفایل", "Change profile")) }
                                    }
                                }
                            }
                        }
                        if (data.profiles.size > 1) item { Panel {
                            val count = data.profiles.find { it.id==data.selectedId }?.let { data.pool(it).size } ?: 0
                            Setting(w("اتصال هوشمند","Smart Connect"),w("دو آزمون تأخیر برای هر مسیر سازگار","Two latency checks per compatible route")+" · $count") {
                                Switch(checked=data.smart,enabled=!locked,onCheckedChange={ value -> save { it.copy(smart=value) } })
                            }
                            Setting(w("جابه‌جایی خودکار","Auto failover"),w("پس از دو خطا در همان تونل مسیر را تغییر بده.","Switch routes within the tunnel after two failed checks.")) {
                                Switch(checked=data.failover,enabled=!locked,onCheckedChange={ value -> save { it.copy(failover=value) } })
                            }
                            Text(w("حداکثر ۶ پروفایل از فهرست شخصی. برای تغییر مسیر به دو پروفایل سازگار نیاز است.","Uses up to six personal profiles. Switching requires two compatible routes."),style=MaterialTheme.typography.bodySmall)
                        } }
                        item { RoutingCard(data, locked, w, onMode = { mode -> save { it.copy(mode = mode) } }, onApps = { page = "apps" }) }
                        if (tunnel.error.isNotEmpty()) item {
                            Panel {
                                Text(w("جزئیات خطای اتصال", "Connection diagnostics"), color = MaterialTheme.colorScheme.error, fontWeight = FontWeight.Bold)
                                Text(connectionAdvice(tunnel.error,w))
                                SelectionText(tunnel.error)
                                TextButton(onClick = { context.getSystemService(ClipboardManager::class.java).setPrimaryClip(ClipData.newPlainText("Azadi diagnostics", tunnel.error)); tell(w("جزئیات کپی شد.", "Diagnostics copied.")) }) { Text(w("کپی جزئیات", "Copy diagnostics")) }
                            }
                        }
                        item { Text(w("برای ایران ❤️ · For Iran", "For Iran ❤️ · برای ایران"), Modifier.fillMaxWidth().padding(6.dp), textAlign = TextAlign.Center, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant) }
                    }
                    "profiles" -> LazyColumn(Modifier.padding(inset).fillMaxSize(), contentPadding = PaddingValues(horizontal=16.dp,vertical=10.dp), verticalArrangement = Arrangement.spacedBy(14.dp)) {
                        item { ScreenTitle(w("اتصال‌های من", "Your connections"), w("پروفایل‌ها فقط روی دستگاه رمزگذاری می‌شوند.", "Encrypted on this device. Yours to control.")) }
                        item { Button(onClick = { importing = true }, enabled = !locked, modifier = Modifier.fillMaxWidth().height(50.dp)) { Icon(Icons.Default.Add, null); Spacer(Modifier.width(8.dp)); Text(w("افزودن پروفایل", "Add a profile")) } }
                        if (data.profiles.isEmpty()) item { EmptyCard(w("از یک لینک شروع کن.", "Start with a link."), w("WireGuard، VLESS، VMess، Shadowsocks، Trojan، Hysteria2، TUIC، OpenVPN و پراکسی.", "WireGuard, VLESS, VMess, Shadowsocks, Trojan, Hysteria2, TUIC, OpenVPN and proxies.")) }
                        items(data.profiles, key = { it.id }) { p ->
                            Panel {
                                Row(verticalAlignment = Alignment.CenterVertically) {
                                    Box(Modifier.size(42.dp).background(MaterialTheme.colorScheme.primary.copy(alpha = .12f), RoundedCornerShape(13.dp)), contentAlignment = Alignment.Center) { Icon(Icons.Default.CheckCircle, null, tint = if (data.selectedId == p.id) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurfaceVariant) }
                                    Column(Modifier.weight(1f).padding(horizontal = 12.dp)) { Text(p.name, fontWeight = FontWeight.Bold); Text(p.server, style = MaterialTheme.typography.bodySmall, maxLines = 1, overflow = TextOverflow.Ellipsis, color = MaterialTheme.colorScheme.onSurfaceVariant) }
                                    IconButton(onClick = { remove = p }, enabled = !locked) { Icon(Icons.Default.Delete, w("حذف", "Delete"), tint = MaterialTheme.colorScheme.error) }
                                }
                                Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.SpaceBetween) {
                                    Text(p.protocol.uppercase(), style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.secondary)
                                    TextButton(enabled = !locked && data.selectedId != p.id, onClick = { save { it.copy(selectedId = p.id) } }) { Text(if (data.selectedId == p.id) w("انتخاب‌شده", "Selected") else w("انتخاب", "Select")) }
                                }
                            }
                        }
                    }
                    "apps" -> AppsPage(data, locked, w, Modifier.padding(inset), onToggle = { id -> save { it.copy(apps = if (id in it.apps) it.apps - id else it.apps + id) } })
                    "updates" -> LazyColumn(Modifier.padding(inset).fillMaxSize(), contentPadding = PaddingValues(horizontal=16.dp,vertical=10.dp), verticalArrangement = Arrangement.spacedBy(16.dp)) {
                        item { Text(w("مرکز به‌روزرسانی","Update center"), style=MaterialTheme.typography.headlineMedium,fontWeight=FontWeight.Bold) }
                        item { VersionCard(w) }
                        item { Panel {
                            KashiTitle(R.drawable.line_download,w("دریافت نسخهٔ جدید","Get the latest release"))
                            Text(updateText(update, w), style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.padding(vertical = 10.dp))
                            if (update.status == "downloading") {
                                LinearProgressIndicator(progress = { update.progress / 100f }, modifier = Modifier.fillMaxWidth())
                                Spacer(Modifier.height(16.dp))
                                val speed = if (update.bytesPerSecond > 0) String.format(Locale.US, "%.1f KiB/s", update.bytesPerSecond / 1024.0) else "—"
                                val eta = if (update.bytesPerSecond > 0) String.format(Locale.US, "%02d:%02d", update.secondsLeft / 60, update.secondsLeft % 60) else "—"
                                Text(w("سرعت دانلود", "Download speed") + "   " + speed)
                                Text(w("زمان باقی‌مانده", "Time remaining") + "   " + eta)
                                Spacer(Modifier.height(16.dp))
                            }
                            Button(modifier=Modifier.fillMaxWidth().heightIn(min=50.dp), shape=RoundedCornerShape(12.dp), enabled = update.status !in listOf("checking", "downloading"), onClick = {
                                scope.launch {
                                    try {
                                        when (update.status) {
                                            "available" -> updater.download()
                                            "ready" -> {
                                                if (!context.packageManager.canRequestPackageInstalls()) {
                                                    context.startActivity(Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, ("package:" + context.packageName).toUri()))
                                                    tell(w("مجوز نصب را بده و دوباره نصب را بزن.", "Allow app installation, then tap Install again."))
                                                } else context.startActivity(updater.installer())
                                            }
                                            else -> updater.check()
                                        }
                                    } catch (_: Exception) { tell(w("آپدیت تأیید نشد؛ اینترنت، فایل و امضای برنامه را بررسی کن.", "Update could not be verified. Check the network, release assets and APK signer.")) }
                                }
                            }) { LineIcon(R.drawable.line_refresh); Spacer(Modifier.width(8.dp)); Text(when (update.status) { "checking" -> w("در حال بررسی…","Checking…"); "downloading" -> w("در حال دانلود…","Downloading…"); "available" -> w("دانلود مستقیم", "Direct download"); "ready" -> w("نصب آپدیت", "Install update"); else -> w("بررسی نسخه", "Check for updates") }) }
                        } }
                        item { Panel {
                            KashiTitle(R.drawable.line_shield,w("تأیید اصالت فایل","Authenticity checks"))
                            Text(w("هش SHA-256 و امضای برنامه قبل از نصب بررسی می‌شوند.","The SHA-256 checksum and signing certificate are verified before installation."),style=MaterialTheme.typography.bodyMedium,color=MaterialTheme.colorScheme.onSurfaceVariant)
                        } }
                    }
                    else -> LazyColumn(Modifier.padding(inset).fillMaxSize(), contentPadding = PaddingValues(horizontal=16.dp,vertical=10.dp), verticalArrangement = Arrangement.spacedBy(16.dp)) {
                        item { ScreenTitle(w("به سبک خودت", "Make it yours."), w("کنترل‌های کوچک، آرامش بیشتر.", "Thoughtful controls for everyday connections.")) }
                        item { Panel {
                            Setting(w("حالت تاریک", "Dark appearance"), w("همان رنگ‌ها، متناسب با تو.", "A familiar palette, day or night.")) { Switch(checked = data.dark, onCheckedChange = { value -> save { it.copy(dark = value) } }) }
                            HorizontalDivider(color = MaterialTheme.colorScheme.outline.copy(alpha = .3f))
                            Setting(w("زبان و جهت", "Language & direction"), w("فارسی / انگلیسی", "Persian / English")) { TextButton(onClick = { save { it.copy(language = if (w.fa) "en" else "fa") } }) { Text(if (w.fa) "English" else "فارسی") } }
                        } }
                        item { Panel {
                            KashiTitle(R.drawable.line_clock,w("قطع اتصال زمان‌دار", "Session timer"))
                            Text(w("بعد از اتصال فعال کن. اندروید ممکن است زمان را در حالت صرفه‌جویی باتری کمی به تأخیر بیندازد.", "Set after connecting. Android battery saving can delay the deadline."), style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.padding(vertical = 8.dp))
                            Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) { listOf(15, 30, 60, 120).forEach { minutes -> OutlinedButton(enabled = tunnel.status == "connected", onClick = { context.startService(Intent(context, AzadiVpnService::class.java).setAction(AzadiVpnService.TIMER).putExtra("minutes", minutes)); tell(w("تایمر تنظیم شد.", "Timer updated.")) }, contentPadding = PaddingValues(horizontal = 10.dp)) { Text("$minutes " + w("د", "m"), style = MaterialTheme.typography.labelSmall) } } }
                            if (tunnel.deadline > 0) { Text(w("باقی‌مانده: ", "Remaining: ") + elapsed((tunnel.deadline - now).coerceAtLeast(0)), color = MaterialTheme.colorScheme.primary); TextButton(onClick = { context.startService(Intent(context, AzadiVpnService::class.java).setAction(AzadiVpnService.TIMER).putExtra("minutes", 0)) }) { Text(w("لغو تایمر", "Cancel timer")) } }
                        } }
                        item { Panel {
                            KashiTitle(R.drawable.line_shield,w("قفل شبکهٔ اندروید", "Android network protection"))
                            Text(w("برای جلوگیری از اتصال مستقیم، در تنظیمات VPN اندروید «VPN همیشه روشن» و «مسدودکردن اتصال بدون VPN» را فعال کن. تایمر این قفل را آزاد نمی‌کند.", "For persistent protection, enable Always-on VPN and Block connections without VPN in Android VPN settings. The timer does not release this system lock."), style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.padding(vertical = 10.dp))
                            OutlinedButton(onClick = { context.startActivity(Intent(Settings.ACTION_VPN_SETTINGS)) }) { Text(w("تنظیمات VPN اندروید", "Open Android VPN settings")) }
                        } }
                        item { Panel {
                            Text("Azadi Connect · ${BuildConfig.VERSION_NAME}", fontWeight = FontWeight.Bold)
                            Text(w("پروفایل‌ها با کلید Android Keystore رمزگذاری می‌شوند. کانفیگ‌ها به گیت‌هاب ارسال نمی‌شوند.", "Profiles are encrypted with Android Keystore. Configurations are never uploaded to GitHub."), style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.padding(vertical = 10.dp))
                            Text("sing-box 1.14.3 · GPL-3.0-or-later", style = MaterialTheme.typography.labelSmall)
                            TextButton(onClick = { context.startActivity(Intent(Intent.ACTION_VIEW, "https://github.com/Mr-Saman/azadi-connect".toUri())) }) { LineIcon(R.drawable.line_star); Spacer(Modifier.width(6.dp)); Text(w("حمایت با استار در GitHub", "Support the project on GitHub")) }
                        } }
                    }
                }
            }
            if (importing) ImportSheet(w, importingBusy, onDismiss = { if (!importingBusy) importing = false }, onFile = { user, pass -> importing = false; onFile(user, pass) }, onImport = { raw, user, pass ->
                if (!importingBusy) { importingBusy = true; scope.launch {
                    try { withContext(Dispatchers.IO) { vault.import(Profiles.import(raw, username = user, password = pass)) }; importing = false; tell(w("پروفایل‌ها اضافه شدند.", "Profiles imported.")) }
                    catch (_: Exception) { tell(w("پروفایل نامعتبر است یا گزینهٔ پشتیبانی‌نشده دارد.", "Invalid profile or unsupported options.")) }
                    finally { importingBusy = false }
                } }
            })
            remove?.let { p -> AlertDialog(onDismissRequest = { remove = null }, title = { Text(w("حذف پروفایل؟", "Remove profile?")) }, text = { Text(p.name) }, confirmButton = { TextButton(onClick = { save { old -> val remaining = old.profiles.filter { it.id != p.id }; old.copy(profiles = remaining, selectedId = if (old.selectedId == p.id) remaining.firstOrNull()?.id.orEmpty() else old.selectedId) }; remove = null }) { Text(w("حذف", "Remove")) } }, dismissButton = { TextButton(onClick = { remove = null }) { Text(w("انصراف", "Cancel")) } }) }
        }
    }
}
@Composable private fun Panel(content: @Composable ColumnScope.() -> Unit) {
    Surface(color = MaterialTheme.colorScheme.surface, shape = RoundedCornerShape(20.dp), border = androidx.compose.foundation.BorderStroke(1.dp, MaterialTheme.colorScheme.outline), modifier = Modifier.fillMaxWidth()) { Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp), content = content) }
}
@Composable private fun ScreenTitle(title: String, sub: String) { Column(Modifier.padding(bottom = 4.dp)) { Text(title, style = MaterialTheme.typography.headlineMedium, fontWeight = FontWeight.Bold); Text(sub, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.padding(top = 6.dp)) } }
@Composable private fun RoutingCard(data: AppData, locked: Boolean, w: Words, onMode: (String) -> Unit, onApps: () -> Unit) {
    Panel {
        KashiTitle(R.drawable.line_route,w("مسیریابی","Choose your route"))
        Row(Modifier.fillMaxWidth().background(MaterialTheme.colorScheme.background, RoundedCornerShape(14.dp)).padding(4.dp)) {
            listOf("system" to w("تمام دستگاه", "Entire device"), "apps" to w("برنامه‌های منتخب", "Selected apps")).forEach { (mode, label) ->
                val selected = mode == data.mode
                val ink = if (selected) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurfaceVariant
                val shape = RoundedCornerShape(12.dp)
                Box(Modifier.weight(1f).clip(shape).border(1.dp, if (selected) ink else Color.Transparent, shape)
                    .background(if (selected) ink.copy(alpha=.08f) else Color.Transparent)
                    .selectable(selected, enabled = !locked, role = androidx.compose.ui.semantics.Role.RadioButton) { onMode(mode) }
                    .heightIn(min=48.dp), contentAlignment=Alignment.Center) {
                    Text(label, color=ink, style=MaterialTheme.typography.labelLarge)
                }
            }
        }
        if (data.mode == "apps") TextButton(onClick = onApps) { Text(w("انتخاب برنامه‌ها", "Choose applications") + " · ${data.apps.size}") }
        Text(w("فقط ترافیک گرفته‌شده به VPN می‌رود؛ سرور و محدودهٔ AllowedIPs پروفایل تعیین‌کننده‌اند.", "Captured traffic uses the VPN. Server support and profile AllowedIPs still apply."), style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
    }
}
@Composable private fun Setting(title: String, detail: String, control: @Composable () -> Unit) { Row(Modifier.fillMaxWidth().padding(vertical = 8.dp), verticalAlignment = Alignment.CenterVertically) { Column(Modifier.weight(1f)) { Text(title, fontWeight = FontWeight.SemiBold); Text(detail, style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant) }; control() } }
@Composable private fun EmptyCard(title: String, sub: String) { Panel { Icon(Icons.Default.Info, null, tint = MaterialTheme.colorScheme.primary); Text(title, fontWeight = FontWeight.Bold); Text(sub, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant) } }
@Composable private fun SelectionText(text: String) { androidx.compose.foundation.text.selection.SelectionContainer { Text(text, style = MaterialTheme.typography.bodySmall, modifier = Modifier.padding(vertical = 8.dp)) } }
@Composable private fun AppsPage(data: AppData, locked: Boolean, w: Words, modifier: Modifier, onToggle: (String) -> Unit) {
    val context = LocalContext.current
    var query by rememberSaveable { mutableStateOf("") }
    var apps by remember { mutableStateOf<List<InstalledApp>?>(null) }
    LaunchedEffect(Unit) {
        apps = withContext(Dispatchers.IO) {
            context.packageManager.queryIntentActivities(Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER), 0).map { InstalledApp(it.activityInfo.packageName, it.loadLabel(context.packageManager).toString()) }.distinctBy { it.id }.filter { it.id != context.packageName }.sortedBy { it.label.lowercase() }
        }
    }
    val missing = if (apps == null) emptyList() else data.apps.filter { id -> apps!!.none { it.id == id } && id.contains(query, true) }
    val filtered = apps?.filter { it.label.contains(query, true) || it.id.contains(query, true) }.orEmpty()
    LazyColumn(modifier.fillMaxSize(), contentPadding = PaddingValues(horizontal=16.dp,vertical=10.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        item { ScreenTitle(w("مسیر هر برنامه، دست تو.", "Every app. Your choice."), w("برنامه‌های منتخب از تونل استفاده می‌کنند؛ بقیه مسیر عادی دارند.", "Selected apps use the tunnel. Others keep their normal route.")) }
        item { OutlinedTextField(query, { query = it }, Modifier.fillMaxWidth(), singleLine = true, label = { Text(w("جست‌وجوی برنامه…", "Search applications…")) }, leadingIcon = { Icon(Icons.Default.Search, null) }, shape = RoundedCornerShape(18.dp)) }
        item { Text(w("انتخاب‌شده", "Selected") + " · ${data.apps.size}", color = MaterialTheme.colorScheme.primary, style = MaterialTheme.typography.labelMedium) }
        if (apps == null) item { LinearProgressIndicator(Modifier.fillMaxWidth()) }
        items(missing, key = { "missing-" + it }) { id ->
            Panel {
                Text(id, style = MaterialTheme.typography.bodySmall, maxLines = 2, overflow = TextOverflow.Ellipsis)
                Text(w("خارج از فهرست فعلی برنامه‌ها؛ می‌توانی از انتخاب حذفش کنی.", "Not in the current app list. You can remove this saved selection."), style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                OutlinedButton(enabled = !locked, onClick = { onToggle(id) }) { Text(w("حذف انتخاب", "Remove selection")) }
            }
        }
        if (apps != null && filtered.isEmpty() && missing.isEmpty()) item { EmptyCard(w("برنامه‌ای پیدا نشد.", "No matching applications."), w("نام دیگری را امتحان کن.", "Try another app name.")) }
        items(filtered, key = { it.id }) { app ->
            Surface(shape = RoundedCornerShape(18.dp), color = MaterialTheme.colorScheme.surface, modifier = Modifier.fillMaxWidth().clickable(enabled = !locked) { onToggle(app.id) }) {
                Row(Modifier.padding(14.dp), verticalAlignment = Alignment.CenterVertically) {
                    ApplicationIcon(app)
                    Column(Modifier.weight(1f).padding(horizontal = 12.dp)) { Text(app.label, maxLines = 1, overflow = TextOverflow.Ellipsis, fontWeight = FontWeight.SemiBold); Text(app.id, maxLines = 1, overflow = TextOverflow.Ellipsis, style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant) }
                    Checkbox(checked = app.id in data.apps, onCheckedChange = { onToggle(app.id) }, enabled = !locked)
                }
            }
        }
    }
}
@OptIn(ExperimentalMaterial3Api::class)
@Composable private fun ImportSheet(w: Words, busy: Boolean, onDismiss: () -> Unit, onFile: (String, String) -> Unit, onImport: (String, String, String) -> Unit) {
    var raw by remember { mutableStateOf("") }; var user by remember { mutableStateOf("") }; var password by remember { mutableStateOf("") }
    ModalBottomSheet(onDismissRequest = onDismiss) {
        Column(Modifier.fillMaxWidth().padding(horizontal = 24.dp).imePadding(), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            Text(w("یک راه تازه برای اتصال", "A new way forward."), style = MaterialTheme.typography.headlineMedium, fontWeight = FontWeight.Bold)
            Text(w("لینک یا فایل را از ارائه‌دهندهٔ خودت بگیر.", "Bring a profile or share links from your provider."), style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            OutlinedTextField(raw, { if (it.length <= Profiles.MAX_BYTES) raw = it }, Modifier.fillMaxWidth().heightIn(min = 110.dp, max = 170.dp), label = { Text(w("لینک یا متن پیکربندی", "Share link or configuration")) }, shape = RoundedCornerShape(16.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                OutlinedTextField(user, { user = it }, Modifier.weight(1f), label = { Text(w("نام کاربری OpenVPN", "OpenVPN username")) }, singleLine = true)
                OutlinedTextField(password, { password = it }, Modifier.weight(1f), label = { Text(w("رمز OpenVPN", "OpenVPN password")) }, visualTransformation = PasswordVisualTransformation(), keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Password, autoCorrectEnabled = false), singleLine = true)
            }
            Button(onClick = { onImport(raw, user, password) }, enabled = raw.isNotBlank() && !busy, modifier = Modifier.fillMaxWidth()) { Text(w("افزودن پروفایل", "Import profiles")) }
            OutlinedButton(onClick = { onFile(user, password) }, enabled = !busy, modifier = Modifier.fillMaxWidth()) { Text(w("انتخاب فایل از دستگاه", "Choose a file")) }
            Text(w("کلیدها روی دستگاه رمزگذاری می‌شوند و آپلود نمی‌شوند.", "Keys are encrypted on this device and never uploaded."), style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.padding(bottom = 26.dp))
        }
    }
}
fun bytes(value: Long): String { if (value < 1024) return "$value B"; val i = (kotlin.math.ln(value.toDouble()) / kotlin.math.ln(1024.0)).toInt().coerceIn(1, 3); return String.format(Locale.US, "%.1f %s", value / Math.pow(1024.0, i.toDouble()), listOf("B", "KB", "MB", "GB")[i]) }
private fun elapsed(ms: Long): String { val s = ms / 1000; return String.format(Locale.US, "%02d:%02d:%02d", s / 3600, s / 60 % 60, s % 60) }
private fun updateText(s: UpdateState, w: Words) = when (s.status) {
    "checking" -> w("در حال بررسی نسخه…", "Checking for updates…")
    "current" -> w("آخرین نسخه نصب است.", "You're up to date.")
    "available" -> w("نسخهٔ جدید موجود است: ", "New release available: ") + s.version
    "unavailable" -> w("این Release هنوز فایل اندروید ندارد.", "This release has no Android APK yet.")
    "downloading" -> w("در حال دریافت: ", "Downloading: ") + s.progress + "%"
    "ready" -> w("فایل و امضای برنامه تأیید شدند.", "APK checksum and signer verified.")
    "error" -> w("دریافت یا تأیید آپدیت انجام نشد.", "Could not retrieve or verify the update.")
    else -> w("فقط APK رسمی با امضای همسان قابل نصب است.", "Only official APKs signed by the same publisher can be installed.")
}

@Composable private fun ApplicationIcon(app: InstalledApp) {
    val context = LocalContext.current
    val image by produceState<ImageBitmap?>(null, app.id) {
        value = withContext(Dispatchers.IO) { runCatching { context.packageManager.getApplicationIcon(app.id).toBitmap(80, 80).asImageBitmap() }.getOrNull() }
    }
    Box(Modifier.size(40.dp).background(MaterialTheme.colorScheme.secondary.copy(alpha = .12f), RoundedCornerShape(12.dp)), contentAlignment = Alignment.Center) {
        image?.let { Image(it, contentDescription = null, modifier = Modifier.size(34.dp).clip(RoundedCornerShape(8.dp))) }
            ?: Text(app.label.take(1).uppercase(), color = MaterialTheme.colorScheme.secondary, fontWeight = FontWeight.Bold)
    }
}
