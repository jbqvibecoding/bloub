package agent.avatar

import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.viewinterop.AndroidView

/**
 * Animated avatar that shows what an agent is doing.
 *
 * ```
 * AgentAvatar(AgentState.WORKING, Modifier.size(96.dp), progress = 0.4f)
 * ```
 *
 * @param progress Completed share of the task from 0 to 1 while working, if known.
 * @param coat Name of a preset coat or a color such as `#4f6bff`. `null` takes the colors of the art style.
 * @param label Describes the state to assistive technology. `null` does so in English.
 * @param interactive Let people brush and press the body. Turn it off in scrolling lists. Taps still
 *   work there.
 * @param controller Sends loudness and reactions to this avatar.
 * @param shape Outline of the body.
 * @param material What the character is made of.
 * @param artStyle How the character is drawn.
 * @param doodle A drawing from [AgentDoodlePad] that becomes the body and replaces [shape].
 */
@Composable
fun AgentAvatar(
    state: AgentState,
    modifier: Modifier = Modifier,
    progress: Float? = null,
    coat: String? = null,
    label: String? = null,
    interactive: Boolean = true,
    controller: AgentAvatarController? = null,
    shape: AgentShape = AgentShape.ROUND,
    material: AgentMaterial = AgentMaterial.FUR,
    artStyle: AgentArtStyle = AgentArtStyle.ORIGINAL,
    doodle: String? = null,
    onTap: (() -> Unit)? = null,
) {
    AndroidView(
        factory = { context -> AgentAvatarView(context) },
        modifier = modifier.aspectRatio(1f),
        onRelease = { view ->
            controller?.detach(view)
            view.destroy()
        },
        update = { view ->
            view.state = state
            view.progress = progress
            view.shape = shape
            view.doodle = doodle
            view.material = material
            view.artStyle = artStyle
            view.coat = coat
            view.accessibleName = label
            view.isInteractive = interactive
            view.onTap = onTap
            controller?.attach(view)
        },
    )
}

/** Remember a controller for one [AgentAvatar]. */
@Composable
fun rememberAgentAvatarController(): AgentAvatarController = remember { AgentAvatarController() }

/** Reaches a visible avatar for values that change too often for recomposition. */
class AgentAvatarController {
    private var view: AgentAvatarView? = null

    /** Loudness of the microphone or the voice from 0 to 1. `null` imitates a voice. */
    var level: Float? = null
        set(value) {
            field = value
            view?.level = value
        }

    /** Play a short reaction over the current state. */
    fun play(gesture: AgentGesture) {
        view?.play(gesture)
    }

    internal fun attach(next: AgentAvatarView) {
        if (view !== next) {
            view = next
            next.level = level
        }
    }

    internal fun detach(previous: AgentAvatarView) {
        if (view === previous) {
            view = null
        }
    }
}
