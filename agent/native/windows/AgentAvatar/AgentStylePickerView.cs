using System.Text.Json;
using System.Windows;

namespace AgentAvatar;

/// <summary>
/// List of all art styles for WPF, for example for the settings of your app. Each entry shows the
/// character in your shape, material and color. The list scrolls inside this element, so give it a
/// height.
/// </summary>
/// <example>
/// <code>&lt;agent:AgentStylePickerView ArtStyle="{Binding ArtStyle}" /&gt;</code>
/// </example>
public sealed class AgentStylePickerView : AgentPanelView
{
    public static readonly DependencyProperty ShowsPreviewProperty =
        Option<AgentStylePickerView, bool>(nameof(ShowsPreview), true);

    static AgentStylePickerView()
    {
        // People change the style here, so a binding should also work in the other direction.
        ArtStyleProperty.OverrideMetadata(
            typeof(AgentStylePickerView),
            new FrameworkPropertyMetadata(
                AgentArtStyle.Original,
                FrameworkPropertyMetadataOptions.BindsTwoWayByDefault));
    }

    public AgentStylePickerView()
        : base("agentStylePicker")
    {
    }

    /// <summary>Show the chosen style on a moving avatar above the list.</summary>
    public bool ShowsPreview
    {
        get => (bool)GetValue(ShowsPreviewProperty);
        set => SetValue(ShowsPreviewProperty, value);
    }

    /// <summary>Raised when someone chooses another style, after <c>ArtStyle</c> has changed.</summary>
    public event EventHandler<AgentArtStyle>? Picked;

    private protected override Dictionary<string, object?> Options => new(base.Options)
    {
        ["preview"] = ShowsPreview,
    };

    private protected override void Receive(string? type, JsonElement message)
    {
        if (type == "pick" &&
            message.TryGetProperty("artStyle", out var id) &&
            Enum.TryParse<AgentArtStyle>(id.GetString(), ignoreCase: true, out var style))
        {
            // Unlike the setter, this keeps the binding.
            SetCurrentValue(ArtStyleProperty, style);
            Picked?.Invoke(this, style);
        }
    }
}
