using System.Diagnostics;
using System.Text.Json;
using System.Windows;
using System.Windows.Documents;
using System.Windows.Media;

namespace AgentAvatar;

/// <summary>
/// What <see cref="AgentStylePickerView"/> and <see cref="AgentDoodlePadView"/> share: texts that people read. A
/// panel takes the background from your window and suits a light text color around it with its dark version.
/// </summary>
public abstract class AgentPanelView : AgentPageView
{
    public static readonly DependencyProperty LabelsProperty =
        Option<AgentPanelView, string?>(nameof(Labels), null);

    private protected AgentPanelView(string bridge, bool needsAddress = false)
        : base(bridge, acceptsKeys: true, needsAddress)
    {
    }

    /// <summary>
    /// Texts in another language as JSON, such as <c>{"search": "Rechercher"}</c>. The others stay English.
    /// </summary>
    public string? Labels
    {
        get => (string?)GetValue(LabelsProperty);
        set => SetValue(LabelsProperty, value);
    }

    private protected override Dictionary<string, object?> Options => new(base.Options)
    {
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
