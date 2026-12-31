using Velopack;

namespace FastLane.Host;

public static class Program
{
    [STAThread]
    public static void Main()
    {
        // First: the installer starts the executable with its own arguments and expects it to exit
        // before any window, browser profile or save folder exists. The game never looks for updates.
        VelopackApp.Build().SetAutoApplyOnStartup(false).Run();
        var app = new App();
        app.InitializeComponent();
        app.Run(new MainWindow());
    }
}
