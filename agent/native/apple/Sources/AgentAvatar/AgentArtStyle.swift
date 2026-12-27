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
}
