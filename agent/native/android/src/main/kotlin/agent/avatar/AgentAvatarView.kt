package agent.avatar

import android.annotation.SuppressLint
import android.content.Context
import android.graphics.Color
import android.graphics.Path
import android.graphics.Region
import android.os.Handler
import android.os.Looper
import android.util.AttributeSet
import android.util.Log
import android.view.MotionEvent
import android.view.View
import android.webkit.JavascriptInterface
import android.webkit.RenderProcessGoneDetail
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import org.json.JSONArray
import org.json.JSONException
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
    ) : FrameLayout(context, attrs) {
        /** What the agent is doing. */
        var state: AgentState = AgentState.IDLE
            set(value) {
                if (field != value) {
                    field = value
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

        /** Outline of the body. */
        var shape: AgentShape = AgentShape.ROUND
            set(value) {
                if (field != value) {
                    field = value
                    scheduleUpdate()
                }
            }

        /** What the character is made of. */
        var material: AgentMaterial = AgentMaterial.FUR
            set(value) {
                if (field != value) {
                    field = value
                    scheduleUpdate()
                }
            }

        /** Name of a preset coat, such as `coral`, or a color such as `#4f6bff`. */
        var coat: String = "blue"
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
                    call("level", value.toJson())
                }
            }

        /** Let people brush and press the body. Turn it off to pass touches to the parent. */
        var isInteractive: Boolean = true

        /** Name for assistive technology. `null` describes the state in English. */
        var accessibleName: String? = null
            set(value) {
                field = value
                contentDescription = value ?: state.label
            }

        /** Called after a tap on the character. */
        var onTap: (() -> Unit)? = null
            set(value) {
                field = value
                isClickable = value != null
            }

        private val main = Handler(Looper.getMainLooper())
        private val page by lazy { context.assets.open("agent-avatar.html").bufferedReader().use { it.readText() } }
        private var web: WebView? = null

        /** Area of the character on a grid across the drawing. Empty until the page has loaded. */
        private val body = Region()
        private var isReady = false
        private var isUpdateScheduled = false

        init {
            contentDescription = state.label
            importantForAccessibility = IMPORTANT_FOR_ACCESSIBILITY_YES
            start()
        }

        /** Play a short reaction over the current state. */
        fun play(gesture: AgentGesture) {
            call("play", JSONObject.quote(gesture.name.lowercase()))
        }

        /** Release the web view. The avatar cannot be used afterwards. */
        fun destroy() {
            isReady = false
            main.removeCallbacksAndMessages(null)
            removeAllViews()
            web?.destroy()
            web = null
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

        override fun onWindowVisibilityChanged(visibility: Int) {
            super.onWindowVisibilityChanged(visibility)

            // A paused web view stops drawing, so a covered screen costs nothing.
            if (visibility == View.VISIBLE) {
                web?.onResume()
            } else {
                web?.onPause()
            }
        }

        // The page is part of the app and cannot navigate or load anything else.
        @SuppressLint("SetJavaScriptEnabled")
        private fun start() {
            val view =
                try {
                    WebView(context)
                } catch (error: RuntimeException) {
                    // The system may be updating its WebView package right now.
                    Log.w("AgentAvatar", "The avatar needs Android System WebView.", error)
                    return
                }

            web = view
            isReady = false
            view.setBackgroundColor(Color.TRANSPARENT)
            view.importantForAccessibility = IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS
            view.isVerticalScrollBarEnabled = false
            view.isHorizontalScrollBarEnabled = false
            view.overScrollMode = OVER_SCROLL_NEVER
            view.settings.javaScriptEnabled = true
            view.settings.allowFileAccess = false
            view.settings.allowContentAccess = false
            view.settings.blockNetworkLoads = true
            view.addJavascriptInterface(Host(), "agentAvatarHost")
            view.webViewClient = Client()
            addView(view, LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT))

            // Start in the right state instead of changing to it after the first frame.
            val options = options().toString().replace("</", "<\\/")
            val html = page.replaceFirst("<head>", "<head><script>window.agentAvatarOptions = $options</script>")
            view.loadDataWithBaseURL("https://agent-avatar.invalid/", html, "text/html", "utf-8", null)
        }

        private fun options() =
            JSONObject()
                .put("state", state.id)
                .put("progress", progress?.takeIf { it.isFinite() } ?: JSONObject.NULL)
                .put("shape", shape.name.lowercase())
                .put("material", material.name.lowercase())
                .put("color", coat)

        /** Send all changes made in one pass of the main loop together. */
        private fun scheduleUpdate() {
            contentDescription = accessibleName ?: state.label

            if (isReady && !isUpdateScheduled) {
                isUpdateScheduled = true
                main.post {
                    isUpdateScheduled = false
                    call("update", options().toString())
                }
            }
        }

        private fun call(
            function: String,
            argument: String,
        ) {
            if (isReady) {
                web?.evaluateJavascript("window.agentAvatar?.$function($argument)", null)
            }
        }

        private fun Float?.toJson() = this?.takeIf { it.isFinite() }?.toString() ?: "null"

        private fun receive(text: String) {
            val message =
                try {
                    JSONObject(text)
                } catch (_: JSONException) {
                    return
                }

            when (message.optString("type")) {
                "ready" -> {
                    // Repeat what changed while the page was loading.
                    isReady = web != null
                    call("update", options().toString())
                    call("level", level.toJson())
                }
                "outline" -> message.optJSONArray("points")?.let(::readOutline)
                "tap" -> {
                    if (onTap != null) {
                        performClick()
                    }
                }
            }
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

        private inner class Host {
            // The web view calls this on a background thread.
            @JavascriptInterface
            fun postMessage(message: String) {
                main.post { receive(message) }
            }
        }

        private inner class Client : WebViewClient() {
            override fun shouldOverrideUrlLoading(
                view: WebView,
                request: WebResourceRequest,
            ): Boolean = true

            // Without this, the system stops the whole app together with the web process.
            override fun onRenderProcessGone(
                view: WebView,
                detail: RenderProcessGoneDetail,
            ): Boolean {
                if (view === web) {
                    removeView(view)
                    web = null
                    isReady = false
                    main.post { start() }
                }

                view.destroy()

                return true
            }
        }

        private companion object {
            /** Number of cells along each side of the drawing. */
            const val GRID = 1000
        }
    }
