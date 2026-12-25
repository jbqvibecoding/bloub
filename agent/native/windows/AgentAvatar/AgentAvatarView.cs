using System.IO;
using System.Reflection;
using System.Text.Json;
using System.Windows;
using System.Windows.Automation;
using System.Windows.Controls;
using System.Windows.Threading;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.Wpf;

namespace AgentAvatar;

/// <summary>
/// Animated avatar for WPF. It draws in a transparent web view and stays square and centered.
/// Set <c>AutomationProperties.Name</c> to replace the English description of the state.
/// </summary>
/// <example>
/// <code>&lt;agent:AgentAvatarView Width="96" Height="96" State="{Binding AgentState}" /&gt;</code>
/// </example>
public sealed class AgentAvatarView : Decorator, IDisposable
{
    public static readonly DependencyProperty StateProperty = Option(nameof(State), AgentState.Idle);

    public static readonly DependencyProperty ProgressProperty = Option<double?>(nameof(Progress), null);

    public static readonly DependencyProperty ShapeProperty = Option(nameof(Shape), AgentShape.Round);

    public static readonly DependencyProperty MaterialProperty = Option(nameof(Material), AgentMaterial.Fur);

    public static readonly DependencyProperty CoatProperty = Option(nameof(Coat), "blue");

    private WebView2CompositionControl? _web;
    private double? _level;
    private bool _isReady;
    private bool _isUpdateScheduled;
    private bool _isDisposed;

    public AgentAvatarView()
    {
        Loaded += OnLoaded;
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

    /// <summary>Outline of the body.</summary>
    public AgentShape Shape
    {
        get => (AgentShape)GetValue(ShapeProperty);
        set => SetValue(ShapeProperty, value);
    }

    /// <summary>What the character is made of.</summary>
    public AgentMaterial Material
    {
        get => (AgentMaterial)GetValue(MaterialProperty);
        set => SetValue(MaterialProperty, value);
    }

    /// <summary>Name of a preset coat, such as <c>coral</c>, or a color such as <c>#4f6bff</c>.</summary>
    public string Coat
    {
        get => (string)GetValue(CoatProperty);
        set => SetValue(CoatProperty, value);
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
            Send(new { type = "level", value });
        }
    }

    /// <summary>Raised after a click or tap on the character.</summary>
    public event EventHandler? Tapped;

    /// <summary>Raised when someone presses the character and starts to drag.</summary>
    public event EventHandler? DragStarted;

    /// <summary>Raised after a secondary click on the character.</summary>
    public event EventHandler? MenuRequested;

    /// <summary>
    /// Raised when the web view cannot start, for example without the WebView2 Runtime. Show a still
    /// image in that case.
    /// </summary>
    public event EventHandler<Exception>? Unavailable;

    /// <summary>Where the character was pressed last, relative to this element.</summary>
    internal Point PressedPoint { get; private set; }

    /// <summary>Play a short reaction over the current state.</summary>
    public void Play(AgentGesture gesture) =>
        Send(new { type = "play", gesture = gesture.ToString().ToLowerInvariant() });

    /// <summary>Look at a point relative to this element. The point may lie outside it.</summary>
    public void LookAt(Point point) => Send(new { type = "look", x = point.X, y = point.Y });

    /// <summary>Let the fur and the antenna trail while the window moves.</summary>
    public void Carry(Vector movement) => Send(new { type = "carry", x = movement.X, y = movement.Y });

    /// <summary>End a press when the app takes over the pointer, for example to drag the window.</summary>
    public void Release() => Send(new { type = "release" });

    public void Dispose()
    {
        _isDisposed = true;
        _isReady = false;
        Child = null;
        _web?.Dispose();
        _web = null;
    }

    protected override void OnPropertyChanged(DependencyPropertyChangedEventArgs e)
    {
        base.OnPropertyChanged(e);

        if (e.Property == AutomationProperties.NameProperty)
        {
            ScheduleUpdate();
        }
    }

    private static DependencyProperty Option<T>(string name, T value) =>
        DependencyProperty.Register(
            name,
            typeof(T),
            typeof(AgentAvatarView),
            new PropertyMetadata(value, (view, _) => ((AgentAvatarView)view).ScheduleUpdate()));

