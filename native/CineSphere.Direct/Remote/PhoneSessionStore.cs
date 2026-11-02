using System;
using System.IO;
using System.Text.Json;

namespace CineSphere.Direct.Remote;

public sealed record PhoneSessionRecord(string Token, string Name, long LastUsed);

public interface IPhoneSessionStore
{
    PhoneSessionRecord? Load();
    void Save(PhoneSessionRecord record);
    void Clear();
}

// One remembered pairing in app-private data. Writes are atomic and bounded;
// any read or write failure degrades to an unremembered session.
public sealed class JsonPhoneSessionStore : IPhoneSessionStore
{
    private const int Limit = 4096;
    private readonly string path;

    public JsonPhoneSessionStore(string directory)
    {
        path = Path.Combine(directory, "phone-session.json");
    }

    public PhoneSessionRecord? Load()
    {
        try
        {
            if (!File.Exists(path) || new FileInfo(path).Length > Limit)
                return null;
            var record = JsonSerializer.Deserialize<PhoneSessionRecord>(File.ReadAllText(path));
            if (record == null || record.Token.Length is < 1 or > 128 || record.Name.Length > 80 || record.LastUsed is < 0 or > 253_402_300_799_999)
                return null;
            return record;
        }
        catch { return null; }
    }

    public void Save(PhoneSessionRecord record)
    {
        try
        {
            string json = JsonSerializer.Serialize(record);
            if (json.Length > Limit)
                return;
            string? directory = Path.GetDirectoryName(path);
            if (directory != null)
                Directory.CreateDirectory(directory);
            File.WriteAllText(path + ".tmp", json);
            File.Move(path + ".tmp", path, true);
        }
        catch { }
    }

    public void Clear()
    {
        try
        {
            if (File.Exists(path))
                File.Delete(path);
        }
        catch { }
    }
}
