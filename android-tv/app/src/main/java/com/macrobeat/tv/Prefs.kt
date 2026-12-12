package com.macrobeat.tv

import android.content.Context

data class Server(val name: String, val host: String, val port: Int) {
    val url: String get() = "http://${hostForUrl(host)}:$port/tv?speaker=1"
    val origin: String get() = "${hostForUrl(host)}:$port"

    private fun hostForUrl(h: String) = if (h.contains(':') && !h.startsWith("[")) "[$h]" else h
}

object Prefs {
    private const val FILE = "macrobeat"
    private const val KEY_HOST = "host"
    private const val KEY_PORT = "port"
    const val DEFAULT_PORT = 5000

    fun load(context: Context): Server? {
        val p = context.getSharedPreferences(FILE, Context.MODE_PRIVATE)
        val host = p.getString(KEY_HOST, null) ?: return null
        return Server(host, host, p.getInt(KEY_PORT, DEFAULT_PORT))
    }

    fun save(context: Context, server: Server) {
        context.getSharedPreferences(FILE, Context.MODE_PRIVATE).edit()
            .putString(KEY_HOST, server.host)
            .putInt(KEY_PORT, server.port)
            .apply()
    }

    /** Parses "host", "host:port" or "http://host:port/..."; returns null if unusable. */
    fun parseAddress(input: String): Server? {
        var s = input.trim().removePrefix("http://").removePrefix("https://").substringBefore('/')
        if (s.isEmpty()) return null
        var port = DEFAULT_PORT
        val idx = s.lastIndexOf(':')
        if (idx > 0 && s.count { it == ':' } == 1) {
            port = s.substring(idx + 1).toIntOrNull() ?: return null
            s = s.substring(0, idx)
        }
        if (s.isEmpty() || port !in 1..65535) return null
        return Server(s, s, port)
    }
}