    private async void OnLoaded(object sender, RoutedEventArgs e)
    {
        if (_web is null && !_isDisposed)
        {
            await StartAsync();
        }
    }

    private async Task StartAsync()
    {
        // The ordinary WebView2 control paints over transparent WPF windows. This one composes with them.
        var web = new WebView2CompositionControl
        {
            DefaultBackgroundColor = System.Drawing.Color.Transparent,
            Focusable = false,
        };
        _web?.Dispose();
        _web = web;
        _isReady = false;
        Child = web;

        try
        {
            // The default folder lies next to the executable, which is read-only after installation.
            var app = Assembly.GetEntryAssembly()?.GetName().Name ?? "AgentAvatar";
            var data = Path.Combine(
                Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
                app,
                "WebView2");
            await web.EnsureCoreWebView2Async(await CoreWebView2Environment.CreateAsync(null, data));

            if (_isDisposed)
            {
                return;
            }

            var core = web.CoreWebView2;
            core.Settings.AreDevToolsEnabled = false;
            core.Settings.AreDefaultContextMenusEnabled = false;
            core.Settings.AreBrowserAcceleratorKeysEnabled = false;
            core.Settings.IsStatusBarEnabled = false;
            core.Settings.IsZoomControlEnabled = false;
            core.WebMessageReceived += (_, message) => Receive(message.WebMessageAsJson);
            core.ProcessFailed += OnProcessFailed;

            // Start in the right state instead of changing to it after the first frame.
            var options = JsonSerializer.Serialize(Options);
            await core.AddScriptToExecuteOnDocumentCreatedAsync($"window.agentAvatarOptions = {options}");
            core.NavigateToString(ReadPage());
        }
        catch (Exception error) when (!_isDisposed)
        {
            Unavailable?.Invoke(this, error);
        }
    }

    private async void OnProcessFailed(object? sender, CoreWebView2ProcessFailedEventArgs e)
    {
        if (_isDisposed)
        {
            return;
        }

        if (e.ProcessFailedKind == CoreWebView2ProcessFailedKind.BrowserProcessExited)
        {
            // Every object of the old control is dead now.
            await StartAsync();
        }
        else if (e.ProcessFailedKind == CoreWebView2ProcessFailedKind.RenderProcessExited)
        {
            _isReady = false;
            _web?.CoreWebView2.NavigateToString(ReadPage());
        }
    }

    private object Options => new
    {
        state = State.Id(),
        progress = Progress,
        shape = Shape.ToString().ToLowerInvariant(),
        material = Material.ToString().ToLowerInvariant(),
        color = Coat,
        ariaLabel = AutomationProperties.GetName(this) is { Length: > 0 } name ? name : null,
    };

    /// <summary>Send all changes made in one pass of the dispatcher together.</summary>
    private void ScheduleUpdate()
    {
        if (!_isReady || _isUpdateScheduled)
        {
            return;
        }

        _isUpdateScheduled = true;
        Dispatcher.BeginInvoke(DispatcherPriority.Render, () =>
        {
            _isUpdateScheduled = false;
            Send(new { type = "update", options = Options });
        });
    }

    private void Send(object message)
    {
        if (_isReady)
        {
            _web?.CoreWebView2.PostWebMessageAsJson(JsonSerializer.Serialize(message));
        }
    }

    private void Receive(string json)
    {
        using var message = JsonDocument.Parse(json);

        if (message.RootElement.ValueKind != JsonValueKind.Object ||
            !message.RootElement.TryGetProperty("type", out var type))
        {
            return;
        }

        switch (type.GetString())
        {
            case "ready":
                // Repeat what changed while the page was loading.
                _isReady = true;
                Send(new { type = "update", options = Options });
                Send(new { type = "level", value = _level });
                break;
            case "press":
                PressedPoint = new Point(
                    message.RootElement.GetProperty("x").GetDouble(),
                    message.RootElement.GetProperty("y").GetDouble());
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

    private static string ReadPage()
    {
        using var stream = typeof(AgentAvatarView).Assembly.GetManifestResourceStream("agent-avatar.html")
            ?? throw new FileNotFoundException("Run `pnpm build` in the agent folder to create agent-avatar.html.");
        using var reader = new StreamReader(stream);

        return reader.ReadToEnd();
    }
}
