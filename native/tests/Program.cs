using CineSphere.Cursor;
int checks = 0;
void Check(bool value) { checks++; if (!value) throw new Exception($"Check {checks} failed"); }
foreach (var value in new[] { "https://vidsrc.buzz/embed/movie/693134?autoplay=true", "https://vidsrc.buzz/embed/tv/100088/1/2", "https://www.cinezo.st/watch/movie/1", "https://www.cinezo.st/watch/tv/1/season/2/episode/3" }) Check(CursorPolicy.Allowed(value));
foreach (var value in new[] { "http://vidsrc.buzz/embed/movie/1", "https://vidsrc.buzz.evil.test/embed/movie/1", "https://user:pass@vidsrc.buzz/embed/movie/1", "https://vidsrc.buzz:999/embed/movie/1", "https://vidsrc.buzz/embed/movie/-1", "https://vidsrc.buzz/embed/tv/1/0/1", "https://www.cinezo.st/", "javascript:alert(1)", "file:///etc/passwd", "invalid", "https://vidsrc.buzz/embed/movie/1/extra" }) Check(!CursorPolicy.Allowed(value));
Check(CursorPolicy.Clamp(-100, -100, 1920, 1080, 64) == (10, 74));
Check(CursorPolicy.Clamp(9000, 9000, 1920, 1080, 64) == (1910, 1070));
Check(CursorPolicy.Clamp(960, 540, 1920, 1080, 64) == (960, 540));
Check(CursorPolicy.Clamp(9000, 9000, 3840, 2160, 64) == (3830, 2150));
Check(CursorPolicy.OwnsKey("Left"));
Check(CursorPolicy.OwnsKey("XF86Back"));
Check(!CursorPolicy.OwnsKey("XF86Home"));
Check(!CursorPolicy.OwnsKey("XF86Exit"));
var latch = new PressLatch();
Check(latch.Accept(true));
Check(!latch.Accept(true));
Check(!latch.Accept(true));
Check(!latch.Accept(false));
Check(latch.Accept(true));
latch.Reset();
Check(latch.Accept(true));


foreach (var host in new[] { "vidlink.pro" }) {
    var prefix = "";
    Check(CursorPolicy.Allowed($"https://{host}{prefix}/movie/693134"));
    Check(CursorPolicy.Allowed($"https://{host}{prefix}/tv/1399/1/2?startAt=60"));
    foreach (var value in new[] { $"http://{host}{prefix}/movie/1", $"https://{host}.evil.test{prefix}/movie/1", $"https://user@{host}{prefix}/movie/1", $"https://{host}:999{prefix}/movie/1", $"https://{host}{prefix}/tv/1/0/1", $"https://{host}{prefix}/movie/1/extra" }) Check(!CursorPolicy.Allowed(value));
}

Console.WriteLine($"{checks} native policy/bounds checks passed.");
