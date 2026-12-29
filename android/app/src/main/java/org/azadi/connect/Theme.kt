package org.azadi.connect

import androidx.compose.material3.*
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.Font
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.unit.sp

// Kashi semantic surfaces, controls and Firoozeh brand scale from ui/assets/kashi-tokens.css.
val Mint = Color(0xFF4FD8CB)
val Violet = Color(0xFF93B0FF)
val Night = Color(0xFF0B0C0F)
private val Dark = darkColorScheme(
    primary = Mint, onPrimary = Color(0xFF042A29), secondary = Violet, background = Night,
    surface = Color(0xFF101216), surfaceVariant = Color(0xFF1C1F26), outline = Color(0xFF262A33),
    onBackground = Color(0xFFF6F7F9), onSurface = Color(0xFFF6F7F9), onSurfaceVariant = Color(0xFFB1B9C9),
    secondaryContainer = Color(0xFF0D3535), onSecondaryContainer = Mint, error = Color(0xFFFF8E9E))
private val Light = lightColorScheme(
    primary = Color(0xFF0B8077), onPrimary = Color.White, secondary = Color(0xFF2740ED),
    background = Color(0xFFF6F7F9), surface = Color.White, surfaceVariant = Color(0xFFEEF3FF),
    outline = Color(0xFFD5D9E2), onSurfaceVariant = Color(0xFF535D78),
    secondaryContainer = Color(0xFFC2F4EE), onSecondaryContainer = Color(0xFF0A6B65))
@Composable fun AzadiTheme(dark: Boolean, persian: Boolean, content: @Composable () -> Unit) {
    val font = if (persian) FontFamily(
        Font(R.font.kashi, androidx.compose.ui.text.font.FontWeight.Medium),
        Font(R.font.kashi_display, androidx.compose.ui.text.font.FontWeight.Bold)
    ) else FontFamily(Font(R.font.inter))
    MaterialTheme(colorScheme = if (dark) Dark else Light, typography = Typography(
        displaySmall = TextStyle(fontFamily = font, fontSize = 32.sp),
        headlineMedium = TextStyle(fontFamily = font, fontSize = 26.sp),
        titleLarge = TextStyle(fontFamily = font, fontSize = 22.sp),
        titleMedium = TextStyle(fontFamily = font, fontSize = 17.sp),
        titleSmall = TextStyle(fontFamily = font, fontSize = 14.sp),
        bodyLarge = TextStyle(fontFamily = font, fontSize = 16.sp),
        bodyMedium = TextStyle(fontFamily = font, fontSize = 14.sp),
        bodySmall = TextStyle(fontFamily = font, fontSize = 12.sp),
        labelLarge = TextStyle(fontFamily = font, fontSize = 14.sp),
        labelMedium = TextStyle(fontFamily = font, fontSize = 12.sp),
        labelSmall = TextStyle(fontFamily = font, fontSize = 11.sp)
    ), content = content)
}
