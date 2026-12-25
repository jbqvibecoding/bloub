using System.Drawing;
using System.Windows.Forms;

namespace AgentAvatar;

/// <summary>Shows the agent's state in the notification area of the taskbar.</summary>
public sealed class AgentTrayIcon : IDisposable
{
    private readonly NotifyIcon _icon = new();
    private readonly Func<AgentState, string> _label;
    private AgentState _state;

    /// <param name="state">What the agent is doing.</param>
    /// <param name="label">Describes a state in the tooltip. Defaults to English.</param>
    public AgentTrayIcon(AgentState state = AgentState.Idle, Func<AgentState, string>? label = null)
    {
        _label = label ?? (value => value.Label());
        _icon.MouseClick += (_, e) =>
        {
            if (e.Button == MouseButtons.Left)
            {
                Click?.Invoke(this, EventArgs.Empty);
            }
        };
        State = state;
        _icon.Visible = true;
    }

    /// <summary>Raised after a click with the primary button.</summary>
    public event EventHandler? Click;

    public AgentState State
    {
        get => _state;
        set
        {
            _state = value;
            var previous = _icon.Icon;
            _icon.Icon = Load(value);
            _icon.Text = _label(value);
            previous?.Dispose();
        }
    }

    /// <summary>Shown after a click with the secondary button.</summary>
    public ContextMenuStrip? Menu
    {
        get => _icon.ContextMenuStrip;
        set => _icon.ContextMenuStrip = value;
    }

    public void Dispose()
    {
        // Windows keeps the image of a hidden icon until the cursor passes over it.
        _icon.Visible = false;
        _icon.Icon?.Dispose();
        _icon.Dispose();
    }

    private static Icon Load(AgentState state)
    {
        var name = $"tray-{state.Id()}.ico";
        using var stream = typeof(AgentTrayIcon).Assembly.GetManifestResourceStream(name)
            ?? throw new InvalidOperationException($"{name} is missing from the assembly.");

        return new Icon(stream, SystemInformation.SmallIconSize);
    }
}
