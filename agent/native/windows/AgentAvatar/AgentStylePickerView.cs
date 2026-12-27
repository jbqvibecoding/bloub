using System.Diagnostics;
using System.Text.Json;
using System.Windows;
using System.Windows.Documents;
using System.Windows.Media;

namespace AgentAvatar;

/// <summary>
/// List of all art styles for WPF, for example for the settings of your app. Each entry shows the
/// character in your shape, material and color. The list scrolls inside this element, so give it a
/// height. It takes the background from your window and suits a light text color around it with its
/// dark version.
/// </summary>
/// <example>
/// <code>&lt;agent:AgentStylePickerView ArtStyle="{Binding ArtStyle}" /&gt;</code>
/// </example>
public sealed class AgentStylePickerView : AgentPageView
{
    public static readonly DependencyProperty ShowsPreviewProperty =
        Option<AgentStylePickerView, bool>(nameof(ShowsPreview), true);

    public static readonly DependencyProperty LabelsProperty =
        Option<AgentStylePickerView, string?>(nameof(Labels), null);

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
        : base("agentStylePicker", acceptsText: true)
    {
    }

    /// <summary>Show the chosen style on a moving avatar above the list.</summary>
    public bool ShowsPreview
    {
        get => (bool)GetValue(ShowsPreviewProperty);
        set => SetValue(ShowsPreviewProperty, value);
    }

    /// <summary>
    /// Texts in another language as JSON, such as <c>{"search": "Rechercher"}</c>. The others stay English.
    /// </summary>
    public string? Labels
    {
        get => (string?)GetValue(LabelsProperty);
        set => SetValue(LabelsProperty, value);
    }

    /// <summary>Raised when someone chooses another style, after <c>ArtStyle</c> has changed.</summary>
    public event EventHandler<AgentArtStyle>? Picked;

    private protected override Dictionary<string, object?> Options => new(base.Options)
    {
        ["preview"] = ShowsPreview,
        ["labels"] = ReadLabels(),
        ["theme"] = IsLight(TextElement.GetForeground(this)) ? "dark" : "light",
    };

    protected override void OnPropertyChanged(DependencyPropertyChangedEventArgs e)
    {
        base.OnPropertyChanged(e);

        if (e.Property == TextElement.ForegroundProperty)
        {
            ScheduleUpdate();
        }
    }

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

    private JsonElement? ReadLabels()
    {
        try
        {
            return Labels is null ? null : JsonSerializer.Deserialize<JsonElement>(Labels);
        }
        catch (JsonException error)
        {
            Trace.TraceWarning($"The labels must be a JSON object. {error.Message}");

            return null;
        }
    }

    private static bool IsLight(Brush text) =>
        text is SolidColorBrush { Color: var color } && color.R * 0.3 + color.G * 0.6 + color.B * 0.1 > 127;
}
