package app.asweare.asweare

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import java.io.File
import java.security.KeyStore
import java.util.Calendar
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec
import org.json.JSONObject

/**
 * What is next today, for the widget. Task words outside the app (these, and the name on a running focus notice) are
 * kept sealed with a key that never leaves this phone's keystore; these are read only for today.
 */
internal class PlannerWidgetPlan(val day: String, val left: Int, private val items: List<Pair<String, String?>>) {
    /** The first thing still ahead by the phone's clock; else an untimed one; else the last one that slipped past. */
    fun ordered(now: Calendar = Calendar.getInstance()): List<Pair<String, String?>> {
        val clock = String.format(java.util.Locale.US, "%02d:%02d", now.get(Calendar.HOUR_OF_DAY), now.get(Calendar.MINUTE))
        val ahead = items.filter { it.second != null && it.second!! >= clock }.sortedBy { it.second }
        val untimed = items.filter { it.second == null }
        val past = items.filter { it.second != null && it.second!! < clock }.sortedBy { it.second }
        return ahead + untimed + past
    }

    companion object {
        private const val KEY = "asweare_widget_plan_v1"
        private fun file(context: Context) = File(context.noBackupFilesDir, "planner_widget_plan")

        private fun key(): SecretKey {
            val keys = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
            (keys.getKey(KEY, null) as? SecretKey)?.let { return it }
            return KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore").apply {
                init(
                    KeyGenParameterSpec.Builder(KEY, KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
                        .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                        .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).build()
                )
            }.generateKey()
        }

        fun write(context: Context, plan: String) {
            require(plan.length <= 8192 && parse(plan) != null)
            file(context).writeBytes(seal(plan))
        }

        fun seal(text: String): ByteArray {
            val cipher = Cipher.getInstance("AES/GCM/NoPadding").apply { init(Cipher.ENCRYPT_MODE, key()) }
            val sealed = cipher.doFinal(text.toByteArray())
            return byteArrayOf(cipher.iv.size.toByte()) + cipher.iv + sealed
        }

        fun open(bytes: ByteArray): String {
            val size = bytes[0].toInt()
            val cipher = Cipher.getInstance("AES/GCM/NoPadding").apply {
                init(Cipher.DECRYPT_MODE, key(), GCMParameterSpec(128, bytes, 1, size))
            }
            return String(cipher.doFinal(bytes, 1 + size, bytes.size - 1 - size))
        }

        fun read(context: Context): PlannerWidgetPlan? = runCatching {
            val bytes = file(context).takeIf { it.isFile }?.readBytes() ?: return null
            parse(open(bytes))
        }.getOrNull()

        private fun parse(text: String): PlannerWidgetPlan? = runCatching {
            val row = JSONObject(text)
            val day = row.getString("day").takeIf { PlannerWidgetState.validDay(it) } ?: return null
            val list = row.getJSONArray("items")
            PlannerWidgetPlan(day, row.getInt("left"), (0 until minOf(list.length(), 6)).map {
                val item = list.getJSONObject(it)
                item.getString("title") to item.optString("time").takeIf { time -> time.matches(Regex("^\\d{2}:\\d{2}$")) }
            })
        }.getOrNull()

        fun clear(context: Context) {
            file(context).delete()
        }
    }
}
