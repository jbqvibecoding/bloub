using System.Globalization;
using System.IO;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Controls.Primitives;
using System.Windows.Input;
using System.Windows.Interop;
using System.Windows.Media;
using System.Windows.Threading;

namespace AgentAvatar;

/// <summary>
/// Floats the avatar above other windows. People can drag it anywhere, and its place survives a restart.
/// The eyes follow the cursor across the whole screen. Clicks beside the body reach the window behind it.
/// </summary>
public sealed class CompanionWindow : Window
{
    private const int ExtendedStyle = -20;
    private const long ToolWindow = 0x00000080;
    private const long NoActivate = 0x08000000;

    private readonly string _positionFile;
    private readonly DispatcherTimer _eyes = new(DispatcherPriority.Background)
    {
        Interval = TimeSpan.FromMilliseconds(33),
    };
    private NativePoint _cursor;
    private Point? _dragged;

    /// <param name="state">What the agent is doing.</param>
    /// <param name="coat">
    /// Name of a preset coat or a color such as <c>#4f6bff</c>. <c>null</c> takes the colors of the art style.
    /// </param>
    /// <param name="size">Width and height in device-independent pixels.</param>
    /// <param name="name">File name that stores the position. Use a different one for each companion.</param>
    /// <param name="shape">Outline of the body.</param>
    /// <param name="material">What the character is made of.</param>
    /// <param name="artStyle">How the character is drawn.</param>
    /// <param name="doodle">
    /// A drawing from <see cref="AgentDoodlePadView"/> that becomes the body and replaces the shape.
    /// </param>
    public CompanionWindow(
        AgentState state = AgentState.Idle,
        string? coat = null,
        double size = 160,
        string name = "companion",
        AgentShape shape = AgentShape.Round,
        AgentMaterial material = AgentMaterial.Fur,
        AgentArtStyle artStyle = AgentArtStyle.Original,
        string? doodle = null)
    {
        var app = Assembly.GetEntryAssembly()?.GetName().Name ?? "AgentAvatar";
        _positionFile = Path.Combine(
            Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
            app,
            $"{name}.position");

        Avatar = new AgentAvatarView
        {
            State = state,
            Shape = shape,
            Doodle = doodle,
            Material = material,
            ArtStyle = artStyle,
            Coat = coat,
        };
        Content = Avatar;
        Width = size;
        Height = size;
        Title = "Agent";

        // Windows sends clicks on fully transparent pixels of a layered window to the window behind it.
        WindowStyle = WindowStyle.None;
        AllowsTransparency = true;
        Background = Brushes.Transparent;
        ResizeMode = ResizeMode.NoResize;
        ShowInTaskbar = false;
        ShowActivated = false;
        Topmost = true;
        WindowStartupLocation = WindowStartupLocation.Manual;
        RestorePosition();

        Avatar.DragStarted += OnDragStarted;
        Avatar.MenuRequested += OnMenuRequested;
        LocationChanged += OnLocationChanged;
        _eyes.Tick += OnTick;
        IsVisibleChanged += (_, _) => _eyes.IsEnabled = IsVisible;
    }

    /// <summary>Change the state, the look and the click handler here.</summary>
    public AgentAvatarView Avatar { get; }

    /// <summary>Shown after a secondary click on the character.</summary>
    public ContextMenu? Menu { get; set; }

    protected override void OnSourceInitialized(EventArgs e)
    {
        base.OnSourceInitialized(e);

        // Keep the keyboard focus where the user is typing, and stay out of Alt+Tab.
        var window = new WindowInteropHelper(this).Handle;
        var style = GetWindowLongPtr(window, ExtendedStyle).ToInt64();
        SetWindowLongPtr(window, ExtendedStyle, new IntPtr(style | ToolWindow | NoActivate));
    }

    protected override void OnClosed(EventArgs e)
    {
        _eyes.Stop();
        Avatar.Dispose();
        base.OnClosed(e);
    }

    private void OnTick(object? sender, EventArgs e)
    {
        if (GetCursorPos(out var cursor) && (cursor.X != _cursor.X || cursor.Y != _cursor.Y))
        {
            _cursor = cursor;
            Avatar.LookAt(Avatar.PointFromScreen(new Point(cursor.X, cursor.Y)));
        }
    }

    private void OnDragStarted(object? sender, EventArgs e)
    {
        // The message arrives a moment later, so the button may be up again.
        if (Mouse.LeftButton != MouseButtonState.Pressed)
        {
            return;
        }

        Avatar.Release();
        _dragged = new Point(Left, Top);

        // Bring the pressed point under the cursor, which has moved on since.
        if (GetCursorPos(out var cursor))
        {
            var ahead = Avatar.PointFromScreen(new Point(cursor.X, cursor.Y)) - Avatar.PressedPoint;
            Left += ahead.X;
            Top += ahead.Y;
        }

        // This returns when the user lets go.
        DragMove();
        _dragged = null;
        SavePosition();
    }

    private void OnLocationChanged(object? sender, EventArgs e)
    {
        if (_dragged is { } before)
        {
            var now = new Point(Left, Top);
            _dragged = now;
            Avatar.Carry(now - before);
        }
    }

    private void OnMenuRequested(object? sender, EventArgs e)
    {
        if (Menu is null)
        {
            return;
        }

        // A menu closes on an outside click only while its app is in the foreground.
        Activate();
        Menu.Placement = PlacementMode.MousePoint;
        Menu.IsOpen = true;
    }

    private void RestorePosition()
    {
        var area = SystemParameters.WorkArea;
        Left = area.Right - Width - 24;
        Top = area.Bottom - Height - 24;

        try
        {
            var parts = File.ReadAllText(_positionFile).Split(' ');
            var left = double.Parse(parts[0], CultureInfo.InvariantCulture);
            var top = double.Parse(parts[1], CultureInfo.InvariantCulture);
            var screens = new Rect(
                SystemParameters.VirtualScreenLeft,
                SystemParameters.VirtualScreenTop,
                SystemParameters.VirtualScreenWidth,
                SystemParameters.VirtualScreenHeight);

            // The display may be gone. Then the default corner is easier to find.
            if (screens.Contains(new Point(left + Width / 2, top + Height / 2)))
            {
                Left = left;
                Top = top;
            }
        }
        catch (Exception error) when (error is IOException or UnauthorizedAccessException or FormatException or IndexOutOfRangeException)
        {
            // Nothing has been stored yet, or the file is damaged.
        }
    }

    private void SavePosition()
    {
        try
        {
            Directory.CreateDirectory(Path.GetDirectoryName(_positionFile)!);
            File.WriteAllText(_positionFile, FormattableString.Invariant($"{Left} {Top}"));
        }
        catch (Exception error) when (error is IOException or UnauthorizedAccessException)
        {
            // The companion still works. It only forgets its place.
        }
    }

    [StructLayout(LayoutKind.Sequential)]
    private struct NativePoint
    {
        public int X;
        public int Y;
    }

    [DllImport("user32.dll")]
    [return: MarshalAs(UnmanagedType.Bool)]
    private static extern bool GetCursorPos(out NativePoint point);

    [DllImport("user32.dll", EntryPoint = "GetWindowLongPtrW")]
    private static extern IntPtr GetWindowLongPtr(IntPtr window, int index);

    [DllImport("user32.dll", EntryPoint = "SetWindowLongPtrW")]
    private static extern IntPtr SetWindowLongPtr(IntPtr window, int index, IntPtr value);
}
