package agent.avatar

import android.content.Context
import android.graphics.Path
import android.graphics.Region
import android.util.AttributeSet
import android.view.MotionEvent
import org.json.JSONArray
import org.json.JSONObject
import kotlin.math.min

/**
 * Animated avatar for the Android view system. Use `AgentAvatar` in Compose.
 *
 * The avatar draws in a transparent web view and stays square and centered. Show one live avatar per
 * screen and still images in long lists. Call [destroy] when the screen goes away.
 */
class AgentAvatarView
    @JvmOverloads
    constructor(
        context: Context,
        attrs: AttributeSet? = null,
    ) : AgentPageView(context, attrs, bridge = "agentAvatar", isPageAccessible = false) {
        /** What the agent is doing. */
        var state: AgentState = AgentState.IDLE
            set(value) {
                if (field != value) {
                    field = value
                    describe()
                    scheduleUpdate()
                }
            }

        /** Completed share of the task from 0 to 1 while working, or `null` when it is unknown. */
        var progress: Float? = null
            set(value) {
                if (field != value) {
                    field = value
                    scheduleUpdate()
                }
            }

        /** Loudness of the microphone or the voice from 0 to 1. `null` imitates a voice. */
        var level: Float? = null
            set(value) {
                if (field != value) {
                    field = value
                    sendLevel()
                }
            }

        /** Let people brush and press the body. Turn it off to pass touches to the parent. */
        var isInteractive: Boolean = true

        /** Name for assistive technology. `null` describes the state in English. */
        var accessibleName: String? = null
            set(value) {
                field = value
                describe()
            }

        /** Called after a tap on the character. */
        var onTap: (() -> Unit)? = null
            set(value) {
                field = value
                isClickable = value != null
            }

        /** Area of the character on a grid across the drawing. Empty until the page has loaded. */
        private val body = Region()

        init {
            describe()
            importantForAccessibility = IMPORTANT_FOR_ACCESSIBILITY_YES
            start()
        }

        /** Play a short reaction over the current state. */
        fun play(gesture: AgentGesture) {
            call("play", JSONObject.quote(gesture.name.lowercase()))
        }

        override fun performClick(): Boolean {
            super.performClick()
            onTap?.invoke()

            return onTap != null
        }

        override fun onInterceptTouchEvent(event: MotionEvent): Boolean {
            // Petting the character must not scroll the list around it.
            if (isInteractive && event.actionMasked == MotionEvent.ACTION_DOWN) {
                parent?.requestDisallowInterceptTouchEvent(touchesBody(event.x, event.y))
            }

            return !isInteractive
        }

        override fun options(): JSONObject =
            super
                .options()
                .put("state", state.id)
                .put("progress", progress?.takeIf { it.isFinite() } ?: JSONObject.NULL)

        override fun receive(
            type: String,
            message: JSONObject,
        ) {
            when (type) {
                "ready" -> sendLevel()
                "outline" -> message.optJSONArray("points")?.let(::readOutline)
                "tap" -> {
                    if (onTap != null) {
                        performClick()
                    }
                }
            }
        }

        private fun describe() {
            contentDescription = accessibleName ?: state.label
        }

        private fun sendLevel() {
            call("level", level?.takeIf { it.isFinite() }?.toString() ?: "null")
        }

        /** Remember the edge of the character. The points are pairs in shares of the drawing. */
        private fun readOutline(points: JSONArray) {
            val path = Path()

            for (index in 0 until points.length() step 2) {
                val x = points.optDouble(index).toFloat() * GRID
                val y = points.optDouble(index + 1).toFloat() * GRID

                if (index == 0) {
                    path.moveTo(x, y)
                } else {
                    path.lineTo(x, y)
                }
            }

            path.close()
            body.setPath(path, Region(0, 0, GRID, GRID))
        }

        /** Whether a point of this view lies on the character. */
        private fun touchesBody(
            left: Float,
            top: Float,
        ): Boolean {
            // The drawing is square and centered in the view.
            val cell = min(width, height).toFloat() / GRID
            val x = (left - width / 2f) / cell + GRID / 2
            val y = (top - height / 2f) / cell + GRID / 2

            return body.contains(x.toInt(), y.toInt())
        }

        private companion object {
            /** Number of cells along each side of the drawing. */
            const val GRID = 1000
        }
    }
