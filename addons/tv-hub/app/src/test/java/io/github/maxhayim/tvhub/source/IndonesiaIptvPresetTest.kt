package io.github.maxhayim.tvhub.source

import io.github.maxhayim.tvhub.model.SourceConfig
import io.github.maxhayim.tvhub.model.SourceType
import io.github.maxhayim.tvhub.parse.M3uParser
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class IndonesiaIptvPresetTest {
    @Test
    fun buildSourceProducesValidIndonesianFtaM3uSource() {
        val source = IndonesiaIptvPreset.buildSource()
        assertEquals(SourceType.M3U, source.type)
        assertEquals(IndonesiaIptvPreset.NAME, source.name)
        assertEquals(IndonesiaIptvPreset.URL, source.url)
        assertTrue(source.useHeaderEpg)
        assertTrue(M3uParser.isHttp(source.url))
    }

    @Test
    fun alreadyAddedMatchesCaseInsensitivelyAndIgnoresWhitespace() {
        val preset = IndonesiaIptvPreset.buildSource()
        assertFalse(IndonesiaIptvPreset.alreadyAdded(emptyList()))
        assertFalse(IndonesiaIptvPreset.alreadyAdded(listOf(
            SourceConfig(type = SourceType.XMLTV, name = "Guide", url = IndonesiaIptvPreset.URL)
        )))
        assertFalse(IndonesiaIptvPreset.alreadyAdded(listOf(
            SourceConfig(type = SourceType.M3U, name = "Other", url = "https://example.com/list.m3u")
        )))
        assertTrue(IndonesiaIptvPreset.alreadyAdded(listOf(preset)))
        assertTrue(IndonesiaIptvPreset.alreadyAdded(listOf(
            preset.copy(url = "  ${IndonesiaIptvPreset.URL.uppercase()}  ")
        )))
    }
}
