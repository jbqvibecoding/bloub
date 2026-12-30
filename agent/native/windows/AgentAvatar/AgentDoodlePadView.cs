using System.ComponentModel;
using System.IO;
using System.Text.Json;
using System.Windows;
using Microsoft.Win32;

namespace AgentAvatar;

/// <summary>A picture or a film that someone made on the drawing pad.</summary>
/// <remarks>Set <c>Handled</c> to keep the pad from asking where to save the file.</remarks>
public sealed class AgentFileEventArgs : HandledEventArgs
{
    internal AgentFileEventArgs(string name, string type, byte[] data)
    {
        Name = name;
        Type = type;
        Data = data;
    }

    /// <summary>Name with an ending, such as <c>my-bot.png</c>.</summary>
    public string Name { get; }

    /// <summary>MIME type, such as <c>image/png</c>.</summary>
    public string Type { get; }

    public byte[] Data { get; }
}

/// <summary>
/// Drawing pad for WPF. What people draw comes to life as their own bot. <c>Doodle</c> holds the drawing. Give
/// it to an <see cref="AgentAvatarView"/> to meet the same bot there.
/// </summary>
/// <example>
/// <code>&lt;agent:AgentDoodlePadView Doodle="{Binding Doodle}" /&gt;</code>
/// </example>
public sealed class AgentDoodlePadView : AgentPanelView
{
    public static readonly DependencyProperty ShowsShareProperty =
        Option<AgentDoodlePadView, bool>(nameof(ShowsShare), true);

    private EventHandler<string>? _saved;

    static AgentDoodlePadView()
    {
        // People draw here, so a binding should also work in the other direction.
        DoodleProperty.OverrideMetadata(
            typeof(AgentDoodlePadView),
            new FrameworkPropertyMetadata(null, FrameworkPropertyMetadataOptions.BindsTwoWayByDefault));
    }

    public AgentDoodlePadView()
        : base("agentDoodlePad", needsAddress: true)
    {
    }

    /// <summary>Offer a picture and a short film of the bot.</summary>
    public bool ShowsShare
    {
        get => (bool)GetValue(ShowsShareProperty);
        set => SetValue(ShowsShareProperty, value);
    }

    /// <summary>
    /// Raised after each change with the new drawing, or <c>null</c> for empty paper. <c>Doodle</c> has changed
    /// already.
    /// </summary>
    public event EventHandler<string?>? DoodleChanged;

    /// <summary>Raised when someone presses Save. The button appears once you handle this event.</summary>
    public event EventHandler<string>? Saved
    {
        add
        {
            _saved += value;
            ScheduleUpdate();
        }

        remove
        {
            _saved -= value;
            ScheduleUpdate();
        }
    }

    /// <summary>
    /// Raised with a finished picture or film. The pad then asks where to save the file, unless you set
    /// <c>Handled</c>.
    /// </summary>
    public event EventHandler<AgentFileEventArgs>? FileReady;

    private protected override Dictionary<string, object?> Options => new(base.Options)
    {
        ["share"] = ShowsShare,
        ["save"] = _saved is not null,
    };

    private protected override void Receive(string? type, JsonElement message)
    {
        switch (type)
        {
            case "change":
                KnownDoodle = message.GetProperty("doodle").GetString();

                // Unlike the setter, this keeps the binding.
                SetCurrentValue(DoodleProperty, KnownDoodle);
                DoodleChanged?.Invoke(this, KnownDoodle);
                break;
            case "save":
                _saved?.Invoke(this, message.GetProperty("doodle").GetString()!);
                break;
            case "file":
                var file = new AgentFileEventArgs(
                    message.GetProperty("name").GetString()!,
                    message.GetProperty("mime").GetString()!,
                    message.GetProperty("data").GetBytesFromBase64());

                // The page waits for the end of this message, so a dialog must not open before.
                Dispatcher.BeginInvoke(() => Deliver(file));
                break;
        }
    }

    private void Deliver(AgentFileEventArgs file)
    {
        FileReady?.Invoke(this, file);

        if (file.Handled)
        {
            return;
        }

        var ending = Path.GetExtension(file.Name);
        var dialog = new SaveFileDialog
        {
            FileName = file.Name,
            DefaultExt = ending,
            Filter = $"{ending[1..].ToUpperInvariant()}|*{ending}",
        };

        if (dialog.ShowDialog(Window.GetWindow(this)) != true)
        {
            return;
        }

        try
        {
            File.WriteAllBytes(dialog.FileName, file.Data);
        }
        catch (Exception error) when (error is IOException or UnauthorizedAccessException)
        {
            MessageBox.Show(error.Message, dialog.Title, MessageBoxButton.OK, MessageBoxImage.Warning);
        }
    }
}
