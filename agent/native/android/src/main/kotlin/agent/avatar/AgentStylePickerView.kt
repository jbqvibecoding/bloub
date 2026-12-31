package agent.avatar

import android.content.Context
import android.util.AttributeSet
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
    ) : AgentPanelView(context, attrs, bridge = "agentStylePicker") {
        /** Show the chosen style on a moving avatar above the list. */
        var showsPreview: Boolean = true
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

        override fun options(): JSONObject = super.options().put("preview", showsPreview)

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
    }
