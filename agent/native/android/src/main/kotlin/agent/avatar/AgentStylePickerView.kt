package agent.avatar

import android.content.Context
import android.content.res.Configuration
import android.util.AttributeSet
import android.util.Log
import android.view.MotionEvent
import org.json.JSONException
import org.json.JSONObject

/**
 * List of all art styles for the Android view system, for example for the settings of your app. Use
 * `AgentStylePicker` in Compose.
 *
 * Each entry shows the character in your shape, material and color. The list scrolls inside the view, so
 * give it a height. Call [destroy] when the screen goes away.
 */
class AgentStylePickerView
    @JvmOverloads
    constructor(
        context: Context,
        attrs: AttributeSet? = null,
    ) : AgentPageView(context, attrs, bridge = "agentStylePicker", isPageAccessible = true) {
        /** Show the chosen style on a moving avatar above the list. */
        var showsPreview: Boolean = true
            set(value) {
                if (field != value) {
                    field = value
                    scheduleUpdate()
                }
            }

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

        /** Called when someone chooses another style. [artStyle] has changed already. */
        var onPick: ((AgentArtStyle) -> Unit)? = null

        init {
            start()
        }

        override fun onInterceptTouchEvent(event: MotionEvent): Boolean {
            // A swipe scrolls the list and not what lies around it, such as a bottom sheet.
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
                .put("preview", showsPreview)
                .put("labels", readLabels() ?: JSONObject.NULL)
                .put("theme", if (darkTheme ?: isNight()) "dark" else "light")

        override fun receive(
            type: String,
            message: JSONObject,
        ) {
            val id = message.optString("artStyle")
            val style = AgentArtStyle.entries.find { it.name.lowercase() == id }

            if (type == "pick" && style != null) {
                artStyle = style
                onPick?.invoke(style)
            }
        }

        private fun readLabels(): JSONObject? =
            try {
                labels?.let(::JSONObject)
            } catch (error: JSONException) {
                Log.w("AgentAvatar", "The labels must be a JSON object.", error)
                null
            }

        private fun isNight() =
            resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK == Configuration.UI_MODE_NIGHT_YES
    }
