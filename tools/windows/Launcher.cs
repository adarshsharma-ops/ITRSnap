using System;
using System.Diagnostics;
using System.IO;
using System.Reflection;
using System.Windows.Forms;

[assembly: AssemblyTitle("ITRSnap")]
[assembly: AssemblyProduct("ITRSnap")]
[assembly: AssemblyCompany("ITRSnap contributors")]
[assembly: AssemblyVersion("0.5.9.0")]
[assembly: AssemblyFileVersion("0.5.9.0")]
[assembly: AssemblyInformationalVersion("0.5.9.0")]

internal static class Launcher
{
    [STAThread]
    private static int Main(string[] args)
    {
        bool test = args.Length == 1 && args[0] == "--self-test";
        string root = AppDomain.CurrentDomain.BaseDirectory;
        string html = Path.Combine(root, "ITRSnap.html");
        string runtime = Path.Combine(root, "node.exe");
        string helper = Path.Combine(root, "portal", "start.cjs");
        try
        {
            if (File.Exists(runtime) && File.Exists(html) && File.Exists(helper))
            {
                var launch = new ProcessStartInfo {
                    FileName = runtime,
                    WorkingDirectory = root,
                    Arguments = "--no-global-search-paths \"" + helper + "\"" + (test ? " --self-test" : ""),
                    UseShellExecute = false,
                    CreateNoWindow = true
                };
                foreach (string key in new[] {
                    "NODE_OPTIONS", "NODE_PATH", "DEBUG", "PWDEBUG", "NODE_DEBUG",
                    "NODE_V8_COVERAGE", "NODE_COMPILE_CACHE", "NODE_REDIRECT_WARNINGS",
                    "PW_PROFILE_DIR", "ITRSNAP_LAUNCHER", "PLAYWRIGHT_BROWSERS_PATH"
                }) launch.EnvironmentVariables.Remove(key);
                using (var child = Process.Start(launch))
                {
                    child.WaitForExit();
                    if (test || child.ExitCode == 0) return child.ExitCode;
                }
            }
        }
        catch (Exception) { /* Keep diagnostic paths and local data out of dialogs. */ }
        if (test) return 1;
        if (File.Exists(html) && MessageBox.Show(
            "The desktop helper could not start. Check that Microsoft Edge or Google Chrome is installed. Open the offline version in your default browser?",
            "ITRSnap", MessageBoxButtons.YesNo, MessageBoxIcon.Warning) == DialogResult.Yes)
        {
            try
            {
                Process.Start(new ProcessStartInfo(html) { UseShellExecute = true });
                return 0;
            }
            catch (Exception) { MessageBox.Show("Could not open the offline app. Try reinstalling ITRSnap.", "ITRSnap"); }
        }
        else if (!File.Exists(html))
            MessageBox.Show("The workspace is missing. Reinstall ITRSnap from the official release.", "ITRSnap");
        return 1;
    }
}
