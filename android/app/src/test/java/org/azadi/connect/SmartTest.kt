package org.azadi.connect

import org.junit.Assert.*
import org.junit.Test
import kotlinx.coroutines.runBlocking

class SmartTest {
    @Test fun smartPoolAndPreferences() {
        val p = Profiles.import("socks5://example.com:1080").single()
        val data = AppData(profiles = listOf(p, p.copy(id="other"), p.copy(id="dns", dns=listOf("1.1.1.1"))), smart=true, failover=true)
        assertEquals(data,AppData.from(data.json()))
        assertEquals(listOf(p.id,"other"),data.pool(p).map { it.id })
        assertTrue(data.pool(data.profiles.last()).isEmpty())
    }
    @Test fun ranksCompleteResponsesFirst() = runBlocking {
        assertEquals(1,bestRoute(3,-1) { i,t ->
            if (i==0 && t==HealthChecks.targets.last()) error("timeout")
            if (i==0) 1L else 20L
        })
        assertEquals(0,bestRoute(2,1) { _,_ -> 20L })
        assertNull(bestRoute(2,-1) { _,_ -> -1L })
    }
    @Test fun boundedCounters() {
        var state=TunnelState()
        repeat(50) { state=state.sample(it*300L,it*600L,1500L) }
        assertEquals(40,state.rates.size)
        assertEquals(Rate(400L,200L),state.rates.last())
        assertEquals(Rate(0L,0L),state.sample(1L,1L,1000L).rates.last())
    }
}
