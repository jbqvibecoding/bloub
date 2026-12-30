package agent.avatar

/**
 * How the character is drawn. The names match the art styles of the web avatar.
 *
 * Every style keeps the shape, the states and the gestures. Some of them replace the material,
 * because they are a material themselves.
 */
enum class AgentArtStyle {
    /** The material itself, such as long fur. */
    ORIGINAL,

    /** Pen strokes and mist around a slate body with glowing eyes. */
    GLOOM,

    /** Large warm pixels with a brown outline. */
    FARM,

    /** Heavy black shadows and light from behind. */
    INKED,

    /** Pale washes under thin lines from a compass. */
    AQUARELLE,

    /** Two colors, with dots that make the shades. */
    DITHER,

    /** Thick strokes in warm and cold colors. */
    OIL,

    /** A bold outline with hatching in the shade. */
    HATCHED,

    /** Deep black shadows with carved lines. */
    GOTHIC,

    /** A dark room with light from above and a lamp for a pom-pom. */
    LANTERN,

    /** Misprinted colors, dots and a spray of marks. */
    GRAFFITI,

    /** Airbrushed bands of sky with stars in the shade. */
    PULP,

    /** Brass rays and rivets around enamel, with portholes for eyes. */
    DECO,

    /** Ice with snow on the head and fire inside. */
    FROST,

    /** The trembling ink of the first cartoons, with film grain. */
    RUBBERHOSE,

    /** Soft light in two steps with a bright rim and no outline. */
    TOON,

    /** Sand with long crests, a woven band and sparkling grains. */
    DUNES,

    /** A body of light with drifting specks. */
    SPIRIT,

    /** Black in gray fog, with white eyes and grass. */
    SILHOUETTE,

    /** One stroke of a dry brush around a pale wash. */
    SUMI,

    /** Black, white and one color, cut out in a hurry. */
    POP,

    /** Three flat colors for the three sides of a building. */
    TEMPLE,

    /** Large blocks with a small picture on every side. */
    BLOCK,

    /** Sharp red glass with white edges. */
    SHARD,

    /** Quill strokes and gold leaf on vellum. */
    MANUSCRIPT,

    /** Layers of hills with pines and a low sun inside the body. */
    FOREST,

    /** Coarse pixels with few colors. */
    CARTRIDGE,

    /** Four shades of green on a display with visible dots. */
    HANDHELD,

    /** Tubes of light around a sunset over a grid. */
    NEON,

    /** Thin even lines with flat colors and small ticks for shade. */
    CLEARLINE,

    /** Hard shade, a ring of light on the head and glossy eyes. */
    ANIME,

    /** Rows of stitches with a pattern, and buttons for eyes. */
    KNIT,

    /** Printed cloth held together by visible stitches. */
    PATCHWORK,

    /** Shiny plastic bricks with studs. */
    BRICKS,

    /** Wax strokes over rough paper with a shaky outline. */
    CRAYON,

    /** Graphite hatching with the first guide lines left in. */
    PENCIL,

    /** Blue lines and graded colors with waves at the hem. */
    WOODBLOCK,

    /** Bright pieces held by lead. */
    GLASS,

    /** See-through light with scan lines and short glitches. */
    HOLOGRAM,

    /** The shiny plastic of early computer graphics. */
    GLOSSY,

    /** Two or three calm flat colors without an outline. */
    PASTEL,

    /** Fine pixels with a colored outline. */
    PIXEL,

    /** Pixels under soft light with dust in the air. */
    DIORAMA,

    /** Small cubes seen from above. */
    VOXEL,

    /** Flat triangles with a cornered outline. */
    LOWPOLY,

    /** Few triangles that shiver, drawn in coarse dithered pixels. */
    RETRO,

    /** A small model on a tile, seen through a lens with little depth. */
    MINIATURE,

    /** Pigment that pools at the edges of rough paper. */
    WATERCOLOR,

    /** Ink lines, dots and a hard highlight. */
    COMIC,

    /** Sheets of colored paper with shadows between them. */
    PAPERCUT,

