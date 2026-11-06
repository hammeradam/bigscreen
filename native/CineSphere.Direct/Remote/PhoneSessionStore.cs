using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;

namespace CineSphere.Direct.Remote;

public sealed record PhoneSessionRecord(string Id, string Token, string Name, long LastUsed);

public interface IPhoneSessionStore
{
    IReadOnlyList<PhoneSessionRecord> Load();
    void Save(IReadOnlyList<PhoneSessionRecord> records);
    void Clear();
}

// At most a handful of remembered pairings in app-private data. Writes are
// atomic and bounded; any read or write failure degrades to unremembered
// sessions. The single-phone file from earlier builds is migrated once.
public sealed class JsonPhoneSessionStore : IPhoneSessionStore
{
    private const int Limit = 8192;
    private const int MaxRecords = 8;
    private const long MaxUnixMilliseconds = 253_402_300_799_999;
    private readonly string path, legacyPath;

    public JsonPhoneSessionStore(string directory)
    {
        path = Path.Combine(directory, "phone-sessions.json");
        legacyPath = Path.Combine(directory, "phone-session.json");
    }

    public IReadOnlyList<PhoneSessionRecord> Load()
    {
        try
        {
            var records = File.Exists(path) ? Read(path) : MigrateLegacy();
            return Valid(records);
        }
        catch { return Array.Empty<PhoneSessionRecord>(); }
    }

    public void Save(IReadOnlyList<PhoneSessionRecord> records)
    {
        Write(records.Take(MaxRecords).ToArray());
    }

    public void Clear()
    {
        Delete(path);
        Delete(legacyPath);
    }

    private static IReadOnlyList<PhoneSessionRecord>? Read(string file)
    {
        if (new FileInfo(file).Length > Limit)
            return null;
        return JsonSerializer.Deserialize<PhoneSessionRecord[]>(File.ReadAllText(file));
    }

    private IReadOnlyList<PhoneSessionRecord>? MigrateLegacy()
    {
        if (!File.Exists(legacyPath) || new FileInfo(legacyPath).Length > Limit)
            return null;
        var legacy = JsonSerializer.Deserialize<PhoneSessionRecord>(File.ReadAllText(legacyPath));
        if (legacy == null)
            return null;
        // The legacy file carried no id, and the token must never become the id
        // shown on the TV. Derive a stable, non-secret label from the token.
        string id = Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(legacy.Token)))[..16].ToLowerInvariant();
        var migrated = new[] { legacy with { Id = id } };
        if (Write(migrated))
            Delete(legacyPath);
        return migrated;
    }

    private static IReadOnlyList<PhoneSessionRecord> Valid(IReadOnlyList<PhoneSessionRecord>? records)
    {
        if (records == null)
            return Array.Empty<PhoneSessionRecord>();
        var result = new List<PhoneSessionRecord>();
        var ids = new HashSet<string>(StringComparer.Ordinal);
        foreach (var record in records)
        {
            if (result.Count >= MaxRecords)
                break;
            if (string.IsNullOrEmpty(record.Id) || record.Id.Length > 64
                || string.IsNullOrEmpty(record.Token) || record.Token.Length > 128
                || string.IsNullOrEmpty(record.Name) || record.Name.Length > 80
                || record.LastUsed is < 0 or > MaxUnixMilliseconds
                || !ids.Add(record.Id))
                continue;
            result.Add(record);
        }
        return result;
    }

    private bool Write(PhoneSessionRecord[] records)
    {
        try
        {
            string json = JsonSerializer.Serialize(records);
            if (json.Length > Limit)
                return false;
            string? directory = Path.GetDirectoryName(path);
            if (directory != null)
                Directory.CreateDirectory(directory);
            File.WriteAllText(path + ".tmp", json);
            File.Move(path + ".tmp", path, true);
            return true;
        }
        catch { return false; }
    }

    private static void Delete(string file)
    {
        try
        {
            if (File.Exists(file))
                File.Delete(file);
        }
        catch { }
    }
}
