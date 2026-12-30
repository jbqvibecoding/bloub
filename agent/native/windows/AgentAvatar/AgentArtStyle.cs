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

    /// <summary>Clay pressed into shape by hand, with a shallow cup under every thumb.</summary>
    Thumbprint,

    /// <summary>Black-edged pixels of paint that swirls under the lines of an old screen.</summary>
    Vortex,

    /// <summary>Dark marble with stepped brass, amber lamps and water stains.</summary>
    Marble,

    /// <summary>Cold blue cliffs in pixels, with snow on every ledge.</summary>
    Summit,

    /// <summary>Oil paint in the dark, with one warm beam from behind.</summary>
    Chiaroscuro,

    /// <summary>Near-black pixels before bright mist, wrapped in red.</summary>
    Dungeon,

    /// <summary>Hard planes of wood and copper with gears between them.</summary>
    Clockwork,

    /// <summary>Patched tin in fine pixels, at the edge of the light of a lamp.</summary>
    Lamplight,

    /// <summary>A black iron boiler under snow, with one fire inside.</summary>
    Boiler,

    /// <summary>A figure of matte clay next to huge things from a desk.</summary>
    Puppet,

    /// <summary>White panels in a patch of sun, some of them out of place.</summary>
    Panels,

    /// <summary>A few wide planes in one cold color, with a red mark.</summary>
    Chiseled,

    /// <summary>Dark 3D in coarse pixels with a small circle of light.</summary>
    Alarm,

    /// <summary>Red crystal in a white shell of few polygons.</summary>
    Crystal,

    /// <summary>Small cubes in real light, with one corner blown open.</summary>
    Rubble,

    /// <summary>A dark city behind thin arcs of gold, with a glowing blade.</summary>
    Filigree,

    /// <summary>Battered yellow plates with thick outlines, scratches and hatching.</summary>
    Scrapyard,

    /// <summary>A bone-white animal in a red cloth, between paper trees and candles.</summary>
    Altar,

    /// <summary>A woodcut with solid black shadows and empty sockets, lit by a torch.</summary>
    Crypt,

    /// <summary>Slabs of cold paint with lamplit windows for eyes, on wet stones.</summary>
    Harbor,

    /// <summary>Hard cel shading with headphones, dots and a burst that follows the beat.</summary>
    Backbeat,

    /// <summary>Nearly black pixels between two neon lights, on a worn videotape.</summary>
    Videotape,

    /// <summary>A smooth black shape on a pier, with a huge waterwheel in the fog.</summary>
    Fogbound,

    /// <summary>A small figure with a yellow scarf in a dark room of huge, leaning things.</summary>
    Attic,

    /// <summary>Leafy blocks at night, in the light of a torch that fades block by block.</summary>
    Torchlight,

    /// <summary>A round spaceship with wide stripes in front of a ringed planet.</summary>
    Starship,

    /// <summary>White lines on solid black in two colors, on the deck of a ship.</summary>
    Logbook,

    /// <summary>Coarse pixels on a stone bridge, sharp between blurred flowers and lights.</summary>
    Bokeh,

    /// <summary>Brush lines and a blue wash on rice paper, with flowers and petals.</summary>
    Ricepaper,

    /// <summary>A flat figure with a halo on a page of parchment with a border of vines.</summary>
    Marginalia,

    /// <summary>Black, white and red scraps with torn edges, none of them straight.</summary>
    Heist,

    /// <summary>A blue figure in hard cel shading on a windy hill, before paler and paler ridges.</summary>
    Meadow,

    /// <summary>A flat red figure with hose arms and white gloves, on scratched film before circus tents.</summary>
    Matinee,

    /// <summary>A dark hiker before a low sun, with ridges and pines in flat bands of dusk.</summary>
    Lookout,

    /// <summary>Thin pencil lines and a bleeding wash on bare paper, before a huge astrolabe.</summary>
    Astrolabe,

    /// <summary>A red warrior in heavy black ink, with a gold shield between two ghost fires.</summary>
    Brazier,

    /// <summary>A black hood with a pale face on an iron bridge, before bell towers in the mist.</summary>
    Belfry,

    /// <summary>A plain red robe with a scarf, before a low sun over wide dunes.</summary>
    Mirage,

    /// <summary>A marble figure on floating stairs and arches that meet where they cannot.</summary>
    Penrose,

    /// <summary>A glowing white body without details, deep in a dark green forest.</summary>
    Glade,

    /// <summary>A plump farmer in large pixels, between wheat, a fence and a red roof.</summary>
    Homestead,
}
