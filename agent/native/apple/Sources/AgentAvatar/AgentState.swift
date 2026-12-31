/// What the agent is doing. The raw values match the states of the web avatar.
public enum AgentState: String, CaseIterable, Sendable {
  /// Nothing to do. The avatar breathes and looks around.
  case idle
  /// The microphone is open.
  case listening
  /// The request arrived and no output exists yet.
  case thinking
  /// Tools are running. Pass `progress` when the amount of work is known.
  case working
  /// The answer is streaming or being read aloud.
  case speaking
  /// The agent cannot continue without an answer or an approval.
  case asking
  /// A result or message is waiting to be opened.
  case notify
  /// The task just finished.
  case success
  /// The task stopped with an error.
  case failed
  /// The agent is offline, paused or outside its working hours.
  case asleep

  /// English description for assistive technology. Localize it in your app if needed.
  public var label: String {
    switch self {
    case .idle: "Idle"
    case .listening: "Listening"
    case .thinking: "Thinking"
    case .working: "Working"
    case .speaking: "Speaking"
    case .asking: "Needs you"
    case .notify: "New message"
    case .success: "Done"
    case .failed: "Failed"
    case .asleep: "Asleep"
    }
  }
}

/// A short reaction that plays over the current state.
public enum AgentGesture: String, Sendable {
  case hello
  case nod
  case shake
}
