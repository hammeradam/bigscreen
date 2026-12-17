using System.Net;
using System.Net.Sockets;
using CineSphere.Direct;

// HttpListener cannot bind port zero. Ask the OS for a candidate, then retry
// the small release-to-bind race rather than choosing an arbitrary fixed range.
internal static class TestServer
{
    internal static int CandidatePort()
    {
        var listener = new TcpListener(IPAddress.Loopback, 0);
        try
        {
            listener.Start();
            return ((IPEndPoint)listener.LocalEndpoint).Port;
        }
        finally
        {
            listener.Stop();
        }
    }

    internal static (RemoteServer Server, int Port) Start(
        Func<int, RemoteServer> create,
        Func<int>? nextPort = null)
    {
        for (var attempt = 0; ; attempt++)
        {
            var port = (nextPort ?? CandidatePort)();
            var server = create(port);
            try
            {
                server.Start();
                return (server, port);
            }
            catch (Exception error)
            {
                server.Dispose();
                // Address-in-use codes from macOS, Linux and Windows, plus
                // HttpListener's duplicate-prefix registration (400). Other
                // startup failures must retain their original diagnostic.
                if (attempt < 7 && error is HttpListenerException bind &&
                    bind.NativeErrorCode is 48 or 98 or 183 or 400 or 10048)
                    continue;
                throw;
            }
        }
    }
}
