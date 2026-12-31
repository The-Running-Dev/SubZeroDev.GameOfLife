using System.Diagnostics;
using System.IO;
using System.Windows;
using FastLane.Host.Core;
using Microsoft.Web.WebView2.Core;
using Microsoft.Win32;

namespace FastLane.Host;

/// <summary>A window around the bundled web client. It holds no game logic.</summary>
public partial class MainWindow : Window, IFileDialogs
{
    private const string HostName = "fastlane.local";
    private const string Origin = "https://" + HostName;

    public MainWindow()
    {
        InitializeComponent();
        Loaded += async (_, _) =>
        {
            try { await StartAsync(); }
            catch (Exception e)
            {
#if TEST_BUILD
                // An unattended run has nobody to dismiss a message box.
                Trace($"failed: {e}");
                Close();
                return;
#else
                var reason = e is WebView2RuntimeNotFoundException
                    ? "This computer does not have the Microsoft Edge WebView2 Runtime. Install it from\n"
                        + "https://developer.microsoft.com/microsoft-edge/webview2/\n"
                        + "and start the game again. Your saved games are not affected."
                    : e.Message;
                MessageBox.Show(this, $"The game could not start.\n\n{reason}", Title, MessageBoxButton.OK, MessageBoxImage.Error);
                Close();
#endif
            }
        };
    }

#if TEST_BUILD
    private static void Trace(string line)
    {
        Directory.CreateDirectory(DataDirectory());
        File.AppendAllText(Path.Combine(DataDirectory(), "startup.log"), line + Environment.NewLine);
    }
#endif

    private static string DataDirectory()
    {
#if TEST_BUILD
        if (Environment.GetEnvironmentVariable("FASTLANE_DATA_DIR") is { Length: > 0 } scratch) return scratch;
#endif
        return LocalFolder("GooseInTheBusLane");
    }

    private static string LocalFolder(string name) =>
        Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), name);

    /// <summary>The first start under this name copies what the former one saved, before anything is made.</summary>
    private static void BringSavesAcross(string data)
    {
        // A test build pointed at a scratch folder has nothing of a player's to bring.
        if (data != LocalFolder("GooseInTheBusLane")) return;
        var former = LocalFolder("LifeInTheFastLane");
        try { DataFolder.CopyFromFormerName(former, data, () => Process.GetProcessesByName("LifeInTheFastLane").Length > 0); }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException)
        {
            throw new IOException($"Your saved games could not be copied from\n{former}\nClose every copy of the game, under either "
                + $"name, then start it again. Nothing there was changed.\n\n{e.Message}", e);
        }
    }

    private async Task StartAsync()
    {
#if !TEST_BUILD
        // The runtime reads extra browser switches, remote debugging among them, from this variable.
        Environment.SetEnvironmentVariable("WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS", null);
#endif
        var data = DataDirectory();
        BringSavesAcross(data);
        var bridge = new Bridge(new SlotStore(Path.Combine(data, "saves")), this, Origin);
        var options = new CoreWebView2EnvironmentOptions();
#if TEST_BUILD
        if (Environment.GetEnvironmentVariable("FASTLANE_DEBUG_PORT") is { Length: > 0 } port)
            options.AdditionalBrowserArguments = $"--remote-debugging-port={int.Parse(port)}";
        Trace("creating WebView2 environment");
#endif
        var webview = Path.Combine(data, "webview");
#if TEST_BUILD
        // Lets two instances share one save folder, each with its own browser and debug port.
        if (Environment.GetEnvironmentVariable("FASTLANE_WEBVIEW_DIR") is { Length: > 0 } profile) webview = profile;
#endif
        var environment = await CoreWebView2Environment.CreateAsync(userDataFolder: webview, options: options);
        await View.EnsureCoreWebView2Async(environment);
        var core = View.CoreWebView2;
#if TEST_BUILD
        Trace($"WebView2 {environment.BrowserVersionString} ready, debug arguments: {options.AdditionalBrowserArguments}");
        core.NavigationCompleted += (_, e) => Trace($"navigation completed: {e.IsSuccess} {e.WebErrorStatus}");
#endif

        core.Settings.AreDefaultContextMenusEnabled = false;
        core.Settings.IsStatusBarEnabled = false;
        core.Settings.IsPasswordAutosaveEnabled = false;
        core.Settings.IsGeneralAutofillEnabled = false;
#if !TEST_BUILD
        core.Settings.AreDevToolsEnabled = false;
#endif
        core.SetVirtualHostNameToFolderMapping(HostName, Path.Combine(AppContext.BaseDirectory, "wwwroot"), CoreWebView2HostResourceAccessKind.DenyCors);

        core.NavigationStarting += (_, e) => e.Cancel = !IsBundled(e.Uri);
        // A new document has no unsaved game. A cancelled navigation never gets this far.
        core.ContentLoading += (_, _) => bridge.Unsaved = false;
        Closing += (_, e) =>
        {
            if (!bridge.Unsaved) return;
            e.Cancel = MessageBox.Show(this, "The latest change is not saved. Closing the window will lose it.\n\nClose anyway?",
                Title, MessageBoxButton.YesNo, MessageBoxImage.Warning, MessageBoxResult.No) != MessageBoxResult.Yes;
        };
        core.NewWindowRequested += (_, e) => e.Handled = true;
        core.DownloadStarting += (_, e) => e.Cancel = true;
        core.PermissionRequested += (_, e) => e.State = CoreWebView2PermissionState.Deny;
        core.AddWebResourceRequestedFilter("*", CoreWebView2WebResourceContext.All);
        core.WebResourceRequested += (_, e) =>
        {
            if (!IsBundled(e.Request.Uri))
                e.Response = environment.CreateWebResourceResponse(null, 403, "Blocked", "");
        };
        core.WebMessageReceived += (_, e) =>
        {
            string message;
            try { message = e.TryGetWebMessageAsString(); }
            catch (ArgumentException) { return; } // not a string: not our client
            var source = e.Source;
            // Posted so that a file dialog is not opened from inside the WebView2 event.
            Dispatcher.BeginInvoke(() => core.PostWebMessageAsString(bridge.Handle(source, message)));
        };

        core.Navigate(Origin + "/index.html");
    }

    private static bool IsBundled(string uri) =>
        Uri.TryCreate(uri, UriKind.Absolute, out var target) && target.GetLeftPart(UriPartial.Authority) == Origin;

    bool IFileDialogs.Export(string suggestedName, string content)
    {
        var dialog = new SaveFileDialog { FileName = suggestedName, Filter = "Saved game (*.json)|*.json", DefaultExt = ".json" };
        if (dialog.ShowDialog(this) != true) return false;
        File.WriteAllText(dialog.FileName, content);
        return true;
    }

    string? IFileDialogs.Import(int maxChars)
    {
        var dialog = new OpenFileDialog { Filter = "Saved game (*.json)|*.json|All files (*.*)|*.*" };
        if (dialog.ShowDialog(this) != true) return null;
        // Refused by the client's own size check; do not read an arbitrarily large file first.
        if (new FileInfo(dialog.FileName).Length > 4L * maxChars) throw new IOException("The file is too large to be a save.");
        return File.ReadAllText(dialog.FileName);
    }
}
