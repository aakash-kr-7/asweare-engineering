package app.asweare.asweare

import android.app.Activity
import android.content.Context
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager
import android.os.SystemClock
import io.flutter.embedding.engine.FlutterEngine
import io.flutter.plugin.common.MethodChannel
import kotlin.math.sqrt

/**
 * Tells the app when the phone is shaken, only between "start" and "stop" (a photo developing in
 * the composer). It reads the accelerometer and nothing else, and keeps nothing.
 */
class ShakeBridge(private val activity: Activity) : SensorEventListener {
    private var channel: MethodChannel? = null
    private var listening = false
    private var lastShake = 0L
    private val manager get() =
        activity.applicationContext.getSystemService(Context.SENSOR_SERVICE) as SensorManager?

    fun register(engine: FlutterEngine) {
        val created = MethodChannel(engine.dartExecutor.binaryMessenger, "asweare/shake")
        created.setMethodCallHandler { call, result ->
            when (call.method) {
                "start" -> result.success(start())
                "stop" -> {
                    stop()
                    result.success(null)
                }
                else -> result.notImplemented()
            }
        }
        channel = created
    }

    private fun start(): Boolean {
        if (listening) return true
        val sensors = manager ?: return false
        val sensor = sensors.getDefaultSensor(Sensor.TYPE_ACCELEROMETER) ?: return false
        listening = sensors.registerListener(this, sensor, SensorManager.SENSOR_DELAY_UI)
        return listening
    }

    private fun stop() {
        if (!listening) return
        manager?.unregisterListener(this)
        listening = false
    }

    override fun onSensorChanged(event: SensorEvent) {
        val x = event.values[0]
        val y = event.values[1]
        val z = event.values[2]
        val force = sqrt(x * x + y * y + z * z) / SensorManager.GRAVITY_EARTH
        val now = SystemClock.elapsedRealtime()
        // A deliberate shake, at most about three a second.
        if (force > 2.3f && now - lastShake > 320) {
            lastShake = now
            channel?.invokeMethod("shake", null)
        }
    }

    override fun onAccuracyChanged(sensor: Sensor?, accuracy: Int) = Unit

    fun dispose() {
        stop()
        channel = null
    }
}
