package org.azadi.connect

import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.*
import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.*
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.imageResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.*

private val card = RoundedCornerShape(20.dp)
private val control = RoundedCornerShape(12.dp)

@Composable fun LineIcon(res: Int, tint: Color = LocalContentColor.current, side: Int = 20) {
    Icon(painterResource(res), null, Modifier.size(side.dp), tint = tint)
}

// Work in physical coordinates so that the mountain, poppies and lettering never mirror.
@Composable fun BoxScope.Landscape(active: Boolean, intro: Boolean = false) {
    val sky by animateColorAsState(if (active) Color(0xff184688) else Color(0xff003633), tween(850), label = "sky")
    Box(Modifier.matchParentSize().background(Brush.linearGradient(listOf(sky, Color(0xff0f706d), Color(0xff032c3b)))))
    val tile = ImageBitmap.imageResource(R.drawable.tile)
    Canvas(Modifier.matchParentSize()) {
        val step = 54.dp.roundToPx()
        for (x in 0..size.width.toInt() step step) for (y in 0..size.height.toInt() step step)
            drawImage(tile, dstOffset = IntOffset(x,y), dstSize = IntSize(step,step), alpha = .7f)
    }
    val motion = rememberInfiniteTransition(label = "sunlight")
    val light by motion.animateFloat(.09f,.25f,infiniteRepeatable(tween(3700),RepeatMode.Reverse),label="sun")
    Canvas(Modifier.matchParentSize()) {
        val center = androidx.compose.ui.geometry.Offset(size.width*.23f, size.height-size.width*.25f)
        drawCircle(Brush.radialGradient(listOf(Color(0xffffefb8).copy(alpha=light),Color.Transparent),center,size.width*.42f),size.width*.42f,center)
    }
    Image(painterResource(R.drawable.damavand), null, Modifier.align(Alignment.BottomCenter).fillMaxWidth().aspectRatio(680f/300), contentScale=ContentScale.FillBounds)
    if (intro) Box(Modifier.matchParentSize().background(Brush.verticalGradient(listOf(Color(0xcc02172e),Color.Transparent))))
}

@Composable fun ConnectionBanner(w: Words, status: String, locked: Boolean, country: String, click: () -> Unit) {
    val up = status == "connected"
    val busy = status == "connecting"
    Box(Modifier.fillMaxWidth().clip(card).border(1.dp,Color.White.copy(alpha=.12f),card)) {
        Landscape(up)
        ExitGlobe(country,w("کشور خروجی تقریبی","Approximate exit country"), Modifier.align(Alignment.CenterEnd).fillMaxWidth(.44f).aspectRatio(1f))
        Column(Modifier.fillMaxWidth().padding(20.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Box(Modifier.size(9.dp).background(when(status) {
                    "error" -> Color(0xffff8890)
                    "connected" -> Color(0xff8affdb)
                    else -> Color(0xffffcb72)
                }, CircleShape))
                Text(w("وضعیت اتصال","CONNECTION STATUS"), color=Color(0xffd0fff7), style=MaterialTheme.typography.labelMedium)
            }
            Text(when {
                up -> w("متصل است","Connected")
                busy -> w("در حال بررسی","Verifying…")
                status=="error" -> w("خطای اتصال","Check connection")
                else -> w("قطع است","Disconnected")
            }, color=Color.White, fontWeight=FontWeight.Bold, fontSize=if(w.fa) 35.sp else 28.sp,
                lineHeight=44.sp, modifier=Modifier.padding(vertical=4.dp))
            Button(onClick=click, shape=control, colors=ButtonDefaults.buttonColors(containerColor=Color.White,contentColor=Color(0xff08534f)),
                modifier=Modifier.heightIn(min=48.dp)) {
                if(busy) CircularProgressIndicator(Modifier.size(18.dp), color=Color(0xff08534f),strokeWidth=2.dp)
                else LineIcon(R.drawable.line_power)
                Spacer(Modifier.width(10.dp))
                Text(if(locked) w("قطع اتصال","Disconnect") else w("اتصال","Connect now"),fontWeight=FontWeight.Bold)
            }
            Spacer(Modifier.fillMaxWidth().aspectRatio(2.42f))
        }
    }
}

