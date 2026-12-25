/// Outline of the body. The raw values match the shapes of the web avatar.
public enum AgentShape: String, CaseIterable, Sendable {
  /// A ball that is a little wider than tall and rests on a flat base.
  case round
  case circle
  case squircle
  case hexagon
  /// A hexagon with very soft corners.
  case cushion
  case triangle
  /// A pill that lies on its side.
  case capsule
  case cloud
  case droplet
  /// A dome with a wavy hem.
  case ghost
  /// A wide bell with a scalloped edge.
  case jellyfish
  /// A round head on four feet.
  case octopus
}

/// What the character is made of. The raw values match the materials of the web avatar.
public enum AgentMaterial: String, CaseIterable, Sendable {
  /// Long shaggy fur that falls from the crown.
  case fur
  /// The dense, very fine fibers of a cuddly toy.
  case plush
  /// Small curls like those of a poodle.
  case curly
  /// A short upright pile that glows along the outline.
  case velvet
  /// Matte modeling clay with fingerprints.
  case clay
  /// Clear fruit jelly with bubbles. It wobbles more than the others.
  case jelly
}
