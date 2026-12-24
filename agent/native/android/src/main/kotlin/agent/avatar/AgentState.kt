package agent.avatar

/** What the agent is doing. The names match the states of the web avatar. */
enum class AgentState(
    /** English description for assistive technology. */
    val label: String,
) {
    /** Nothing to do. The avatar breathes and looks around. */
    IDLE("Idle"),

    /** The microphone is open. */
    LISTENING("Listening"),

    /** The request arrived and no output exists yet. */
    THINKING("Thinking"),

    /** Tools are running. Set the progress when the amount of work is known. */
    WORKING("Working"),

    /** The answer is streaming or being read aloud. */
    SPEAKING("Speaking"),

    /** The agent cannot continue without an answer or an approval. */
    ASKING("Needs you"),

    /** A result or message is waiting to be opened. */
    NOTIFY("New message"),

    /** The task just finished. */
    SUCCESS("Done"),

    /** The task stopped with an error. */
    FAILED("Failed"),

    /** The agent is offline, paused or outside its working hours. */
    ASLEEP("Asleep"),
    ;

    /** Name of the state in messages and resources. */
    val id: String = name.lowercase()
}

/** A short reaction that plays over the current state. */
enum class AgentGesture {
    HELLO,
    NOD,
    SHAKE,
}