@Composable fun Metric(title:String, value:String, icon:Int, accent:Color, modifier:Modifier) {
    val colors = MaterialTheme.colorScheme
    val ink = if(colors.background.luminance()>.5f) lerp(accent, Color.Black,.42f) else accent
    Surface(modifier,shape=RoundedCornerShape(16.dp),color=colors.surface,border=BorderStroke(1.dp,colors.outline)) {
        Row(Modifier.padding(12.dp),verticalAlignment=Alignment.CenterVertically,horizontalArrangement=Arrangement.spacedBy(10.dp)) {
            Box(Modifier.size(36.dp).background(ink.copy(alpha=.13f),control), contentAlignment=Alignment.Center) {
                LineIcon(icon,ink,19)
            }
            Column(Modifier.weight(1f)) {
                Text(title,color=colors.onSurfaceVariant,style=MaterialTheme.typography.labelMedium)
                CompositionLocalProvider(LocalLayoutDirection provides LayoutDirection.Ltr) {
                    Text(value,fontWeight=FontWeight.Bold,style=MaterialTheme.typography.titleSmall,maxLines=1,overflow=TextOverflow.Ellipsis)
                }
            }
        }
    }
}

@Composable fun KashiTitle(icon:Int, label:String) {
    Row(verticalAlignment=Alignment.CenterVertically, horizontalArrangement=Arrangement.spacedBy(9.dp)) {
        LineIcon(icon, MaterialTheme.colorScheme.primary)
        Text(label,style=MaterialTheme.typography.titleMedium,fontWeight=FontWeight.Bold)
    }
}

@Composable fun KashiBar(w:Words, language:()->Unit, theme:()->Unit) {
    Row(Modifier.fillMaxWidth().statusBarsPadding().padding(horizontal=18.dp, vertical=10.dp),
        verticalAlignment=Alignment.CenterVertically,horizontalArrangement=Arrangement.spacedBy(10.dp)) {
        Image(painterResource(R.drawable.ic_azadi),null,Modifier.size(44.dp))
        Column(Modifier.weight(1f)) {
            Text(w("آزادی کانکت","Azadi Connect"),fontWeight=FontWeight.Bold,fontSize=18.sp)
            Text("AZADI  /  "+BuildConfig.VERSION_NAME,style=MaterialTheme.typography.labelSmall,
                color=MaterialTheme.colorScheme.onSurfaceVariant,letterSpacing=1.2.sp)
        }
        Surface(onClick=theme,shape=control,border=BorderStroke(1.dp,MaterialTheme.colorScheme.outline)) {
            Box(Modifier.size(44.dp), contentAlignment=Alignment.Center) {
                Icon(painterResource(R.drawable.line_sun),w("تغییر ظاهر","Switch theme"),Modifier.size(20.dp))
            }
        }
        Surface(onClick=language,shape=control,border=BorderStroke(1.dp,MaterialTheme.colorScheme.outline)) {
            Box(Modifier.size(44.dp), contentAlignment=Alignment.Center) {
                Text(if(w.fa)"EN" else "فا",style=MaterialTheme.typography.labelLarge,fontWeight=FontWeight.Bold)
            }
        }
    }
}

@Composable fun VersionCard(w:Words) {
    Box(Modifier.fillMaxWidth().clip(card)) {
        Landscape(false)
        Column(Modifier.padding(20.dp)) {
            Text(w("نسخهٔ نصب‌شده","INSTALLED VERSION"),color=Color.White,style=MaterialTheme.typography.labelMedium)
            Text("v"+BuildConfig.VERSION_NAME,color=Color.White,fontWeight=FontWeight.Bold,fontSize=32.sp)
            Spacer(Modifier.fillMaxWidth().aspectRatio(2.45f))
        }
        Image(painterResource(R.drawable.ic_azadi),null,Modifier.align(Alignment.TopEnd).padding(20.dp).size(56.dp))
    }
}
