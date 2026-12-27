using System.Windows;
using System.Windows.Controls;
using AgentAvatar;

namespace Demo;

/// <summary>Run <c>dotnet run --project Demo</c> on Windows to see the companion and the tray icon.</summary>
internal static class Program
{
    [STAThread]
    private static void Main()
    {
        var app = new Application
        {
            ShutdownMode = ShutdownMode.OnExplicitShutdown,
        };
        var companion = new CompanionWindow();
        using var tray = new AgentTrayIcon();
        var menu = new ContextMenu();
        var trayMenu = new System.Windows.Forms.ContextMenuStrip();
        Window? settings = null;

        void Choose(AgentState state)
        {
            companion.Avatar.Progress = state == AgentState.Working ? 0.4 : null;
            companion.Avatar.State = state;
            tray.State = state;
        }

        void Add(string label, Action action)
        {
            var item = new MenuItem
            {
                Header = label,
            };
            item.Click += (_, _) => action();
            menu.Items.Add(item);
            trayMenu.Items.Add(label, null, (_, _) => action());
        }

        void AddChoices<T>(string label, Action<T> choose) where T : struct, Enum
        {
            var list = new MenuItem
            {
                Header = label,
            };

            foreach (var value in Enum.GetValues<T>())
            {
                var item = new MenuItem
                {
                    Header = value.ToString(),
                };
                item.Click += (_, _) => choose(value);
                list.Items.Add(item);
            }

            menu.Items.Add(list);
        }

        void OpenSettings()
        {
            if (settings is not null)
            {
                settings.Activate();
                return;
            }

            var picker = new AgentStylePickerView
            {
                Shape = companion.Avatar.Shape,
                Material = companion.Avatar.Material,
                ArtStyle = companion.Avatar.ArtStyle,
            };
            picker.Picked += (_, style) => companion.Avatar.ArtStyle = style;
            settings = new Window
            {
                Title = "Art style",
                Content = picker,
                Width = 420,
                Height = 640,
            };
            settings.Closed += (_, _) =>
            {
                picker.Dispose();
                settings = null;
            };
            settings.Show();
        }

        foreach (var state in Enum.GetValues<AgentState>())
        {
            Add(state.Label(), () => Choose(state));
        }

        AddChoices<AgentShape>("Shape", shape => companion.Avatar.Shape = shape);
        AddChoices<AgentMaterial>("Material", material => companion.Avatar.Material = material);
        Add("Art style…", OpenSettings);
        Add("Quit", app.Shutdown);
        companion.Menu = menu;
        companion.Avatar.Tapped += (_, _) => companion.Avatar.Play(AgentGesture.Hello);
        companion.Avatar.Unavailable += (_, error) => MessageBox.Show(error.Message, "Agent avatar");
        tray.Menu = trayMenu;
        tray.Click += (_, _) => companion.Avatar.Play(AgentGesture.Hello);
        companion.Show();
        app.Run();
    }
}
