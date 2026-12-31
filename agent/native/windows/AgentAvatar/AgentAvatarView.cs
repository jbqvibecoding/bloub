using System.Text.Json;
using System.Windows;
using System.Windows.Automation;

namespace AgentAvatar;

/// <summary>
/// Animated avatar for WPF. It draws in a transparent web view and stays square and centered.
/// Set <c>AutomationProperties.Name</c> to replace the English description of the state.
/// </summary>
/// <example>
/// <code>&lt;agent:AgentAvatarView Width="96" Height="96" State="{Binding AgentState}" /&gt;</code>
/// </example>
public sealed class AgentAvatarView : AgentPageView
{
    public static readonly DependencyProperty StateProperty =
        Option<AgentAvatarView, AgentState>(nameof(State), AgentState.Idle);

    public static readonly DependencyProperty ProgressProperty =
        Option<AgentAvatarView, double?>(nameof(Progress), null);

    private double? _level;

    public AgentAvatarView()
        : base("agentAvatar", acceptsKeys: false)
    {
    }

    /// <summary>What the agent is doing.</summary>
    public AgentState State
    {
        get => (AgentState)GetValue(StateProperty);
        set => SetValue(StateProperty, value);
    }

    /// <summary>
    /// Completed share of the task from 0 to 1 while working, or <c>null</c> when it is unknown.
    /// </summary>
    public double? Progress
    {
        get => (double?)GetValue(ProgressProperty);
        set => SetValue(ProgressProperty, value);
    }

    /// <summary>
    /// Loudness of the microphone or the voice from 0 to 1. <c>null</c> imitates a voice.
    /// </summary>
    public double? Level
    {
        get => _level;
        set
        {
            _level = value;
            SendLevel();
        }
    }

    /// <summary>Raised after a click or tap on the character.</summary>
    public event EventHandler? Tapped;

    /// <summary>Raised when someone presses the character and starts to drag.</summary>
    public event EventHandler? DragStarted;

    /// <summary>Raised after a secondary click on the character.</summary>
    public event EventHandler? MenuRequested;

    /// <summary>Where the character was pressed last, relative to this element.</summary>
    internal Point PressedPoint { get; private set; }

    private protected override Dictionary<string, object?> Options => new(base.Options)
    {
        ["state"] = State.Id(),
        ["progress"] = Finite(Progress),
        ["ariaLabel"] = AutomationProperties.GetName(this) is { Length: > 0 } name ? name : null,
    };

    /// <summary>Play a short reaction over the current state.</summary>
    public void Play(AgentGesture gesture) =>
        Send(new { type = "play", gesture = gesture.ToString().ToLowerInvariant() });

    /// <summary>Look at a point relative to this element. The point may lie outside it.</summary>
    public void LookAt(Point point) => Send(new { type = "look", x = point.X, y = point.Y });

    /// <summary>Let the fur and the antenna trail while the window moves.</summary>
    public void Carry(Vector movement) => Send(new { type = "carry", x = movement.X, y = movement.Y });

    /// <summary>End a press when the app takes over the pointer, for example to drag the window.</summary>
    public void Release() => Send(new { type = "release" });

    protected override void OnPropertyChanged(DependencyPropertyChangedEventArgs e)
    {
        base.OnPropertyChanged(e);

        if (e.Property == AutomationProperties.NameProperty)
        {
            ScheduleUpdate();
        }
    }

    private protected override void Receive(string? type, JsonElement message)
    {
        switch (type)
        {
            case "ready":
                SendLevel();
                break;
            case "press":
                PressedPoint = new Point(message.GetProperty("x").GetDouble(), message.GetProperty("y").GetDouble());
                break;
            case "tap":
                Tapped?.Invoke(this, EventArgs.Empty);
                break;
            case "drag":
                DragStarted?.Invoke(this, EventArgs.Empty);
                break;
            case "menu":
                MenuRequested?.Invoke(this, EventArgs.Empty);
                break;
        }
    }

    private void SendLevel() => Send(new { type = "level", value = Finite(_level) });

    /// <summary>JSON has no infinity and no NaN.</summary>
    private static double? Finite(double? value) => value is { } number && double.IsFinite(number) ? number : null;
}
