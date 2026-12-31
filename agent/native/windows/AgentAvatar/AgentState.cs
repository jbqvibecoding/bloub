namespace AgentAvatar;

/// <summary>What the agent is doing. The names match the states of the web avatar.</summary>
public enum AgentState
{
    /// <summary>Nothing to do. The avatar breathes and looks around.</summary>
    Idle,

    /// <summary>The microphone is open.</summary>
    Listening,

    /// <summary>The request arrived and no output exists yet.</summary>
    Thinking,

    /// <summary>Tools are running. Set the progress when the amount of work is known.</summary>
    Working,

    /// <summary>The answer is streaming or being read aloud.</summary>
    Speaking,

    /// <summary>The agent cannot continue without an answer or an approval.</summary>
    Asking,

    /// <summary>A result or message is waiting to be opened.</summary>
    Notify,

    /// <summary>The task just finished.</summary>
    Success,

    /// <summary>The task stopped with an error.</summary>
    Failed,

    /// <summary>The agent is offline, paused or outside its working hours.</summary>
    Asleep,
}

/// <summary>A short reaction that plays over the current state.</summary>
public enum AgentGesture
{
    Hello,
    Nod,
    Shake,
}

public static class AgentStateExtensions
{
    /// <summary>Name of the state in messages and files.</summary>
    public static string Id(this AgentState state) => state.ToString().ToLowerInvariant();

    /// <summary>English description for tooltips and assistive technology.</summary>
    public static string Label(this AgentState state) => state switch
    {
        AgentState.Asking => "Needs you",
        AgentState.Notify => "New message",
        AgentState.Success => "Done",
        _ => state.ToString(),
    };
}
