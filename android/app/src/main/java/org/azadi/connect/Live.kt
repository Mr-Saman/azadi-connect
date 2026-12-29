package org.azadi.connect

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.gestures.detectHorizontalDragGestures
import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.*
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.*
import androidx.compose.ui.unit.dp
import org.json.JSONObject
import kotlin.math.*

@Composable fun ExitGlobe(country: String, description: String, modifier: Modifier) {
    val context = LocalContext.current
    val atlas = remember { context.resources.openRawResource(R.raw.atlas).bufferedReader().use { JSONObject(it.readText()) } }
    val points = remember {
        val coords = atlas.getJSONArray("points")
        FloatArray(coords.length() / 2 * 3).also { cloud ->
            for (i in 0 until coords.length() / 2) {
                val lon = Math.toRadians(coords.getDouble(i * 2))
                val lat = Math.toRadians(coords.getDouble(i * 2 + 1))
                cloud[i*3] = (sin(lon)*cos(lat)).toFloat()
                cloud[i*3+1] = sin(lat).toFloat()
                cloud[i*3+2] = (cos(lon)*cos(lat)).toFloat()
            }
        }
    }
    val markerPoint = atlas.getJSONObject("countries").optJSONArray(country)
    val longitude = Math.toRadians(markerPoint?.getDouble(0) ?: 38.0).toFloat()
    val latitude = Math.toRadians(markerPoint?.getDouble(1) ?: 22.0).toFloat()
    var spin by remember(country) { mutableFloatStateOf(0f) }
    Canvas(modifier.semantics { contentDescription = description }.pointerInput(country) {
        detectHorizontalDragGestures { _, delta -> spin -= delta * 4f / size.width }
    }) {
        val radius = size.minDimension * .43f
        val origin = this.center
        val ca = cos(longitude+spin); val sa = sin(longitude+spin)
        val cb = cos(latitude); val sb = sin(latitude)
        drawCircle(Color(0x489dffde),radius*1.1f,style=androidx.compose.ui.graphics.drawscope.Stroke(1.dp.toPx()))
        drawCircle(Brush.radialGradient(listOf(Color(0xff198e91), Color(0xff012640), Color(0xff38aeae)), radius = radius),radius)
        fun project(x: Float, y: Float, z: Float, marker: Boolean) {
            val depth = x*sa+z*ca
            val front = depth*cb+y*sb
            if (front<=0) return
            val p = origin + Offset(x*ca-z*sa, depth*sb-y*cb)*radius
            if (marker) {
                drawCircle(Color(0x60ffbe55), radius*.18f, p)
                drawCircle(Color.White, radius*.09f, p)
                drawCircle(Color(0xffffac37), radius*.065f, p)
            } else drawCircle(Color(0xff93ffdf),radius*(.005f+.006f*front),p)
        }
        for (i in points.indices step 3) project(points[i],points[i+1],points[i+2],false)
        if (markerPoint!=null) project(sin(longitude)*cb,sb,cos(longitude)*cb,true)
    }
}

@Composable fun LiveTraffic(tunnel: TunnelState, w: Words) {
    val rates = tunnel.rates
    val down = MaterialTheme.colorScheme.primary
    val up = MaterialTheme.colorScheme.tertiary
    val grid = MaterialTheme.colorScheme.outlineVariant
    val latest = rates.lastOrNull()
    Row(Modifier.fillMaxWidth(),horizontalArrangement=Arrangement.SpaceBetween) {
        Text("↓ " + bytes(latest?.down ?: 0) + "/s",color=down)
        Text("↑ " + bytes(latest?.up ?: 0) + "/s",color=up)
    }
    Canvas(Modifier.fillMaxWidth().padding(vertical=10.dp).height(66.dp).semantics {
        contentDescription = w("سرعت لحظه‌ای دریافت و ارسال","Live download and upload speeds")
    }) {
        val peak = (rates.maxOfOrNull { max(it.up,it.down) } ?: 0L).coerceAtLeast(1L)
        for (i in 0..3) drawLine(grid, Offset(0f,size.height*i/3),Offset(size.width,size.height*i/3))
        fun plot(color: Color, value: (Rate) -> Long) {
            val line = Path()
            rates.forEachIndexed { i,r ->
                val x = size.width*(40-rates.size+i)/39
                val y = size.height*(1f-value(r).toFloat()/peak)
                if (i==0) line.moveTo(x,y) else line.lineTo(x,y)
                if (i==rates.lastIndex) drawCircle(color,3.dp.toPx(),Offset(x,y))
            }
            drawPath(line,color,style=androidx.compose.ui.graphics.drawscope.Stroke(2.dp.toPx(),join=StrokeJoin.Round))
        }
        plot(down) { it.down }; plot(up) { it.up }
    }
}

fun connectionAdvice(error: String, w: Words) = when (error.substringBefore('\n')) {
    "stage=profile" -> w("پروفایل، انتخاب برنامه‌ها و مجوز VPN را بررسی کن.","Check your profile, selected apps and VPN permission.")
    "stage=core" -> w("تنظیمات پروفایل را با فایل اصلی مقایسه کن.","Compare your profile settings with the original file.")
    "stage=tunnel" -> w("مجوز VPN و تداخل با تونل دیگری را بررسی کن.","Check VPN permission and whether another VPN is running.")
    else -> w("اعتبار اشتراک، ساعت گوشی و دسترسی سرور را بررسی کن یا مسیر دیگری را امتحان کن.","Check the subscription, device clock and server availability or try another route.")
}
