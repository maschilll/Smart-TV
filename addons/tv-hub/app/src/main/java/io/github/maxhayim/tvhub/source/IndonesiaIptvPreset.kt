package io.github.maxhayim.tvhub.source

import io.github.maxhayim.tvhub.model.SourceConfig
import io.github.maxhayim.tvhub.model.SourceType

/**
 * One-click preset for legal, publicly listed Indonesian free-to-air IPTV channels
 * curated by iptv-org (https://github.com/iptv-org/iptv).
 */
object IndonesiaIptvPreset {
    const val LABEL = "TV Nasional Indonesia (FTA / iptv-org)"
    const val NAME = "TV Nasional Indonesia (FTA)"
    const val URL = "https://iptv-org.github.io/iptv/countries/id.m3u"

    fun buildSource(): SourceConfig = SourceConfig(
        type = SourceType.M3U,
        name = NAME,
        url = URL,
        useHeaderEpg = true,
    )

    fun alreadyAdded(sources: List<SourceConfig>): Boolean =
        sources.any { it.type == SourceType.M3U && it.url.trim().equals(URL, ignoreCase = true) }
}
