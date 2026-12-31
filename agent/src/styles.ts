/**
 * How the character is drawn. Every style keeps the shape, the states and the gestures. Some of them
 * replace the material, because they are a material themselves.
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

interface ArtStyle {
  /** English name. */
  label: string
  /**
   * `game` for a look known from a certain game or craft, `general` for a common technique, and
   * `more` for further games. The styles in `more` keep to a palette of four colors.
   */
  group: 'original' | 'game' | 'general' | 'more'
  /** Further words that find the style, such as the game that inspired it. */
  keywords: readonly string[]
}

const ART_STYLES: Readonly<Record<AgentArtStyle, ArtStyle>> = {
  original: {
    label: 'Original',
    group: 'original',
    keywords: ['default', 'fur', 'plush', 'material'],
  },
  gloom: {
    label: 'Hand-drawn gloom',
    group: 'game',
    keywords: ['Hollow Knight', 'dark', 'melancholy', 'insects'],
  },
  farm: {
    label: 'Country pixels',
    group: 'game',
    keywords: ['Stardew Valley', 'pixel art', 'cozy', 'farming'],
  },
  inked: {
    label: 'Heavy ink',
    group: 'game',
    keywords: ['Hades', 'comic', 'noir', 'shadows'],
  },
  aquarelle: {
    label: 'Airy watercolor',
    group: 'game',
    keywords: ['GRIS', 'watercolor', 'geometry', 'pale'],
  },
  dither: {
    label: '1-bit dither',
    group: 'game',
    keywords: ['Return of the Obra Dinn', 'monochrome', 'black and white', 'dots'],
  },
  oil: {
    label: 'Expressive oil',
    group: 'game',
    keywords: ['Disco Elysium', 'painting', 'expressionism', 'brush'],
  },
  hatched: {
    label: 'Hatched comic',
    group: 'game',
    keywords: ['Borderlands 3', 'cel shading', 'outline'],
  },
  gothic: {
    label: 'Gothic etching',
    group: 'game',
    keywords: ['Darkest Dungeon', 'engraving', 'horror', 'pen'],
  },
  lantern: {
    label: 'Dark miniature',
    group: 'game',
    keywords: ['Little Nightmares II', 'horror', 'night', 'lamp'],
  },
  graffiti: {
    label: 'Graffiti cel',
    group: 'game',
    keywords: ['Hi-Fi RUSH', 'street art', 'halftone', 'music'],
  },
  pulp: {
    label: 'Sci-fi pulp cover',
    group: 'game',
    keywords: ["No Man's Sky", 'science fiction', 'space', 'airbrush', '1970s'],
  },
  deco: {
    label: 'Art deco deep sea',
    group: 'game',
    keywords: ['BioShock', 'brass', 'diving', 'submarine'],
  },
  frost: {
    label: 'Frost and furnace',
    group: 'game',
    keywords: ['Frostpunk', 'snow', 'winter', 'steampunk'],
  },
  rubberhose: {
    label: 'Rubber hose cartoon',
    group: 'game',
    keywords: ['Cuphead', '1930s', 'animation', 'vintage'],
  },
  toon: {
    label: 'Soft toon',
    group: 'game',
    keywords: ['The Legend of Zelda: Breath of the Wild', 'cel shading', 'adventure'],
  },
  dunes: {
    label: 'Desert light',
    group: 'game',
    keywords: ['Journey', 'sand', 'minimal', 'gold'],
  },
  spirit: {
    label: 'Glowing spirit',
    group: 'game',
    keywords: ['Ori and the Blind Forest', 'glow', 'magic', 'light'],
  },
  silhouette: {
    label: 'Silhouette',
    group: 'game',
    keywords: ['LIMBO', 'black and white', 'shadow', 'fog'],
  },
  sumi: {
    label: 'Ink wash',
    group: 'game',
    keywords: ['Okami', 'calligraphy', 'brush', 'Japanese'],
  },
  pop: {
    label: 'Pop collage',
    group: 'game',
    keywords: ['Persona 5 Royal', 'punk', 'red', 'halftone'],
  },
  temple: {
    label: 'Impossible temple',
    group: 'game',
    keywords: ['Monument Valley', 'isometric', 'geometry', 'Escher'],
  },
  block: {
    label: 'Block world',
    group: 'game',
    keywords: ['Minecraft', 'voxel', 'cubes', 'sandbox'],
  },
  shard: {
    label: 'Red shards',
    group: 'game',
    keywords: ['SUPERHOT', 'low poly', 'crystal', 'red'],
  },
  manuscript: {
    label: 'Illuminated manuscript',
    group: 'game',
    keywords: ['Pentiment', 'medieval', 'parchment', 'gold'],
  },
  forest: {
    label: 'Layered forest',
    group: 'game',
    keywords: ['Firewatch', 'sunset', 'mountains', 'layers'],
  },
  cartridge: {
    label: '8-bit cartridge',
    group: 'game',
    keywords: ['NES', 'Famicom', 'pixel art', 'console'],
  },
  handheld: {
    label: 'Four-shade handheld',
    group: 'game',
    keywords: ['Game Boy', 'LCD', 'pixel art', 'green'],
  },
  neon: {
    label: 'Neon synthwave',
    group: 'game',
    keywords: ['Sayonara Wild Hearts', 'vaporwave', '1980s', 'glow'],
  },
  clearline: {
    label: 'Clear line',
    group: 'game',
    keywords: ['Sable', 'Moebius', 'science fiction', 'comic'],
  },
  anime: {
    label: 'Anime cel',
    group: 'game',
    keywords: ['Genshin Impact', 'cel shading', 'manga'],
  },
  knit: {
    label: 'Knitted yarn',
    group: 'game',
    keywords: ["Yoshi's Woolly World", 'wool', 'craft'],
  },
  patchwork: {
    label: 'Patchwork',
    group: 'game',
    keywords: ['LittleBigPlanet', 'fabric', 'quilt', 'sewing'],
  },
  bricks: {
    label: 'Toy bricks',
    group: 'game',
    keywords: ['LEGO', 'plastic', 'construction'],
  },
  crayon: {
    label: 'Crayon',
    group: 'game',
    keywords: ['Crayon Physics Deluxe', 'child', 'drawing', 'wax'],
  },
  pencil: {
    label: 'Pencil sketch',
    group: 'game',
    keywords: ['Machinarium', 'graphite', 'drawing'],
  },
  woodblock: {
    label: 'Woodblock print',
    group: 'game',
    keywords: ['ukiyo-e', 'Hokusai', 'Japanese', 'wave'],
  },
  glass: {
    label: 'Stained glass',
    group: 'game',
    keywords: ['church window', 'cathedral', 'mosaic'],
  },
  hologram: {
    label: 'Hologram',
    group: 'game',
    keywords: ['science fiction', 'projection', 'interface', 'cyber'],
  },
  glossy: {
    label: '90s render',
    group: 'game',
    keywords: ['Donkey Kong Country', 'prerendered', '1990s', 'CGI'],
  },
  pastel: {
    label: 'Flat pastel',
    group: 'game',
    keywords: ['Untitled Goose Game', 'minimal', 'vector'],
  },
  pixel: {
    label: 'Detailed pixels',
    group: 'general',
    keywords: ['pixel art', 'sprite', '16-bit'],
  },
  diorama: {
    label: 'Pixel diorama',
    group: 'general',
    keywords: ['HD-2D', 'Octopath Traveler', 'bokeh', 'light'],
  },
  voxel: {
    label: 'Voxels',
    group: 'general',
    keywords: ['cubes', 'blocks', '3D pixels'],
  },
  lowpoly: {
    label: 'Low poly',
    group: 'general',
    keywords: ['polygons', 'facets', 'geometry'],
  },
  retro: {
    label: 'Retro 3D',
    group: 'general',
    keywords: ['PlayStation', 'Nintendo 64', 'polygons', '1990s'],
  },
  miniature: {
    label: 'Isometric miniature',
    group: 'general',
    keywords: ['tilt-shift', 'tabletop', 'model'],
  },
  watercolor: {
    label: 'Watercolor',
    group: 'general',
    keywords: ['painting', 'paper', 'brush'],
  },
  comic: {
    label: 'Comic ink',
    group: 'general',
    keywords: ['cel shading', 'halftone', 'manga', 'graphic novel'],
  },
  papercut: {
    label: 'Paper cutout',
    group: 'general',
    keywords: ['Paper Mario', 'collage', 'layers', 'craft'],
  },
  claymation: {
    label: 'Claymation',
    group: 'general',
    keywords: ['The Neverhood', 'stop motion', 'plasticine'],
  },
  thumbprint: {
    label: 'Hand-thumbed clay',
    group: 'general',
    keywords: ['plasticine', 'handmade', 'sculpture', 'fingerprint', 'doodle'],
  },
  vortex: {
    label: 'Swirling card table',
    group: 'more',
    keywords: ['Balatro', 'poker', 'psychedelic', 'CRT', 'pixel art'],
  },
  marble: {
    label: 'Sunken ballroom',
    group: 'more',
    keywords: ['BioShock', 'art deco', 'brass', 'underwater', 'retro-future'],
  },
  summit: {
    label: 'Candy summit pixels',
    group: 'more',
    keywords: ['Celeste', 'mountain', 'climbing', 'snow', 'pixel art'],
  },
  chiaroscuro: {
    label: 'Belle epoque oils',
    group: 'more',
    keywords: ['Clair Obscur: Expedition 33', 'chiaroscuro', 'petals', 'oil painting', 'dramatic light'],
  },
  dungeon: {
    label: 'Vivid dungeon pixels',
    group: 'more',
    keywords: ['Dead Cells', 'pixel art', 'roguelike', 'castle', 'saturated'],
  },
  clockwork: {
    label: 'Painted clockwork',
    group: 'more',
    keywords: ['Dishonored 2', 'clockpunk', 'gears', 'copper', 'machines'],
  },
  lamplight: {
    label: 'Lamplit town pixels',
    group: 'more',
    keywords: ['Eastward', 'pixel art', 'old animation', 'dusk', 'nostalgic'],
  },
  boiler: {
    label: 'Frozen steam city',
    group: 'more',
    keywords: ['Frostpunk', 'steampunk', 'Victorian', 'furnace', 'blizzard'],
  },
  puppet: {
    label: 'Handmade puppet',
    group: 'more',
    keywords: ['It Takes Two', 'doll', 'miniature', 'clay', 'toys'],
  },
  panels: {
    label: 'White test panels',
    group: 'more',
    keywords: ['Portal 2', 'laboratory', 'test chamber', 'clean', 'ruins'],
  },
  chiseled: {
    label: 'Chiseled kung fu film',
    group: 'more',
    keywords: ['Sifu', 'martial arts', 'sculpture', 'cinema', 'rim light'],
  },
  alarm: {
    label: 'Red alert horror',
    group: 'more',
    keywords: ['SIGNALIS', 'survival horror', 'sci-fi', 'low resolution', 'flashlight'],
  },
  crystal: {
    label: 'White and scarlet',
    group: 'more',
    keywords: ['SUPERHOT', 'minimal', 'low poly', 'crystal', 'glass'],
  },
  rubble: {
    label: 'Wrecked voxels',
    group: 'more',
    keywords: ['Teardown', 'voxels', 'demolition', 'explosion', 'realistic light'],
  },
  filigree: {
    label: 'Gilded night city',
    group: 'more',
    keywords: ['Transistor', 'art deco', 'cyberpunk', 'gold', 'night'],
  },
  scrapyard: {
    label: 'Scrapyard comic',
    group: 'more',
    keywords: ['Borderlands 3', 'thick outlines', 'hatching', 'desert', 'cel shading'],
  },
  altar: {
    label: 'Candlelit paper altar',
    group: 'more',
    keywords: ['Cult of the Lamb', 'cute', 'dark', 'paper', 'runes'],
  },
  crypt: {
    label: 'Torchlit woodcut',
    group: 'more',
    keywords: ['Darkest Dungeon', 'gothic', 'etching', 'ink', 'horror'],
  },
  harbor: {
    label: 'Foggy harbor oils',
    group: 'more',
    keywords: ['Disco Elysium', 'expressionism', 'palette knife', 'oil painting', 'rain'],
  },
  backbeat: {
    label: 'Backbeat cartoon',
    group: 'more',
    keywords: ['Hi-Fi RUSH', 'cel shading', 'halftone', 'graffiti', 'music'],
  },
  videotape: {
    label: 'Neon videotape pixels',
    group: 'more',
    keywords: ['Katana ZERO', 'cyberpunk', 'VHS', 'scan lines', 'pixel art'],
  },
  fogbound: {
    label: 'Fogbound silhouette',
    group: 'more',
    keywords: ['LIMBO', 'black and white', 'monochrome', 'fog', 'film grain'],
  },
  attic: {
    label: 'Oversized attic',
    group: 'more',
    keywords: ['Little Nightmares II', 'miniature', 'dark', 'horror', 'scarf'],
  },
  torchlight: {
    label: 'Torchlit blocks',
    group: 'more',
    keywords: ['Minecraft', 'voxels', 'cave', 'night', 'pixel textures'],
  },
  starship: {
    label: 'Retro starship cover',
    group: 'more',
    keywords: ["No Man's Sky", 'science fiction', 'planets', 'seventies', 'space'],
  },
  logbook: {
    label: '1-bit ship log',
    group: 'more',
    keywords: ['Return of the Obra Dinn', 'monochrome', 'dither', 'black and white', 'sailing'],
  },
  bokeh: {
    label: 'Shallow-focus pixels',
    group: 'more',
    keywords: ['Octopath Traveler II', 'HD-2D', 'depth of field', 'pixel art', 'lantern'],
  },
  ricepaper: {
    label: 'Rice paper brush',
    group: 'more',
    keywords: ['Okami', 'ink wash', 'Japanese', 'calligraphy', 'petals'],
  },
  marginalia: {
    label: 'Gilded manuscript page',
    group: 'more',
    keywords: ['Pentiment', 'medieval', 'woodcut', 'illumination', 'parchment'],
  },
  heist: {
    label: 'Cut-out heist poster',
    group: 'more',
    keywords: ['Persona 5 Royal', 'pop art', 'manga', 'collage', 'stylish'],
  },
  meadow: {
    label: 'Windy meadow',
    group: 'more',
    keywords: ['The Legend of Zelda: Breath of the Wild', 'cel shading', 'grass', 'windmill', 'adventure'],
  },
  matinee: {
    label: 'Circus matinee',
    group: 'more',
    keywords: ['Cuphead', 'rubber hose', '1930s', 'circus', 'film grain'],
  },
  lookout: {
    label: 'Sunset lookout',
    group: 'more',
    keywords: ['Firewatch', 'silhouettes', 'dusk', 'mountains', 'cable car'],
  },
  astrolabe: {
    label: 'Astrolabe sketch',
    group: 'more',
    keywords: ['GRIS', 'watercolor', 'pencil', 'geometry', 'arches'],
  },
  brazier: {
    label: 'Ghost-fire warrior',
    group: 'more',
    keywords: ['Hades', 'comic', 'helmet', 'shield', 'underworld'],
  },
  belfry: {
    label: 'Belfry in the mist',
    group: 'more',
    keywords: ['Hollow Knight', 'silhouettes', 'fog', 'bells', 'melancholy'],
  },
  mirage: {
    label: 'Backlit dunes',
    group: 'more',
    keywords: ['Journey', 'desert', 'sun', 'scarf', 'minimal'],
  },
  penrose: {
    label: 'Stairs in the clouds',
    group: 'more',
    keywords: ['Monument Valley', 'isometric', 'Escher', 'architecture', 'pastel'],
  },
  glade: {
    label: 'Glowing glade',
    group: 'more',
    keywords: ['Ori and the Blind Forest', 'glow', 'mushrooms', 'woods', 'light'],
  },
  homestead: {
    label: 'Homestead pixels',
    group: 'more',
    keywords: ['Stardew Valley', 'pixel art', 'farming', 'wheat', 'straw hat'],
  },
}

/** Every art style in display order. The first one is the default. */
const ART_STYLE_IDS = Object.keys(ART_STYLES) as readonly AgentArtStyle[]

function isAgentArtStyle(value: unknown): value is AgentArtStyle {
  return typeof value === 'string' && Object.hasOwn(ART_STYLES, value)
}

export { ART_STYLES, ART_STYLE_IDS, isAgentArtStyle }
export type { AgentArtStyle, ArtStyle }
