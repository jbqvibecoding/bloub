namespace AgentAvatar;

/// <summary>
/// How the character is drawn. The names match the art styles of the web avatar. Every style keeps
/// the shape, the states and the gestures. Some of them replace the material, because they are a
/// material themselves.
/// </summary>
public enum AgentArtStyle
{
    /// <summary>The material itself, such as long fur.</summary>
    Original,

    /// <summary>Pen strokes and mist around a slate body with glowing eyes.</summary>
    Gloom,

    /// <summary>Large warm pixels with a brown outline.</summary>
    Farm,

    /// <summary>Heavy black shadows and light from behind.</summary>
    Inked,

    /// <summary>Pale washes under thin lines from a compass.</summary>
    Aquarelle,

    /// <summary>Two colors, with dots that make the shades.</summary>
    Dither,

    /// <summary>Thick strokes in warm and cold colors.</summary>
    Oil,

    /// <summary>A bold outline with hatching in the shade.</summary>
    Hatched,

    /// <summary>Deep black shadows with carved lines.</summary>
    Gothic,

    /// <summary>A dark room with light from above and a lamp for a pom-pom.</summary>
    Lantern,

    /// <summary>Misprinted colors, dots and a spray of marks.</summary>
    Graffiti,

    /// <summary>Airbrushed bands of sky with stars in the shade.</summary>
    Pulp,

    /// <summary>Brass rays and rivets around enamel, with portholes for eyes.</summary>
    Deco,

    /// <summary>Ice with snow on the head and fire inside.</summary>
    Frost,

    /// <summary>The trembling ink of the first cartoons, with film grain.</summary>
    Rubberhose,

    /// <summary>Soft light in two steps with a bright rim and no outline.</summary>
    Toon,

    /// <summary>Sand with long crests, a woven band and sparkling grains.</summary>
    Dunes,

    /// <summary>A body of light with drifting specks.</summary>
    Spirit,

    /// <summary>Black in gray fog, with white eyes and grass.</summary>
    Silhouette,

    /// <summary>One stroke of a dry brush around a pale wash.</summary>
    Sumi,

    /// <summary>Black, white and one color, cut out in a hurry.</summary>
    Pop,

    /// <summary>Three flat colors for the three sides of a building.</summary>
    Temple,

    /// <summary>Large blocks with a small picture on every side.</summary>
    Block,

    /// <summary>Sharp red glass with white edges.</summary>
    Shard,

    /// <summary>Quill strokes and gold leaf on vellum.</summary>
    Manuscript,

    /// <summary>Layers of hills with pines and a low sun inside the body.</summary>
    Forest,

    /// <summary>Coarse pixels with few colors.</summary>
    Cartridge,

    /// <summary>Four shades of green on a display with visible dots.</summary>
    Handheld,

    /// <summary>Tubes of light around a sunset over a grid.</summary>
    Neon,

    /// <summary>Thin even lines with flat colors and small ticks for shade.</summary>
    Clearline,

    /// <summary>Hard shade, a ring of light on the head and glossy eyes.</summary>
    Anime,

    /// <summary>Rows of stitches with a pattern, and buttons for eyes.</summary>
    Knit,

    /// <summary>Printed cloth held together by visible stitches.</summary>
    Patchwork,

    /// <summary>Shiny plastic bricks with studs.</summary>
    Bricks,

    /// <summary>Wax strokes over rough paper with a shaky outline.</summary>
    Crayon,

    /// <summary>Graphite hatching with the first guide lines left in.</summary>
    Pencil,

    /// <summary>Blue lines and graded colors with waves at the hem.</summary>
    Woodblock,

    /// <summary>Bright pieces held by lead.</summary>
    Glass,

    /// <summary>See-through light with scan lines and short glitches.</summary>
    Hologram,

    /// <summary>The shiny plastic of early computer graphics.</summary>
    Glossy,

    /// <summary>Two or three calm flat colors without an outline.</summary>
    Pastel,

    /// <summary>Fine pixels with a colored outline.</summary>
    Pixel,

    /// <summary>Pixels under soft light with dust in the air.</summary>
    Diorama,

    /// <summary>Small cubes seen from above.</summary>
    Voxel,

    /// <summary>Flat triangles with a cornered outline.</summary>
    Lowpoly,

    /// <summary>Few triangles that shiver, drawn in coarse dithered pixels.</summary>
    Retro,

    /// <summary>A small model on a tile, seen through a lens with little depth.</summary>
    Miniature,

    /// <summary>Pigment that pools at the edges of rough paper.</summary>
    Watercolor,

    /// <summary>Ink lines, dots and a hard highlight.</summary>
    Comic,

    /// <summary>Sheets of colored paper with shadows between them.</summary>
    Papercut,

    /// <summary>Clay with fingerprints, shot in twelve pictures per second.</summary>
    Claymation,
}
