package com.macrobeat.tv

import android.app.Activity
import android.app.AlertDialog
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.os.Bundle
import android.text.InputType
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.view.inputmethod.EditorInfo
import android.widget.ArrayAdapter
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.ListView
import android.widget.TextView
import android.widget.Toast

class PickerActivity : Activity() {

    private class Row(val label: String, val server: Server?)

    private lateinit var adapter: ArrayAdapter<Row>
    private lateinit var status: TextView
    private var discovery: Discovery? = null
    private val found = mutableListOf<Server>()

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        // Auto-connect to the last server unless the player sent us back here on purpose.
        if (savedInstanceState == null && !intent.getBooleanExtra(EXTRA_NO_AUTO, false)) {
            Prefs.load(this)?.let {
                openPlayer(it)
                return
            }
        }

        val pad = dp(48)
        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setBackgroundColor(Color.parseColor("#120B24"))
            setPadding(pad, pad, pad, pad)
        }
        root.addView(TextView(this).apply {
            text = "Macrobeat"
            setTextColor(Color.WHITE)
            textSize = 36f
        })
        status = TextView(this).apply {
            text = "Searching for Macrobeat servers on this network..."
            setTextColor(Color.parseColor("#B8A9D9"))
            textSize = 18f
            setPadding(0, dp(8), 0, dp(24))
        }
        root.addView(status)

        adapter = object : ArrayAdapter<Row>(this, android.R.layout.simple_list_item_1) {
            override fun getView(position: Int, convertView: View?, parent: ViewGroup): View {
                val v = super.getView(position, convertView, parent) as TextView
                v.text = getItem(position)?.label
                v.setTextColor(Color.WHITE)
                v.textSize = 24f
                v.gravity = Gravity.CENTER_VERTICAL
                v.setPadding(dp(16), dp(20), dp(16), dp(20))
                return v
            }
        }
        val list = ListView(this).apply {
            adapter = this@PickerActivity.adapter
            divider = null
            isFocusable = true
            setOnItemClickListener { _, _, position, _ -> onRow(this@PickerActivity.adapter.getItem(position)) }
        }
        root.addView(list, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f))
        setContentView(root)
        rebuild()
    }

    override fun onStart() {
        super.onStart()
        if (::adapter.isInitialized) {
            discovery = Discovery(this) { list ->
                found.clear()
                found.addAll(list)
                rebuild()
            }.also { it.start() }
        }
    }

    override fun onStop() {
        super.onStop()
        discovery?.stop()
        discovery = null
        found.clear()
    }

    private fun rebuild() {
        adapter.clear()
        found.forEach { adapter.add(Row("${it.name}  (${it.host}:${it.port})", it)) }
        adapter.add(Row("Enter address manually...", null))
        status.text = if (found.isEmpty()) {
            "Searching for Macrobeat servers on this network..."
        } else {
            "Select a server"
        }
    }

    private fun onRow(row: Row?) {
        if (row == null) return
        val server = row.server
        if (server != null) openPlayer(server) else promptManual()
    }

    private fun promptManual() {
        val input = EditText(this).apply {
            inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_URI
            imeOptions = EditorInfo.IME_ACTION_DONE
            hint = "192.168.1.10:${Prefs.DEFAULT_PORT}"
            Prefs.load(this@PickerActivity)?.let { setText("${it.host}:${it.port}") }
            setSingleLine()
        }
        AlertDialog.Builder(this)
            .setTitle("Server address (host:port)")
            .setView(input)
            .setPositiveButton("Connect") { _, _ ->
                val server = Prefs.parseAddress(input.text.toString())
                if (server == null) {
                    Toast.makeText(this, "Invalid address", Toast.LENGTH_SHORT).show()
                } else {
                    openPlayer(server)
                }
            }
            .setNegativeButton("Cancel", null)
            .show()
    }

    private fun openPlayer(server: Server) {
        Prefs.save(this, server)
        startActivity(Intent(this, PlayerActivity::class.java))
        finish()
    }

    private fun dp(v: Int): Int = (v * resources.displayMetrics.density).toInt()

    companion object {
        const val EXTRA_NO_AUTO = "no_auto"

        fun intent(context: Context): Intent =
            Intent(context, PickerActivity::class.java).putExtra(EXTRA_NO_AUTO, true)
    }
}
