using System;

using Tizen.Multimedia;
using Tizen.System;

namespace CineSphere.Direct.Host;

// TV-wide volume and power live on the platform, outside the hosted web app.
// Media volume is preferred; some models expose the main volume as the system
// stream instead. Mute is emulated with the last audible level because the
// platform volume API has no separate mute state.
public sealed class TizenDeviceControls : IDeviceControls
{
    private readonly object gate = new();
    private int lastAudible = -1;
    private bool muted;

    public bool PowerAvailable => true;

    public DeviceVolume? Volume()
    {
        lock (gate)
        {
            try
            {
                var audio = AudioManager.VolumeController;
                var (type, max) = Target(audio);
                int level = Math.Max(0, Math.Min(max, audio.Level[type]));
                if (level > 0) muted = false;
                else if (lastAudible > 0) muted = true;
                return new DeviceVolume(level, max, muted || level == 0);
            }
            catch
            {
                return null;
            }
        }
    }

    public void AdjustVolume(string action)
    {
        lock (gate)
        {
            AudioVolume audio;
            AudioVolumeType type;
            int max;
            try
            {
                audio = AudioManager.VolumeController;
                (type, max) = Target(audio);
            }
            catch (Exception ex)
            {
                throw new DeviceControlException("Volume control is not available on this TV: " + ex.GetType().Name);
            }

            int level;
            try
            {
                level = Math.Max(0, Math.Min(max, audio.Level[type]));
            }
            catch (Exception ex)
            {
                throw new DeviceControlException("Reading the TV volume failed: " + ex.GetType().Name);
            }

            if (action == "mute")
            {
                if (level == 0 || muted)
                {
                    Set(audio, type, Math.Max(1, lastAudible), max);
                    muted = false;
                }
                else
                {
                    lastAudible = level;
                    Set(audio, type, 0, max);
                    muted = true;
                }
                return;
            }

            if (level == 0 || muted)
            {
                level = Math.Max(1, lastAudible);
                muted = false;
            }
            int next = action == "up" ? Math.Min(max, level + 1) : Math.Max(0, level - 1);
            try
            {
                Set(audio, type, next, max);
            }
            catch (Exception ex)
            {
                throw new DeviceControlException("Changing the TV volume failed: " + ex.GetType().Name);
            }
            if (next > 0) lastAudible = next;
            muted = next == 0;
        }
    }

    public void PowerOff()
    {
        try
        {
            Power.PowerOff();
        }
        catch (Exception ex)
        {
            throw new DeviceControlException("Power off is not available on this TV: " + ex.GetType().Name);
        }
    }

    private static (AudioVolumeType Type, int Max) Target(AudioVolume audio)
    {
        int media = audio.MaxLevel[AudioVolumeType.Media];
        if (media > 0) return (AudioVolumeType.Media, media);
        int system = audio.MaxLevel[AudioVolumeType.System];
        if (system > 0) return (AudioVolumeType.System, system);
        throw new DeviceControlException("This TV exposes no adjustable media volume.");
    }

    private static void Set(AudioVolume audio, AudioVolumeType type, int level, int max) =>
        audio.Level[type] = Math.Max(0, Math.Min(max, level));
}
