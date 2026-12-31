package agent.avatar

import android.app.Activity
import android.content.ClipData
import android.content.ContentValues
import android.content.Context
import android.content.ContextWrapper
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.MediaStore
import android.util.AttributeSet
import android.util.Base64
import android.util.Log
import android.widget.Toast
import org.json.JSONObject
import java.io.IOException
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import kotlin.concurrent.thread

/** A picture or a film that someone made on the drawing pad. */
class AgentFile internal constructor(
    /** Name with an ending, such as `my-bot.png`. */
    val name: String,
    /** MIME type, such as `image/png`. */
    val type: String,
    val bytes: ByteArray,
)

/**
 * Drawing pad for the Android view system. What people draw comes to life as their own bot. Use
 * `AgentDoodlePad` in Compose.
 *
 * [doodle] holds the drawing. Give it to an [AgentAvatarView] to meet the same bot there. Call [destroy] when
 * the screen goes away.
 */
class AgentDoodlePadView
    @JvmOverloads
    constructor(
        context: Context,
        attrs: AttributeSet? = null,
    ) : AgentPanelView(context, attrs, bridge = "agentDoodlePad") {
        /** Offer a picture and a short film of the bot. Before Android 10 this also needs [onFile]. */
        var showsShare: Boolean = true
            set(value) {
                if (field != value) {
                    field = value
                    scheduleUpdate()
                }
            }

        /** Called after each change with the new drawing, or `null` for empty paper. [doodle] has changed already. */
        var onChange: ((String?) -> Unit)? = null

        /** Called when someone presses Save. The button appears once you set this. */
        var onSave: ((String) -> Unit)? = null
            set(value) {
                val isNew = (value == null) != (field == null)
                field = value

                if (isNew) {
                    scheduleUpdate()
                }
            }

        /**
         * Called with a finished picture or film. Without this, the pad stores the file in the photos and opens
         * the share sheet of the system.
         */
        var onFile: ((AgentFile) -> Unit)? = null
            set(value) {
                val isNew = (value == null) != (field == null)
                field = value

                if (isNew) {
                    scheduleUpdate()
                }
            }

        /** The drawing that Compose passed on last. */
        private var given: String? = null

        init {
            start()
        }

        /**
         * Take on a drawing from Compose if it is new there. An app may store a change a moment later, so the
         * drawing from before is no news.
         */
        internal fun adopt(next: String?) {
            if (next != given) {
                given = next
                doodle = next
            }
        }

        override fun options(): JSONObject =
            super
                .options()
                .put("share", showsShare && (onFile != null || Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q))
                .put("save", onSave != null)

        override fun receive(
            type: String,
            message: JSONObject,
        ) {
            val text = if (message.isNull("doodle")) null else message.optString("doodle")

            when (type) {
                "change" -> {
                    knownDoodle = text
                    doodle = text
                    onChange?.invoke(text)
                }
                "save" -> text?.let { onSave?.invoke(it) }
                "file" -> {
                    val bytes = Base64.decode(message.optString("data"), Base64.DEFAULT)
                    deliver(AgentFile(message.optString("name"), message.optString("mime"), bytes))
                }
            }
        }

        private fun deliver(file: AgentFile) {
            val onFile = onFile

            if (onFile != null) {
                onFile(file)
                return
            }

            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) {
                return
            }

            // Writing a film takes a moment.
            thread {
                try {
                    val uri = store(file)
                    main.post { share(uri, file.type) }
                } catch (error: Exception) {
                    // The photos belong to another process, which can refuse for many reasons.
                    Log.w("AgentAvatar", "The picture cannot be stored.", error)
                }
            }
        }

        /** Store a file in the photos of the device. From Android 10 on, an app needs no permission for this. */
        private fun store(file: AgentFile): Uri {
            val resolver = context.contentResolver
            val isFilm = file.type.startsWith("video/")
            val photos =
                if (isFilm) {
                    MediaStore.Video.Media.EXTERNAL_CONTENT_URI
                } else {
                    MediaStore.Images.Media.EXTERNAL_CONTENT_URI
                }

            // The system refuses the 33rd file with the same name.
            val time = SimpleDateFormat("yyyyMMdd-HHmmss", Locale.ROOT).format(Date())
            val (name, ending) = file.name.split('.')
            val values = ContentValues()
            values.put(MediaStore.MediaColumns.DISPLAY_NAME, "$name-$time.$ending")
            values.put(MediaStore.MediaColumns.MIME_TYPE, file.type)
            val uri = resolver.insert(photos, values) ?: throw IOException("The system offers no place.")

            try {
                val stream = resolver.openOutputStream(uri) ?: throw IOException("The system offers no file.")
                stream.use { it.write(file.bytes) }
            } catch (error: Exception) {
                resolver.delete(uri, null, null)
                throw error
            }

            return uri
        }

        private fun share(
            uri: Uri,
            type: String,
        ) {
            // Someone may have left the screen meanwhile.
            if (!isAttachedToWindow) {
                return
            }

            val send =
                Intent(Intent.ACTION_SEND)
                    .setType(type)
                    .putExtra(Intent.EXTRA_STREAM, uri)
                    .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)

            // The share sheet shows the picture and passes the permission on.
            send.clipData = ClipData.newRawUri(null, uri)
            val chooser = Intent.createChooser(send, null)

            // A view inside a service has no activity.
            if (generateSequence(context) { (it as? ContextWrapper)?.baseContext }.none { it is Activity }) {
                chooser.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }

            val note = readLabels()?.optString("saved").orEmpty().ifEmpty { "Saved to your photos" }
            Toast.makeText(context, note, Toast.LENGTH_SHORT).show()
            context.startActivity(chooser)
        }
    }
