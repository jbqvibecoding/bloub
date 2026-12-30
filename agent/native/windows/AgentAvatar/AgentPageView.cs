using System.IO;
using System.Reflection;
using System.Text.Json;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Threading;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.Wpf;

namespace AgentAvatar;

/// <summary>
/// What <see cref="AgentAvatarView"/>, <see cref="AgentStylePickerView"/> and
/// <see cref="AgentDoodlePadView"/> share: the look of the character, and a transparent web view that draws it.
/// </summary>
public abstract class AgentPageView : Decorator, IDisposable
{
    public static readonly DependencyProperty ShapeProperty =
        Option<AgentPageView, AgentShape>(nameof(Shape), AgentShape.Round);

    public static readonly DependencyProperty DoodleProperty =
        Option<AgentPageView, string?>(nameof(Doodle), null);

    public static readonly DependencyProperty MaterialProperty =
        Option<AgentPageView, AgentMaterial>(nameof(Material), AgentMaterial.Fur);

    public static readonly DependencyProperty ArtStyleProperty =
        Option<AgentPageView, AgentArtStyle>(nameof(ArtStyle), AgentArtStyle.Original);

    public static readonly DependencyProperty CoatProperty =
        Option<AgentPageView, string?>(nameof(Coat), null);

    /// <summary>Address of the page while <see cref="CoreWebView2.WebResourceRequested"/> answers for it.</summary>
    private const string Address = "https://agent-avatar.invalid/";

    private readonly string _bridge;
    private readonly bool _acceptsKeys;
    private readonly bool _needsAddress;
    private WebView2CompositionControl? _web;
    private bool _isReady;
    private bool _isUpdateScheduled;
    private bool _isDisposed;

    /// <param name="bridge">Object of the page that takes its options. The page draws what belongs to it.</param>
    /// <param name="acceptsKeys">Whether people can use the page with the keyboard.</param>
    /// <param name="needsAddress">Whether the page writes films, which browsers only allow at a secure address.</param>
    private protected AgentPageView(string bridge, bool acceptsKeys, bool needsAddress = false)
    {
        _bridge = bridge;
        _acceptsKeys = acceptsKeys;
        _needsAddress = needsAddress;
        Loaded += OnLoaded;
    }

    /// <summary>Outline of the body.</summary>
    public AgentShape Shape
    {
        get => (AgentShape)GetValue(ShapeProperty);
        set => SetValue(ShapeProperty, value);
    }

    /// <summary>
    /// A drawing that becomes the body and replaces <see cref="Shape"/>, as the text that
    /// <see cref="AgentDoodlePadView"/> gives. Any other text is ignored.
    /// </summary>
    public string? Doodle
    {
        get => (string?)GetValue(DoodleProperty);
        set => SetValue(DoodleProperty, value);
    }

    /// <summary>What the character is made of.</summary>
    public AgentMaterial Material
    {
        get => (AgentMaterial)GetValue(MaterialProperty);
        set => SetValue(MaterialProperty, value);
    }

    /// <summary>How the character is drawn.</summary>
    public AgentArtStyle ArtStyle
    {
        get => (AgentArtStyle)GetValue(ArtStyleProperty);
        set => SetValue(ArtStyleProperty, value);
    }

    /// <summary>
    /// Name of a preset coat, such as <c>coral</c>, or a color such as <c>#4f6bff</c>. <c>null</c> takes the
    /// colors of the art style.
    /// </summary>
    public string? Coat
    {
        get => (string?)GetValue(CoatProperty);
        set => SetValue(CoatProperty, value);
    }

    /// <summary>
    /// Raised when the web view cannot start, for example without the WebView2 Runtime. Show a still
    /// image in that case.
    /// </summary>
    public event EventHandler<Exception>? Unavailable;

    /// <summary>
    /// The drawing that the page has. It can be long, so it travels only when it is new. On the drawing pad an
    /// old one would also undo a line that is still on its way here.
    /// </summary>
    private protected string? KnownDoodle { get; set; }

