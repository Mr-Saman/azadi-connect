package org.azadi.connect

import android.app.PendingIntent
import android.appwidget.*
import android.content.*
import android.net.VpnService
import android.os.Build
import android.os.Bundle
import android.service.quicksettings.Tile
import android.service.quicksettings.TileService
import android.widget.RemoteViews
import androidx.activity.ComponentActivity
import androidx.activity.result.contract.ActivityResultContracts
import androidx.core.content.ContextCompat

private fun active() = Tunnel.state.value.status in listOf("connecting", "connected")
private fun action(context: Context): String {
    val app = context.applicationContext as AzadiApplication
    val fa = !app.startupError && app.vault.data.value.language == "fa"
    return when {
        active() -> if (fa) "قطع اتصال" else "Disconnect"
        app.startupError || app.vault.data.value.selectedId.isEmpty() -> if (fa) "باز کردن" else "Open app"
        else -> if (fa) "اتصال" else "Connect"
    }
}

private fun shortcut(context: Context) = PendingIntent.getActivity(context, 31,
    Intent(context, ToggleActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
    PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)

class ConnectionWidget : AppWidgetProvider() {
    override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) {
        if (ids.isEmpty()) return
        val views = RemoteViews(context.packageName, R.layout.connection_widget)
        views.setTextViewText(R.id.widget_action, action(context))
        views.setOnClickPendingIntent(R.id.widget_button, shortcut(context))
        manager.updateAppWidget(ids, views)
    }
}

fun refreshControls(context: Context) {
    runCatching {
        val manager = AppWidgetManager.getInstance(context)
        ConnectionWidget().onUpdate(context,manager,manager.getAppWidgetIds(ComponentName(context,ConnectionWidget::class.java)))
    }
    runCatching { TileService.requestListeningState(context,ComponentName(context,ConnectionTile::class.java)) }
}

class ConnectionTile : TileService() {
    override fun onStartListening() {
        super.onStartListening()
        qsTile?.apply {
            state = if (active()) Tile.STATE_ACTIVE else Tile.STATE_INACTIVE
            label = getString(R.string.widget_brand)
            if (Build.VERSION.SDK_INT >= 29) subtitle = action(this@ConnectionTile)
            updateTile()
        }
    }
    // The PendingIntent overload is only available from Android 14.
    @android.annotation.SuppressLint("StartActivityAndCollapseDeprecated")
    @Suppress("DEPRECATION")
    override fun onClick() {
        super.onClick()
        unlockAndRun {
            if (Build.VERSION.SDK_INT >= 34) startActivityAndCollapse(shortcut(this))
            else startActivityAndCollapse(Intent(this,ToggleActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        }
    }
}

// Only our immutable widget intent or the system-bound tile can launch this activity.
class ToggleActivity : ComponentActivity() {
    private val consent = registerForActivityResult(ActivityResultContracts.StartActivityForResult()) {
        if (it.resultCode == RESULT_OK) connect() else finish()
    }
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        if (savedInstanceState != null) return
        val app = application as AzadiApplication
        val data = if (app.startupError) null else app.vault.data.value
        when {
            active() -> {
                startService(Intent(this,AzadiVpnService::class.java).setAction(AzadiVpnService.STOP))
                finish()
            }
            data == null || data.profiles.none { it.id == data.selectedId } || (data.mode=="apps" && data.apps.isEmpty()) -> openApp()
            else -> VpnService.prepare(this)?.let { consent.launch(it) } ?: connect()
        }
    }
    private fun connect() {
        try {
            ContextCompat.startForegroundService(this,Intent(this,AzadiVpnService::class.java))
            finish()
        } catch (_: Exception) { openApp() }
    }
    private fun openApp() {
        startActivity(Intent(this,MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP))
        finish()
    }
}
