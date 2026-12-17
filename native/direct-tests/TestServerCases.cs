using System.Net;
using System.Net.Sockets;
using CineSphere.Direct;

internal static class TestServerCases
{
    internal static async Task Run(Action<bool, string> check)
    {
        using var occupied = new DirectFixture(clientTimeout: TimeSpan.FromSeconds(3));
        using var socket = new Socket(AddressFamily.InterNetwork, SocketType.Stream, ProtocolType.Tcp);
        socket.Bind(new IPEndPoint(IPAddress.Any, 0));
        socket.Listen(1);
        var socketPort = ((IPEndPoint)socket.LocalEndPoint!).Port;
        var attempts = 0;
        var started = TestServer.Start(
            port => new RemoteServer(occupied.AppDirectory, occupied.PhoneDirectory, port, "127.0.0.1"),
            () => ++attempts switch { 1 => socketPort, 2 => occupied.Port, _ => TestServer.CandidatePort() });
        using var server = started.Server;
        check(attempts >= 3 && started.Port != occupied.Port && started.Port != socketPort, "fixture retries socket and HTTP prefix collisions");
        check(socket.IsBound, "fixture retry leaves the occupied socket intact");
        using var client = new HttpClient { BaseAddress = new Uri($"http://127.0.0.1:{started.Port}"), Timeout = TimeSpan.FromSeconds(3) };
        check((await client.GetAsync("/")).IsSuccessStatusCode, "fixture retry serves HTTP on the selected port");
        check((await occupied.Client.GetAsync("/")).IsSuccessStatusCode, "fixture retry leaves the existing listener intact");

        attempts = 0;
        var failed = false;
        try
        {
            var unexpected = TestServer.Start(
                port => new RemoteServer(occupied.AppDirectory, occupied.PhoneDirectory, port),
                () => { attempts++; return occupied.Port; });
            unexpected.Server.Dispose();
        }
        catch (HttpListenerException)
        {
            failed = true;
        }
        check(failed && attempts == 8, "fixture bind retries are bounded and preserve the bind error");
    }
}