    /** Clay with fingerprints, shot in twelve pictures per second. */
    CLAYMATION,

    /** Clay pressed into shape by hand, with a shallow cup under every thumb. */
    THUMBPRINT,

    /** Black-edged pixels of paint that swirls under the lines of an old screen. */
    VORTEX,

    /** Dark marble with stepped brass, amber lamps and water stains. */
    MARBLE,

    /** Cold blue cliffs in pixels, with snow on every ledge. */
    SUMMIT,

    /** Oil paint in the dark, with one warm beam from behind. */
    CHIAROSCURO,

    /** Near-black pixels before bright mist, wrapped in red. */
    DUNGEON,

    /** Hard planes of wood and copper with gears between them. */
    CLOCKWORK,

    /** Patched tin in fine pixels, at the edge of the light of a lamp. */
    LAMPLIGHT,

    /** A black iron boiler under snow, with one fire inside. */
    BOILER,

    /** A figure of matte clay next to huge things from a desk. */
    PUPPET,

    /** White panels in a patch of sun, some of them out of place. */
    PANELS,

    /** A few wide planes in one cold color, with a red mark. */
    CHISELED,

    /** Dark 3D in coarse pixels with a small circle of light. */
    ALARM,

    /** Red crystal in a white shell of few polygons. */
    CRYSTAL,

    /** Small cubes in real light, with one corner blown open. */
    RUBBLE,

    /** A dark city behind thin arcs of gold, with a glowing blade. */
    FILIGREE,

    /** Battered yellow plates with thick outlines, scratches and hatching. */
    SCRAPYARD,

    /** A bone-white animal in a red cloth, between paper trees and candles. */
    ALTAR,

    /** A woodcut with solid black shadows and empty sockets, lit by a torch. */
    CRYPT,

    /** Slabs of cold paint with lamplit windows for eyes, on wet stones. */
    HARBOR,

    /** Hard cel shading with headphones, dots and a burst that follows the beat. */
    BACKBEAT,

    /** Nearly black pixels between two neon lights, on a worn videotape. */
    VIDEOTAPE,

    /** A smooth black shape on a pier, with a huge waterwheel in the fog. */
    FOGBOUND,

    /** A small figure with a yellow scarf in a dark room of huge, leaning things. */
    ATTIC,

    /** Leafy blocks at night, in the light of a torch that fades block by block. */
    TORCHLIGHT,

    /** A round spaceship with wide stripes in front of a ringed planet. */
    STARSHIP,

    /** White lines on solid black in two colors, on the deck of a ship. */
    LOGBOOK,

    /** Coarse pixels on a stone bridge, sharp between blurred flowers and lights. */
    BOKEH,

    /** Brush lines and a blue wash on rice paper, with flowers and petals. */
    RICEPAPER,

    /** A flat figure with a halo on a page of parchment with a border of vines. */
    MARGINALIA,

    /** Black, white and red scraps with torn edges, none of them straight. */
    HEIST,

    /** A blue figure in hard cel shading on a windy hill, before paler and paler ridges. */
    MEADOW,

    /** A flat red figure with hose arms and white gloves, on scratched film before circus tents. */
    MATINEE,

    /** A dark hiker before a low sun, with ridges and pines in flat bands of dusk. */
    LOOKOUT,

    /** Thin pencil lines and a bleeding wash on bare paper, before a huge astrolabe. */
    ASTROLABE,

    /** A red warrior in heavy black ink, with a gold shield between two ghost fires. */
    BRAZIER,

    /** A black hood with a pale face on an iron bridge, before bell towers in the mist. */
    BELFRY,

    /** A plain red robe with a scarf, before a low sun over wide dunes. */
    MIRAGE,

    /** A marble figure on floating stairs and arches that meet where they cannot. */
    PENROSE,

    /** A glowing white body without details, deep in a dark green forest. */
    GLADE,

    /** A plump farmer in large pixels, between wheat, a fence and a red roof. */
    HOMESTEAD,
}
