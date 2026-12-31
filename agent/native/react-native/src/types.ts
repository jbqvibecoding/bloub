/** What the agent is doing. The names match the states of the web avatar. */
type AgentState =
  /** Nothing to do. The avatar breathes and looks around. */
  | 'idle'
  /** The microphone is open. */
  | 'listening'
  /** The request arrived and no output exists yet. */
  | 'thinking'
  /** Tools are running. Pass `progress` when the amount of work is known. */
  | 'working'
  /** The answer is streaming or being read aloud. */
  | 'speaking'
  /** The agent cannot continue without an answer or an approval. */
  | 'asking'
  /** A result or message is waiting to be opened. */
  | 'notify'
  /** The task just finished. */
  | 'success'
  /** The task stopped with an error. */
  | 'failed'
  /** The agent is offline, paused or outside its working hours. */
  | 'asleep'

/** A short reaction that plays over the current state. */
type AgentGesture = 'hello' | 'nod' | 'shake'

/** Outline of the body. The names match the shapes of the web avatar. */
type AgentShape =
  /** A ball that is a little wider than tall and rests on a flat base. */
  | 'round'
  | 'circle'
  | 'squircle'
  | 'hexagon'
  /** A hexagon with very soft corners. */
  | 'cushion'
  | 'triangle'
  /** A pill that lies on its side. */
  | 'capsule'
  | 'cloud'
  | 'droplet'
  /** A dome with a wavy hem. */
  | 'ghost'
  /** A wide bell with a scalloped edge. */
  | 'jellyfish'
  /** A round head on four feet. */
  | 'octopus'

/** What the character is made of. The names match the materials of the web avatar. */
type AgentMaterial =
  /** Long shaggy fur that falls from the crown. */
  | 'fur'
  /** The dense, very fine fibers of a cuddly toy. */
  | 'plush'
  /** Small curls like those of a poodle. */
  | 'curly'
  /** A short upright pile that glows along the outline. */
  | 'velvet'
  /** Matte modeling clay with fingerprints. */
  | 'clay'
  /** Clear fruit jelly with bubbles. It wobbles more than the others. */
  | 'jelly'

/**
 * How the character is drawn. The names match the art styles of the web avatar.
 *
 * Every style keeps the shape, the states and the gestures. Some of them replace the material,
 * because they are a material themselves.
 */
