package agent.avatar

import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.viewinterop.AndroidView

/**
 * List of all art styles, for example for the settings of your app.
 *
 * ```
 * AgentStylePicker(artStyle, onPick = { artStyle = it }, Modifier.fillMaxSize())
 * ```
 *
 * Each entry shows the character in your shape, material and color. The list scrolls by itself, so it
 * needs a height inside another scrolling column.
 *
 * @param artStyle The chosen style.
 * @param onPick Called when someone chooses another style. Pass it on as [artStyle] and store it.
 * @param shape Outline of the body.
 * @param material What the character is made of.
 * @param coat Name of a preset coat or a color such as `#4f6bff`. `null` shows the colors of each style.
 * @param showsPreview Show the chosen style on a moving avatar above the list.
 * @param labels Texts in another language as JSON, such as `{"search": "Rechercher"}`.
 * @param darkTheme Suit a dark background. `null` follows the theme of the system.
 * @param doodle A drawing from [AgentDoodlePad] that becomes the body and replaces [shape].
 */
@Composable
fun AgentStylePicker(
    artStyle: AgentArtStyle,
    onPick: (AgentArtStyle) -> Unit,
    modifier: Modifier = Modifier,
    shape: AgentShape = AgentShape.ROUND,
    material: AgentMaterial = AgentMaterial.FUR,
    coat: String? = null,
    showsPreview: Boolean = true,
    labels: String? = null,
    darkTheme: Boolean? = null,
    doodle: String? = null,
) {
    AndroidView(
        factory = { context -> AgentStylePickerView(context) },
        modifier = modifier,
        onRelease = { view -> view.destroy() },
        update = { view ->
            view.artStyle = artStyle
            view.shape = shape
            view.doodle = doodle
            view.material = material
            view.coat = coat
            view.showsPreview = showsPreview
            view.labels = labels
            view.darkTheme = darkTheme
            view.onPick = onPick
        },
    )
}
