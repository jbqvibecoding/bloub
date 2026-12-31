/// How the character is drawn. The raw values match the art styles of the web avatar.
///
/// Every style keeps the shape, the states and the gestures. Some of them replace the material,
/// because they are a material themselves.
public enum AgentArtStyle: String, CaseIterable, Sendable {
  /// The material itself, such as long fur.
  case original
  /// Pen strokes and mist around a slate body with glowing eyes.
  case gloom
  /// Large warm pixels with a brown outline.
  case farm
  /// Heavy black shadows and light from behind.
  case inked
  /// Pale washes under thin lines from a compass.
  case aquarelle
  /// Two colors, with dots that make the shades.
  case dither
  /// Thick strokes in warm and cold colors.
  case oil
  /// A bold outline with hatching in the shade.
  case hatched
  /// Deep black shadows with carved lines.
  case gothic
  /// A dark room with light from above and a lamp for a pom-pom.
  case lantern
  /// Misprinted colors, dots and a spray of marks.
  case graffiti
  /// Airbrushed bands of sky with stars in the shade.
  case pulp
  /// Brass rays and rivets around enamel, with portholes for eyes.
  case deco
  /// Ice with snow on the head and fire inside.
  case frost
  /// The trembling ink of the first cartoons, with film grain.
  case rubberhose
  /// Soft light in two steps with a bright rim and no outline.
  case toon
  /// Sand with long crests, a woven band and sparkling grains.
  case dunes
  /// A body of light with drifting specks.
  case spirit
  /// Black in gray fog, with white eyes and grass.
  case silhouette
  /// One stroke of a dry brush around a pale wash.
  case sumi
  /// Black, white and one color, cut out in a hurry.
  case pop
  /// Three flat colors for the three sides of a building.
  case temple
  /// Large blocks with a small picture on every side.
  case block
  /// Sharp red glass with white edges.
  case shard
  /// Quill strokes and gold leaf on vellum.
  case manuscript
  /// Layers of hills with pines and a low sun inside the body.
  case forest
  /// Coarse pixels with few colors.
  case cartridge
  /// Four shades of green on a display with visible dots.
  case handheld
  /// Tubes of light around a sunset over a grid.
  case neon
  /// Thin even lines with flat colors and small ticks for shade.
  case clearline
  /// Hard shade, a ring of light on the head and glossy eyes.
  case anime
  /// Rows of stitches with a pattern, and buttons for eyes.
  case knit
  /// Printed cloth held together by visible stitches.
  case patchwork
  /// Shiny plastic bricks with studs.
  case bricks
  /// Wax strokes over rough paper with a shaky outline.
  case crayon
  /// Graphite hatching with the first guide lines left in.
  case pencil
  /// Blue lines and graded colors with waves at the hem.
  case woodblock
  /// Bright pieces held by lead.
  case glass
  /// See-through light with scan lines and short glitches.
  case hologram
  /// The shiny plastic of early computer graphics.
  case glossy
  /// Two or three calm flat colors without an outline.
  case pastel
  /// Fine pixels with a colored outline.
  case pixel
  /// Pixels under soft light with dust in the air.
  case diorama
  /// Small cubes seen from above.
  case voxel
  /// Flat triangles with a cornered outline.
  case lowpoly
  /// Few triangles that shiver, drawn in coarse dithered pixels.
  case retro
  /// A small model on a tile, seen through a lens with little depth.
  case miniature
  /// Pigment that pools at the edges of rough paper.
  case watercolor
  /// Ink lines, dots and a hard highlight.
  case comic
  /// Sheets of colored paper with shadows between them.
  case papercut
  /// Clay with fingerprints, shot in twelve pictures per second.
  case claymation
  /// Clay pressed into shape by hand, with a shallow cup under every thumb.
  case thumbprint
  /// Black-edged pixels of paint that swirls under the lines of an old screen.
  case vortex
  /// Dark marble with stepped brass, amber lamps and water stains.
  case marble
  /// Cold blue cliffs in pixels, with snow on every ledge.
  case summit
  /// Oil paint in the dark, with one warm beam from behind.
  case chiaroscuro
  /// Near-black pixels before bright mist, wrapped in red.
  case dungeon
  /// Hard planes of wood and copper with gears between them.
  case clockwork
  /// Patched tin in fine pixels, at the edge of the light of a lamp.
  case lamplight
  /// A black iron boiler under snow, with one fire inside.
  case boiler
  /// A figure of matte clay next to huge things from a desk.
  case puppet
  /// White panels in a patch of sun, some of them out of place.
  case panels
  /// A few wide planes in one cold color, with a red mark.
  case chiseled
  /// Dark 3D in coarse pixels with a small circle of light.
  case alarm
  /// Red crystal in a white shell of few polygons.
  case crystal
  /// Small cubes in real light, with one corner blown open.
  case rubble
  /// A dark city behind thin arcs of gold, with a glowing blade.
  case filigree
  /// Battered yellow plates with thick outlines, scratches and hatching.
  case scrapyard
  /// A bone-white animal in a red cloth, between paper trees and candles.
  case altar
  /// A woodcut with solid black shadows and empty sockets, lit by a torch.
  case crypt
  /// Slabs of cold paint with lamplit windows for eyes, on wet stones.
  case harbor
  /// Hard cel shading with headphones, dots and a burst that follows the beat.
  case backbeat
  /// Nearly black pixels between two neon lights, on a worn videotape.
  case videotape
  /// A smooth black shape on a pier, with a huge waterwheel in the fog.
  case fogbound
  /// A small figure with a yellow scarf in a dark room of huge, leaning things.
  case attic
  /// Leafy blocks at night, in the light of a torch that fades block by block.
  case torchlight
  /// A round spaceship with wide stripes in front of a ringed planet.
  case starship
  /// White lines on solid black in two colors, on the deck of a ship.
  case logbook
  /// Coarse pixels on a stone bridge, sharp between blurred flowers and lights.
  case bokeh
  /// Brush lines and a blue wash on rice paper, with flowers and petals.
  case ricepaper
  /// A flat figure with a halo on a page of parchment with a border of vines.
  case marginalia
  /// Black, white and red scraps with torn edges, none of them straight.
  case heist
  /// A blue figure in hard cel shading on a windy hill, before paler and paler ridges.
  case meadow
  /// A flat red figure with hose arms and white gloves, on scratched film before circus tents.
  case matinee
  /// A dark hiker before a low sun, with ridges and pines in flat bands of dusk.
  case lookout
  /// Thin pencil lines and a bleeding wash on bare paper, before a huge astrolabe.
  case astrolabe
  /// A red warrior in heavy black ink, with a gold shield between two ghost fires.
  case brazier
  /// A black hood with a pale face on an iron bridge, before bell towers in the mist.
  case belfry
  /// A plain red robe with a scarf, before a low sun over wide dunes.
  case mirage
  /// A marble figure on floating stairs and arches that meet where they cannot.
  case penrose
  /// A glowing white body without details, deep in a dark green forest.
  case glade
  /// A plump farmer in large pixels, between wheat, a fence and a red roof.
  case homestead
}