type AgentArtStyle =
  /** The material itself, such as long fur. */
  | 'original'
  /** Pen strokes and mist around a slate body with glowing eyes. */
  | 'gloom'
  /** Large warm pixels with a brown outline. */
  | 'farm'
  /** Heavy black shadows and light from behind. */
  | 'inked'
  /** Pale washes under thin lines from a compass. */
  | 'aquarelle'
  /** Two colors, with dots that make the shades. */
  | 'dither'
  /** Thick strokes in warm and cold colors. */
  | 'oil'
  /** A bold outline with hatching in the shade. */
  | 'hatched'
  /** Deep black shadows with carved lines. */
  | 'gothic'
  /** A dark room with light from above and a lamp for a pom-pom. */
  | 'lantern'
  /** Misprinted colors, dots and a spray of marks. */
  | 'graffiti'
  /** Airbrushed bands of sky with stars in the shade. */
  | 'pulp'
  /** Brass rays and rivets around enamel, with portholes for eyes. */
  | 'deco'
  /** Ice with snow on the head and fire inside. */
  | 'frost'
  /** The trembling ink of the first cartoons, with film grain. */
  | 'rubberhose'
  /** Soft light in two steps with a bright rim and no outline. */
  | 'toon'
  /** Sand with long crests, a woven band and sparkling grains. */
  | 'dunes'
  /** A body of light with drifting specks. */
  | 'spirit'
  /** Black in gray fog, with white eyes and grass. */
  | 'silhouette'
  /** One stroke of a dry brush around a pale wash. */
  | 'sumi'
  /** Black, white and one color, cut out in a hurry. */
  | 'pop'
  /** Three flat colors for the three sides of a building. */
  | 'temple'
  /** Large blocks with a small picture on every side. */
  | 'block'
  /** Sharp red glass with white edges. */
  | 'shard'
  /** Quill strokes and gold leaf on vellum. */
  | 'manuscript'
  /** Layers of hills with pines and a low sun inside the body. */
  | 'forest'
  /** Coarse pixels with few colors. */
  | 'cartridge'
  /** Four shades of green on a display with visible dots. */
  | 'handheld'
  /** Tubes of light around a sunset over a grid. */
  | 'neon'
  /** Thin even lines with flat colors and small ticks for shade. */
  | 'clearline'
  /** Hard shade, a ring of light on the head and glossy eyes. */
  | 'anime'
  /** Rows of stitches with a pattern, and buttons for eyes. */
  | 'knit'
  /** Printed cloth held together by visible stitches. */
  | 'patchwork'
  /** Shiny plastic bricks with studs. */
  | 'bricks'
  /** Wax strokes over rough paper with a shaky outline. */
  | 'crayon'
  /** Graphite hatching with the first guide lines left in. */
  | 'pencil'
  /** Blue lines and graded colors with waves at the hem. */
  | 'woodblock'
  /** Bright pieces held by lead. */
  | 'glass'
  /** See-through light with scan lines and short glitches. */
  | 'hologram'
  /** The shiny plastic of early computer graphics. */
  | 'glossy'
  /** Two or three calm flat colors without an outline. */
  | 'pastel'
  /** Fine pixels with a colored outline. */
  | 'pixel'
  /** Pixels under soft light with dust in the air. */
  | 'diorama'
  /** Small cubes seen from above. */
  | 'voxel'
  /** Flat triangles with a cornered outline. */
  | 'lowpoly'
  /** Few triangles that shiver, drawn in coarse dithered pixels. */
  | 'retro'
  /** A small model on a tile, seen through a lens with little depth. */
  | 'miniature'
  /** Pigment that pools at the edges of rough paper. */
  | 'watercolor'
  /** Ink lines, dots and a hard highlight. */
  | 'comic'
  /** Sheets of colored paper with shadows between them. */
  | 'papercut'
  /** Clay with fingerprints, shot in twelve pictures per second. */
  | 'claymation'
  /** Clay pressed into shape by hand, with a shallow cup under every thumb. */
  | 'thumbprint'
  /** Black-edged pixels of paint that swirls under the lines of an old screen. */
  | 'vortex'
  /** Dark marble with stepped brass, amber lamps and water stains. */
  | 'marble'
  /** Cold blue cliffs in pixels, with snow on every ledge. */
  | 'summit'
  /** Oil paint in the dark, with one warm beam from behind. */
  | 'chiaroscuro'
  /** Near-black pixels before bright mist, wrapped in red. */
  | 'dungeon'
  /** Hard planes of wood and copper with gears between them. */
  | 'clockwork'
  /** Patched tin in fine pixels, at the edge of the light of a lamp. */
  | 'lamplight'
  /** A black iron boiler under snow, with one fire inside. */
  | 'boiler'
  /** A figure of matte clay next to huge things from a desk. */
  | 'puppet'
  /** White panels in a patch of sun, some of them out of place. */
  | 'panels'
  /** A few wide planes in one cold color, with a red mark. */
  | 'chiseled'
  /** Dark 3D in coarse pixels with a small circle of light. */
  | 'alarm'
  /** Red crystal in a white shell of few polygons. */
  | 'crystal'
  /** Small cubes in real light, with one corner blown open. */
  | 'rubble'
  /** A dark city behind thin arcs of gold, with a glowing blade. */
  | 'filigree'
  /** Battered yellow plates with thick outlines, scratches and hatching. */
  | 'scrapyard'
  /** A bone-white animal in a red cloth, between paper trees and candles. */
  | 'altar'
  /** A woodcut with solid black shadows and empty sockets, lit by a torch. */
  | 'crypt'
  /** Slabs of cold paint with lamplit windows for eyes, on wet stones. */
  | 'harbor'
  /** Hard cel shading with headphones, dots and a burst that follows the beat. */
  | 'backbeat'
  /** Nearly black pixels between two neon lights, on a worn videotape. */
  | 'videotape'
  /** A smooth black shape on a pier, with a huge waterwheel in the fog. */
  | 'fogbound'
  /** A small figure with a yellow scarf in a dark room of huge, leaning things. */
  | 'attic'
  /** Leafy blocks at night, in the light of a torch that fades block by block. */
  | 'torchlight'
  /** A round spaceship with wide stripes in front of a ringed planet. */
  | 'starship'
  /** White lines on solid black in two colors, on the deck of a ship. */
  | 'logbook'
  /** Coarse pixels on a stone bridge, sharp between blurred flowers and lights. */
  | 'bokeh'
  /** Brush lines and a blue wash on rice paper, with flowers and petals. */
  | 'ricepaper'
  /** A flat figure with a halo on a page of parchment with a border of vines. */
  | 'marginalia'
  /** Black, white and red scraps with torn edges, none of them straight. */
  | 'heist'
  /** A blue figure in hard cel shading on a windy hill, before paler and paler ridges. */
  | 'meadow'
  /** A flat red figure with hose arms and white gloves, on scratched film before circus tents. */
  | 'matinee'
  /** A dark hiker before a low sun, with ridges and pines in flat bands of dusk. */
  | 'lookout'
  /** Thin pencil lines and a bleeding wash on bare paper, before a huge astrolabe. */
  | 'astrolabe'
  /** A red warrior in heavy black ink, with a gold shield between two ghost fires. */
  | 'brazier'
  /** A black hood with a pale face on an iron bridge, before bell towers in the mist. */
  | 'belfry'
  /** A plain red robe with a scarf, before a low sun over wide dunes. */
  | 'mirage'
  /** A marble figure on floating stairs and arches that meet where they cannot. */
  | 'penrose'
  /** A glowing white body without details, deep in a dark green forest. */
  | 'glade'
  /** A plump farmer in large pixels, between wheat, a fence and a red roof. */
  | 'homestead'

export type { AgentArtStyle, AgentGesture, AgentMaterial, AgentShape, AgentState }
