using System.Drawing;
using System.Windows.Forms;

namespace AgentAvatar;

/// <summary>Shows the agent's state in the notification area of the taskbar.</summary>
public sealed class AgentTrayIcon : IDisposable
{
    private readonly NotifyIcon _icon = new();
    private AgentState _state;

    public AgentTrayIcon(AgentState state = AgentState.Idle)
    {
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
            _icon.Text = value.Label();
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
