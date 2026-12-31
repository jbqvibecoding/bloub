package agent.avatar

/** Outline of the body. The names match the shapes of the web avatar. */
enum class AgentShape {
    /** A ball that is a little wider than tall and rests on a flat base. */
    ROUND,

    CIRCLE,

    SQUIRCLE,

    HEXAGON,

    /** A hexagon with very soft corners. */
    CUSHION,

    TRIANGLE,

    /** A pill that lies on its side. */
    CAPSULE,

    CLOUD,

    DROPLET,

    /** A dome with a wavy hem. */
    GHOST,

    /** A wide bell with a scalloped edge. */
    JELLYFISH,

    /** A round head on four feet. */
    OCTOPUS,
}

/** What the character is made of. The names match the materials of the web avatar. */
enum class AgentMaterial {
    /** Long shaggy fur that falls from the crown. */
    FUR,

    /** The dense, very fine fibers of a cuddly toy. */
    PLUSH,

    /** Small curls like those of a poodle. */
    CURLY,

    /** A short upright pile that glows along the outline. */
    VELVET,

    /** Matte modeling clay with fingerprints. */
    CLAY,

    /** Clear fruit jelly with bubbles. It wobbles more than the others. */
    JELLY,
}
