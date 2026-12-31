package agent.avatar

import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.viewinterop.AndroidView

/**
 * Drawing pad on which people make their own bot.
 *
 * ```
 * var doodle by rememberSaveable { mutableStateOf<String?>(null) }
 *
 * AgentDoodlePad(doodle, onChange = { doodle = it }, Modifier.fillMaxSize())
 * AgentAvatar(AgentState.IDLE, doodle = doodle)
 * ```
 *
 * An outline puffs up into a body. People can then pull out arms, press dents, add stickers and share a
 * picture or a short film.
 *
 * @param doodle The drawing as text, or `null` for empty paper.
 * @param onChange Called after each change. Pass the drawing on as [doodle] and store it.
 * @param material What the bot is made of.
 * @param artStyle How the bot is drawn.
 * @param coat Name of a preset coat or a color such as `#4f6bff`. `null` takes the colors of the art style.
 * @param showsShare Offer a picture and a short film of the bot. Before Android 10 this also needs [onFile].
 * @param labels Texts in another language as JSON, such as `{"undo": "Annuler"}`.
 * @param darkTheme Suit a dark background. `null` follows the theme of the system.
 * @param onSave Adds a Save button and is called with the drawing when someone presses it.
 * @param onFile Called with a finished picture or film. `null` stores the file in the photos and opens the
 *   share sheet of the system.
 */
@Composable
fun AgentDoodlePad(
    doodle: String?,
    onChange: (String?) -> Unit,
    modifier: Modifier = Modifier,
    material: AgentMaterial = AgentMaterial.FUR,
    artStyle: AgentArtStyle = AgentArtStyle.ORIGINAL,
    coat: String? = null,
    showsShare: Boolean = true,
    labels: String? = null,
    darkTheme: Boolean? = null,
    onSave: ((String) -> Unit)? = null,
    onFile: ((AgentFile) -> Unit)? = null,
) {
    AndroidView(
        factory = { context -> AgentDoodlePadView(context) },
        modifier = modifier,
        onRelease = { view -> view.destroy() },
        update = { view ->
            view.adopt(doodle)
            view.material = material
            view.artStyle = artStyle
            view.coat = coat
            view.showsShare = showsShare
            view.labels = labels
            view.darkTheme = darkTheme
            view.onChange = onChange
            view.onSave = onSave
            view.onFile = onFile
        },
    )
}
