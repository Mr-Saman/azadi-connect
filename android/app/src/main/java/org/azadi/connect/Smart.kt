package org.azadi.connect

import java.net.InetSocketAddress
import java.net.Socket
import javax.net.ssl.SSLSocket
import javax.net.ssl.SSLSocketFactory
import kotlinx.coroutines.*

fun AppData.pool(selected: Profile): List<Profile> {
    fun supported(p: Profile) = p.protocol !in listOf("wireguard", "openvpn-client") && p.dns.isEmpty()
    if (!supported(selected)) return emptyList()
    return listOf(selected) + profiles.asSequence().filter { it.id != selected.id && supported(it) }.take(5).toList()
}

suspend fun bestRoute(count: Int, skip: Int, probe: (Int, String) -> Long): Int? = coroutineScope {
    (0 until count).filter { it != skip }.map { i ->
        async(Dispatchers.IO) {
            val delays = HealthChecks.targets.mapNotNull { target ->
                ensureActive()
                try { probe(i, target).takeIf { it >= 0 } }
                catch (e: CancellationException) { throw e }
                catch (_: Exception) { null }
            }
            if (delays.isEmpty()) null else Triple(i, delays.size, delays.average())
        }
    }.awaitAll().filterNotNull().sortedWith(compareByDescending<Triple<Int, Int, Double>> { it.second }.thenBy { it.third }).firstOrNull()?.first
}

data class Rate(val down: Long, val up: Long)
fun TunnelState.sample(sent: Long, received: Long, ms: Long): TunnelState {
    if (ms <= 0 || sent < 0 || received < 0) return this
    fun speed(delta: Long) = (1000.0 * delta.coerceAtLeast(0) / ms).toLong()
    return copy(upload = sent, download = received, rates = (rates + Rate(speed(received - download), speed(sent - upload))).takeLast(40))
}

// Even in per-app mode the lookup must use the authenticated VPN outbound.
fun exitCountry(port: Int, password: String): String? {
    val auth = android.util.Base64.encodeToString("azadi:$password".toByteArray(), android.util.Base64.NO_WRAP)
    Socket(java.net.Proxy.NO_PROXY).use { socket ->
        socket.connect(InetSocketAddress("127.0.0.1", port), 2500)
        socket.soTimeout = 4500
        socket.getOutputStream().write("CONNECT 1.1.1.1:443 HTTP/1.1\r\nHost: 1.1.1.1:443\r\nProxy-Authorization: Basic $auth\r\n\r\n".toByteArray())
        val header = StringBuilder()
        while (!header.endsWith("\r\n\r\n")) {
            val byte = socket.getInputStream().read()
            check(byte >= 0 && header.length < 2048)
            header.append(byte.toChar())
        }
        check(header.startsWith("HTTP/1.1 200"))
        val factory = SSLSocketFactory.getDefault() as SSLSocketFactory
        (factory.createSocket(socket, "1.1.1.1", 443, true) as SSLSocket).use { tls ->
            tls.soTimeout = 4500
            tls.sslParameters = tls.sslParameters.apply { endpointIdentificationAlgorithm = "HTTPS" }
            tls.startHandshake()
            tls.outputStream.write("GET /cdn-cgi/trace HTTP/1.0\r\nHost: 1.1.1.1\r\nConnection: close\r\n\r\n".toByteArray())
            val response = tls.inputStream.bufferedReader().use { reader ->
                val buffer = CharArray(8192)
                var n = 0
                while (n < buffer.size) {
                    val count = reader.read(buffer, n, buffer.size - n)
                    if (count < 0) break
                    n += count
                }
                String(buffer, 0, n)
            }
            if (!response.startsWith("HTTP/1.1 200") && !response.startsWith("HTTP/1.0 200")) return null
            return Regex("(?m)^loc=([A-Z]{2})$").find(response)?.groupValues?.get(1)
        }
    }
}
