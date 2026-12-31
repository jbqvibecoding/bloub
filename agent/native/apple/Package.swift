// swift-tools-version: 5.9
import PackageDescription

let package = Package(
  name: "AgentAvatar",
  platforms: [.macOS(.v12), .iOS(.v15)],
  products: [
    .library(name: "AgentAvatar", targets: ["AgentAvatar"]),
  ],
  targets: [
    // `pnpm build` writes agent-avatar.html into Resources.
    .target(
      name: "AgentAvatar",
      resources: [.process("Resources")]
    ),
    .executableTarget(name: "Demo", dependencies: ["AgentAvatar"]),
  ]
)
