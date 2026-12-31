package agent.avatar

import android.annotation.SuppressLint
import android.content.Context
import android.graphics.Color
import android.os.Handler
import android.os.Looper
import android.util.AttributeSet
import android.util.Log
import android.view.View
import android.webkit.JavascriptInterface
import android.webkit.RenderProcessGoneDetail
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import org.json.JSONException
import org.json.JSONObject

/**
 * What [AgentAvatarView], [AgentStylePickerView] and [AgentDoodlePadView] share: the look of the character,
 * and a transparent web view that draws it.
 */
abstract class AgentPageView internal constructor(
    context: Context,
    attrs: AttributeSet?,
    /** Object of the page that takes calls. The page draws what belongs to it. */
    private val bridge: String,
    /** Whether assistive technology reads the page. Otherwise this view has to describe it. */
    private val isPageAccessible: Boolean,
) : FrameLayout(context, attrs) {
    /** Outline of the body. */
    var shape: AgentShape = AgentShape.ROUND
        set(value) {
            if (field != value) {
                field = value
                scheduleUpdate()
            }
        }

    /**
     * A drawing that becomes the body and replaces [shape], as the text that [AgentDoodlePadView] gives. Any
     * other text is ignored.
     */
    var doodle: String? = null
        set(value) {
            field = value

            if (value != knownDoodle) {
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

    /** How the character is drawn. */
    var artStyle: AgentArtStyle = AgentArtStyle.ORIGINAL
        set(value) {
            if (field != value) {
                field = value
                scheduleUpdate()
            }
        }

    /**
     * Name of a preset coat, such as `coral`, or a color such as `#4f6bff`. `null` takes the colors of the
     * art style.
     */
    var coat: String? = null
        set(value) {
            if (field != value) {
                field = value
                scheduleUpdate()
            }
        }

    /**
     * The drawing that the page has. It can be long, so it travels only when it is new. On the drawing pad an
     * old one would also undo a line that is still on its way here.
     */
    internal var knownDoodle: String? = null

    internal val main = Handler(Looper.getMainLooper())
    private val page by lazy { context.assets.open("agent-avatar.html").bufferedReader().use { it.readText() } }
    private var web: WebView? = null
    private var isReady = false
    private var isUpdateScheduled = false

    /** Release the web view. This view cannot be used afterwards. */
    fun destroy() {
        isReady = false
        main.removeCallbacksAndMessages(null)
        removeAllViews()
        web?.destroy()
        web = null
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

    /** Everything the page needs to draw. */
    internal open fun options(): JSONObject =
        JSONObject()
            .put("shape", shape.name.lowercase())
            .put("doodle", doodle ?: JSONObject.NULL)
            .put("material", material.name.lowercase())
            .put("artStyle", artStyle.name.lowercase())
            .put("color", coat ?: JSONObject.NULL)

    /** React to a message of the page. */
    internal abstract fun receive(
        type: String,
        message: JSONObject,
    )

    /** Show the page. Each view calls this once its own options are set. */
    @SuppressLint("SetJavaScriptEnabled")
    internal fun start() {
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
        view.isVerticalScrollBarEnabled = false
        view.isHorizontalScrollBarEnabled = false
        view.overScrollMode = OVER_SCROLL_NEVER

        if (!isPageAccessible) {
            view.importantForAccessibility = IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS
        }

        // The page is part of the app and cannot navigate or load anything else.
        view.settings.javaScriptEnabled = true
        view.settings.allowFileAccess = false
        view.settings.allowContentAccess = false
        view.settings.blockNetworkLoads = true

        // The drawing pad plays its films on its own.
        view.settings.mediaPlaybackRequiresUserGesture = false
        view.addJavascriptInterface(Host(), "agentAvatarHost")
        view.webViewClient = Client()
        addView(view, LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT))

        // Start in the right state instead of changing to it after the first frame.
        val options = options().toString().replace("</", "<\\/")
        val html = page.replaceFirst("<head>", "<head><script>window.${bridge}Options = $options</script>")
        view.loadDataWithBaseURL("https://agent-avatar.invalid/", html, "text/html", "utf-8", null)
    }

    /** Send all changes made in one pass of the main loop together. */
    internal open fun scheduleUpdate() {
        if (isReady && !isUpdateScheduled) {
            isUpdateScheduled = true
            main.post {
                val changes = options()

                if (doodle == knownDoodle) {
                    changes.remove("doodle")
                }

                isUpdateScheduled = false
                knownDoodle = doodle
                call("update", changes.toString())
            }
        }
    }

    /** Call the page once it is ready. */
    internal fun call(
        function: String,
        argument: String,
    ) {
        if (isReady) {
            web?.evaluateJavascript("window.$bridge?.$function($argument)", null)
        }
    }

    private fun deliver(text: String) {
        val message =
            try {
                JSONObject(text)
            } catch (_: JSONException) {
                return
            }

        val type = message.optString("type")

        if (type == "ready") {
            // Repeat what changed while the page was loading.
            isReady = web != null
            knownDoodle = doodle
            call("update", options().toString())
        }

        receive(type, message)
    }

    private inner class Host {
        // The web view calls this on a background thread.
        @JavascriptInterface
        fun postMessage(message: String) {
            main.post { deliver(message) }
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
}
