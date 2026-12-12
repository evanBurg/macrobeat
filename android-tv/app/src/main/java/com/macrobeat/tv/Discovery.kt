package com.macrobeat.tv

import android.content.Context
import android.net.nsd.NsdManager
import android.net.nsd.NsdServiceInfo
import android.net.wifi.WifiManager
import android.os.Handler
import android.os.Looper
import java.net.Inet4Address

/** Browses `_macrobeat._tcp.` via NsdManager and reports resolved servers on the main thread. */
class Discovery(
    context: Context,
    private val onChanged: (List<Server>) -> Unit,
) {
    private val nsd = context.applicationContext.getSystemService(Context.NSD_SERVICE) as NsdManager
    private val wifi = context.applicationContext.getSystemService(Context.WIFI_SERVICE) as WifiManager
    private val main = Handler(Looper.getMainLooper())

    private var lock: WifiManager.MulticastLock? = null
    private var listener: NsdManager.DiscoveryListener? = null

    private val servers = LinkedHashMap<String, Server>()
    private val queue = ArrayDeque<NsdServiceInfo>()
    private var resolving = false

    fun start() {
        if (listener != null) return
        lock = wifi.createMulticastLock("macrobeat-nsd").apply {
            setReferenceCounted(false)
            acquire()
        }
        val l = object : NsdManager.DiscoveryListener {
            override fun onDiscoveryStarted(serviceType: String) {}
            override fun onStartDiscoveryFailed(serviceType: String, errorCode: Int) {}
            override fun onStopDiscoveryFailed(serviceType: String, errorCode: Int) {}
            override fun onDiscoveryStopped(serviceType: String) {}

            override fun onServiceFound(info: NsdServiceInfo) {
                main.post {
                    queue.addLast(info)
                    pump()
                }
            }

            override fun onServiceLost(info: NsdServiceInfo) {
                main.post {
                    if (servers.remove(info.serviceName) != null) onChanged(servers.values.toList())
                }
            }
        }
        listener = l
        try {
            nsd.discoverServices(SERVICE_TYPE, NsdManager.PROTOCOL_DNS_SD, l)
        } catch (e: Exception) {
            listener = null
        }
    }

    fun stop() {
        listener?.let {
            try {
                nsd.stopServiceDiscovery(it)
            } catch (_: Exception) {
            }
        }
        listener = null
        lock?.let { if (it.isHeld) it.release() }
        lock = null
        queue.clear()
        resolving = false
        servers.clear()
    }

    // NsdManager.resolveService allows only one in-flight resolve at a time.
    @Suppress("DEPRECATION")
    private fun pump() {
        if (resolving || listener == null) return
        val next = queue.removeFirstOrNull() ?: return
        resolving = true
        nsd.resolveService(next, object : NsdManager.ResolveListener {
            override fun onResolveFailed(info: NsdServiceInfo, errorCode: Int) {
                main.post {
                    resolving = false
                    pump()
                }
            }

            override fun onServiceResolved(info: NsdServiceInfo) {
                main.post {
                    resolving = false
                    val addr = info.host
                    if (addr != null && listener != null) {
                        val host = if (addr is Inet4Address) {
                            addr.hostAddress
                        } else {
                            addr.hostAddress?.substringBefore('%')
                        }
                        if (host != null) {
                            servers[info.serviceName] = Server(info.serviceName, host, info.port)
                            onChanged(servers.values.toList())
                        }
                    }
                    pump()
                }
            }
        })
    }

    companion object {
        const val SERVICE_TYPE = "_macrobeat._tcp."
    }
}
