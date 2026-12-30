package agent.avatar

import android.content.Context
import android.content.res.Configuration
import android.util.AttributeSet
import android.util.Log
import android.view.MotionEvent
import org.json.JSONException
import org.json.JSONObject

/**
 * What [AgentStylePickerView] and [AgentDoodlePadView] share: texts that people read, and touches that stay
 * inside.
 */
abstract class AgentPanelView internal constructor(
    context: Context,
    attrs: AttributeSet?,
    bridge: String,
) : AgentPageView(context, attrs, bridge, isPageAccessible = true) {
    /** Texts in another language as JSON, such as `{"search": "Rechercher"}`. The others stay English. */
    var labels: String? = null
        set(value) {
            if (field != value) {
                field = value
                scheduleUpdate()
            }
        }

    /** Suit a dark background. `null` follows the theme of the system. */
    var darkTheme: Boolean? = null
        set(value) {
            if (field != value) {
                field = value
                scheduleUpdate()
            }
        }

    override fun onInterceptTouchEvent(event: MotionEvent): Boolean {
        // A swipe reaches the page and not what lies around it, such as a bottom sheet.
        if (event.actionMasked == MotionEvent.ACTION_DOWN) {
            parent?.requestDisallowInterceptTouchEvent(true)
        }

        return false
    }

    override fun onConfigurationChanged(configuration: Configuration) {
        super.onConfigurationChanged(configuration)
        scheduleUpdate()
    }

    override fun options(): JSONObject =
        super
            .options()
            .put("labels", readLabels() ?: JSONObject.NULL)
            .put("theme", if (darkTheme ?: isNight()) "dark" else "light")

    /** The labels as an object. */
    internal fun readLabels(): JSONObject? =
        try {
            labels?.let(::JSONObject)
        } catch (error: JSONException) {
            Log.w("AgentAvatar", "The labels must be a JSON object.", error)
            null
        }

    private fun isNight() =
        resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK == Configuration.UI_MODE_NIGHT_YES
}
