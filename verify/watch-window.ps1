# Samples Windows while verify.js runs: time, ms since the last keyboard or mouse input, foreground program.
# Records program names only, never window titles or what was typed.
param([string]$Out, [int]$Parent)
Add-Type @'
using System;
using System.Runtime.InteropServices;
public static class Watch {
  [StructLayout(LayoutKind.Sequential)] public struct LASTINPUTINFO { public uint cbSize; public uint dwTime; }
  [DllImport("user32.dll")] public static extern bool GetLastInputInfo(ref LASTINPUTINFO info);
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr window, out uint id);
  public static uint IdleMs() { LASTINPUTINFO i = new LASTINPUTINFO(); i.cbSize = 8; GetLastInputInfo(ref i); return unchecked((uint)Environment.TickCount - i.dwTime); }
}
'@
while (Get-Process -Id $Parent -ErrorAction SilentlyContinue) {
  $id = [uint32]0
  [void][Watch]::GetWindowThreadProcessId([Watch]::GetForegroundWindow(), [ref]$id)
  $name = (Get-Process -Id $id -ErrorAction SilentlyContinue).ProcessName
  "{0}`t{1}`t{2}" -f [DateTime]::UtcNow.ToString("o"), [Watch]::IdleMs(), $name | Add-Content -Path $Out
  Start-Sleep -Milliseconds 200
}
