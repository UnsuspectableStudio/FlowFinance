using System;
using System.Diagnostics;
using System.IO;
using System.Net.Sockets;
using System.Threading;

class FlowLedgerLauncher
{
    static bool IsPortOpen(string host, int port)
    {
        try
        {
            using (var client = new TcpClient())
            {
                var result = client.BeginConnect(host, port, null, null);
                var success = result.AsyncWaitHandle.WaitOne(TimeSpan.FromMilliseconds(250));
                if (!success) return false;
                client.EndConnect(result);
                return true;
            }
        }
        catch { return false; }
    }

    static void Main()
    {
        string appDir = AppDomain.CurrentDomain.BaseDirectory;
        if (!File.Exists(Path.Combine(appDir, "server", "index.cjs")) && !File.Exists(Path.Combine(appDir, "server", "index.js")))
        {
            appDir = Directory.GetCurrentDirectory();
        }

        string serverEntry = File.Exists(Path.Combine(appDir, "server", "index.cjs"))
            ? "server/index.cjs"
            : "server/index.js";

        if (!IsPortOpen("127.0.0.1", 3001))
        {
            string localNode = Path.Combine(appDir, "runtime", "node.exe");
            string nodeExe = File.Exists(localNode) ? localNode : "node";
            var psi = new ProcessStartInfo
            {
                FileName = nodeExe,
                Arguments = serverEntry,
                WorkingDirectory = appDir,
                UseShellExecute = false,
                CreateNoWindow = true,
                WindowStyle = ProcessWindowStyle.Hidden
            };
            Process.Start(psi);

            for (int i = 0; i < 30; i++)
            {
                if (IsPortOpen("127.0.0.1", 3001)) break;
                Thread.Sleep(250);
            }
        }

        string url = "http://localhost:3001";
        string[] appBrowsers = new[]
        {
            @"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
            @"C:\Program Files\Microsoft\Edge\Application\msedge.exe",
            @"C:\Program Files\Google\Chrome\Application\chrome.exe",
            @"C:\Program Files (x86)\Google\Chrome\Application\chrome.exe"
        };

        foreach (var browser in appBrowsers)
        {
            if (File.Exists(browser))
            {
                Process.Start(browser, "--app=" + url);
                return;
            }
        }

        Process.Start(new ProcessStartInfo(url) { UseShellExecute = true });
    }
}