    /// <summary>Everything the page needs to draw.</summary>
    private protected virtual Dictionary<string, object?> Options => new()
    {
        ["shape"] = Shape.ToString().ToLowerInvariant(),
        ["doodle"] = Doodle,
        ["material"] = Material.ToString().ToLowerInvariant(),
        ["artStyle"] = ArtStyle.ToString().ToLowerInvariant(),
        ["color"] = Coat,
    };

    public void Dispose()
    {
        _isDisposed = true;
        _isReady = false;
        Child = null;
        _web?.Dispose();
        _web = null;
        GC.SuppressFinalize(this);
    }

    /// <summary>Register a property that the page has to know.</summary>
    private protected static DependencyProperty Option<TOwner, TValue>(string name, TValue value)
        where TOwner : AgentPageView =>
        DependencyProperty.Register(
            name,
            typeof(TValue),
            typeof(TOwner),
            new PropertyMetadata(value, (view, _) => ((AgentPageView)view).ScheduleUpdate()));

    /// <summary>React to a message of the page.</summary>
    private protected abstract void Receive(string? type, JsonElement message);

    /// <summary>Send all changes made in one pass of the dispatcher together.</summary>
    private protected void ScheduleUpdate()
    {
        if (!_isReady || _isUpdateScheduled)
        {
            return;
        }

        _isUpdateScheduled = true;
        Dispatcher.BeginInvoke(DispatcherPriority.Render, () =>
        {
            var options = Options;

            if (Doodle == KnownDoodle)
            {
                options.Remove("doodle");
            }

            _isUpdateScheduled = false;
            KnownDoodle = Doodle;
            Send(new { type = "update", options });
        });
    }

    /// <summary>Send a message to the page once it is ready.</summary>
    private protected void Send(object message)
    {
        if (_isReady)
        {
            _web?.CoreWebView2.PostWebMessageAsJson(JsonSerializer.Serialize(message));
        }
    }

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
            Focusable = _acceptsKeys,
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
            core.Settings.AreDefaultContextMenusEnabled = _acceptsKeys;
            core.Settings.AreBrowserAcceleratorKeysEnabled = false;
            core.Settings.IsStatusBarEnabled = false;
            core.Settings.IsZoomControlEnabled = false;
            core.WebMessageReceived += (_, message) => Deliver(message.WebMessageAsJson);
            core.ProcessFailed += OnProcessFailed;

            if (_needsAddress)
            {
                core.AddWebResourceRequestedFilter($"{Address}*", CoreWebView2WebResourceContext.All);
                core.WebResourceRequested += (_, request) => request.Response =
                    core.Environment.CreateWebResourceResponse(OpenPage(), 200, "OK", "Content-Type: text/html; charset=utf-8");
            }

            // Start in the right state instead of changing to it after the first frame.
            var options = JsonSerializer.Serialize(Options);
            await core.AddScriptToExecuteOnDocumentCreatedAsync($"window.{_bridge}Options = {options}");
            ShowPage(core);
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
        else if (e.ProcessFailedKind == CoreWebView2ProcessFailedKind.RenderProcessExited && _web is not null)
        {
            _isReady = false;
            ShowPage(_web.CoreWebView2);
        }
    }

    private void ShowPage(CoreWebView2 core)
    {
        if (_needsAddress)
        {
            core.Navigate(Address);
        }
        else
        {
            using var reader = new StreamReader(OpenPage());
            core.NavigateToString(reader.ReadToEnd());
        }
    }

    private void Deliver(string json)
    {
        using var message = JsonDocument.Parse(json);

        if (message.RootElement.ValueKind != JsonValueKind.Object ||
            !message.RootElement.TryGetProperty("type", out var type))
        {
            return;
        }

        if (type.GetString() == "ready")
        {
            // Repeat what changed while the page was loading.
            _isReady = true;
            KnownDoodle = Doodle;
            Send(new { type = "update", options = Options });
        }

        Receive(type.GetString(), message.RootElement);
    }

    private static Stream OpenPage() =>
        typeof(AgentPageView).Assembly.GetManifestResourceStream("agent-avatar.html")
            ?? throw new FileNotFoundException("Run `pnpm build` in the agent folder to create agent-avatar.html.");
}
