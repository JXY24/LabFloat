param(
  [Parameter(Mandatory=$true)][string]$Action,
  [int]$X1 = 0,
  [int]$Y1 = 0,
  [int]$X2 = 0,
  [int]$Y2 = 0,
  [int]$Steps = 12,
  [int]$StepDelayMs = 25,
  [int]$HoldMs = 60
)
Add-Type @"
using System;
using System.Text;
using System.Runtime.InteropServices;
public static class LabFloatNativeMouse {
  [StructLayout(LayoutKind.Sequential)] public struct POINT { public int X; public int Y; }
  [DllImport("user32.dll")] public static extern bool SetCursorPos(int X, int Y);
  [DllImport("user32.dll")] public static extern bool GetCursorPos(out POINT p);
  [DllImport("user32.dll")] public static extern void mouse_event(uint dwFlags, uint dx, uint dy, uint dwData, UIntPtr dwExtraInfo);
  [DllImport("user32.dll")] public static extern int GetSystemMetrics(int nIndex);
  [DllImport("user32.dll")] public static extern IntPtr WindowFromPoint(POINT p);
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern int GetWindowText(IntPtr hWnd, StringBuilder sb, int max);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern int GetClassName(IntPtr hWnd, StringBuilder sb, int max);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint pid);
  [DllImport("user32.dll")] public static extern void keybd_event(byte bVk, byte bScan, uint dwFlags, UIntPtr dwExtraInfo);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern IntPtr FindWindow(string cls, string title);
  [DllImport("user32.dll")] public static extern bool PostMessage(IntPtr hWnd, uint msg, IntPtr wParam, IntPtr lParam);
  [StructLayout(LayoutKind.Sequential)] public struct RECT { public int Left; public int Top; public int Right; public int Bottom; }
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr hWnd, out RECT r);
  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern IntPtr GetWindow(IntPtr hWnd, uint cmd);
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr hWnd, int cmd);
  [DllImport("user32.dll")] public static extern bool ReleaseCapture();
  public static string RectOf(IntPtr h) {
    RECT r; GetWindowRect(h, out r);
    return "rect=" + r.Left + "," + r.Top + "," + r.Right + "," + r.Bottom + " visible=" + IsWindowVisible(h) + " owner=" + GetWindow(h, 4);
  }
  public static string Describe(IntPtr h) {
    StringBuilder t = new StringBuilder(256); GetWindowText(h, t, 256);
    StringBuilder c = new StringBuilder(256); GetClassName(h, c, 256);
    uint pid = 0; GetWindowThreadProcessId(h, out pid);
    return "title=[" + t.ToString() + "] class=[" + c.ToString() + "] pid=" + pid;
  }
}
"@
function Move-To([int]$x, [int]$y) {
  [void][LabFloatNativeMouse]::SetCursorPos($x, $y)
  Start-Sleep -Milliseconds $StepDelayMs
}
function Mouse-Down { [LabFloatNativeMouse]::mouse_event(0x0002, 0, 0, 0, [UIntPtr]::Zero) }
function Mouse-Up { [LabFloatNativeMouse]::mouse_event(0x0004, 0, 0, 0, [UIntPtr]::Zero) }

switch ($Action) {
  'click' {
    Move-To $X1 $Y1
    Start-Sleep -Milliseconds 40
    Mouse-Down
    Start-Sleep -Milliseconds $HoldMs
    Mouse-Up
  }
  'move' {
    Move-To $X1 $Y1
  }
  'rawclick' {
    # Inject a click without SetCursorPos; delivered to whatever window currently holds mouse capture.
    [LabFloatNativeMouse]::mouse_event(0x0002, 0, 0, 0, [UIntPtr]::Zero)
    Start-Sleep -Milliseconds 80
    [LabFloatNativeMouse]::mouse_event(0x0004, 0, 0, 0, [UIntPtr]::Zero)
  }
  'rawmove' {
    # Absolute mouse_event move: works even when SetCursorPos is refused due to another window's capture.
    $sw = [LabFloatNativeMouse]::GetSystemMetrics(0)
    $sh = [LabFloatNativeMouse]::GetSystemMetrics(1)
    $ax = [int](($X1 + 1) * 65535 / ($sw - 1))
    $ay = [int](($Y1 + 1) * 65535 / ($sh - 1))
    [LabFloatNativeMouse]::mouse_event(0x0001 -bor 0x8000, $ax, $ay, 0, [UIntPtr]::Zero)
  }
  'cursor' {
    $p = New-Object LabFloatNativeMouse+POINT
    [void][LabFloatNativeMouse]::GetCursorPos([ref]$p)
    Write-Output "$($p.X),$($p.Y)"
  }
  'where' {
    $p = New-Object LabFloatNativeMouse+POINT
    [void][LabFloatNativeMouse]::GetCursorPos([ref]$p)
    $target = [LabFloatNativeMouse]::WindowFromPoint($p)
    $fg = [LabFloatNativeMouse]::GetForegroundWindow()
    Write-Output "cursor=$($p.X),$($p.Y)"
    Write-Output "atPoint $([LabFloatNativeMouse]::Describe($target))"
    Write-Output "foreground $([LabFloatNativeMouse]::Describe($fg))"
  }
  'drag' {
    Move-To $X1 $Y1
    Start-Sleep -Milliseconds 60
    Mouse-Down
    Start-Sleep -Milliseconds $HoldMs
    for ($i = 1; $i -le $Steps; $i++) {
      $x = [int]($X1 + ($X2 - $X1) * $i / $Steps)
      $y = [int]($Y1 + ($Y2 - $Y1) * $i / $Steps)
      [void][LabFloatNativeMouse]::SetCursorPos($x, $y)
      Start-Sleep -Milliseconds $StepDelayMs
    }
    Start-Sleep -Milliseconds 80
    Mouse-Up
  }
  'closepopup' {
    $h = [LabFloatNativeMouse]::FindWindow($null, 'TrayRocketView')
    if ($h -eq [IntPtr]::Zero) { Write-Output 'popup_not_found' } else {
      [void][LabFloatNativeMouse]::PostMessage($h, 0x0010, [IntPtr]::Zero, [IntPtr]::Zero)
      Write-Output "posted_wm_close=$h"
    }
  }
  'key' {
    $vk = [byte]($X1 % 256)
    [LabFloatNativeMouse]::keybd_event($vk, 0, 0, [UIntPtr]::Zero)
    Start-Sleep -Milliseconds 70
    [LabFloatNativeMouse]::keybd_event($vk, 0, 2, [UIntPtr]::Zero)
  }
  'ctrlw' {
    [LabFloatNativeMouse]::keybd_event(0x11, 0, 0, [UIntPtr]::Zero)
    Start-Sleep -Milliseconds 60
    [LabFloatNativeMouse]::keybd_event(0x57, 0, 0, [UIntPtr]::Zero)
    Start-Sleep -Milliseconds 60
    [LabFloatNativeMouse]::keybd_event(0x57, 0, 2, [UIntPtr]::Zero)
    Start-Sleep -Milliseconds 40
    [LabFloatNativeMouse]::keybd_event(0x11, 0, 2, [UIntPtr]::Zero)
  }
  'altf4' {
    [LabFloatNativeMouse]::keybd_event(0x12, 0, 0, [UIntPtr]::Zero)
    Start-Sleep -Milliseconds 60
    [LabFloatNativeMouse]::keybd_event(0x73, 0, 0, [UIntPtr]::Zero)
    Start-Sleep -Milliseconds 60
    [LabFloatNativeMouse]::keybd_event(0x73, 0, 2, [UIntPtr]::Zero)
    Start-Sleep -Milliseconds 40
    [LabFloatNativeMouse]::keybd_event(0x12, 0, 2, [UIntPtr]::Zero)
  }
  'releasefg' {
    $h = [LabFloatNativeMouse]::GetForegroundWindow()
    Write-Output "fg $([LabFloatNativeMouse]::Describe($h)) $([LabFloatNativeMouse]::RectOf($h))"
    [void][LabFloatNativeMouse]::PostMessage($h, 0x001F, [IntPtr]::Zero, [IntPtr]::Zero)
    Start-Sleep -Milliseconds 200
    [void][LabFloatNativeMouse]::ShowWindow($h, 0)
    Start-Sleep -Milliseconds 200
    $p = [LabFloatNativeMouse]::WindowFromPoint((New-Object LabFloatNativeMouse+POINT -Property @{X=600;Y=450}))
    Write-Output "done atPoint600,450: $([LabFloatNativeMouse]::Describe($p))"
  }
  'fgrect' {
    $h = [LabFloatNativeMouse]::GetForegroundWindow()
    Write-Output "fg $([LabFloatNativeMouse]::Describe($h)) $([LabFloatNativeMouse]::RectOf($h))"
  }
  'closefg' {
    $h = [LabFloatNativeMouse]::GetForegroundWindow()
    Write-Output "fg $([LabFloatNativeMouse]::Describe($h))"
    [void][LabFloatNativeMouse]::PostMessage($h, 0x0010, [IntPtr]::Zero, [IntPtr]::Zero)
  }
  'esc' {
    [LabFloatNativeMouse]::keybd_event(0x1B, 0, 0, [UIntPtr]::Zero)
    Start-Sleep -Milliseconds 50
    [LabFloatNativeMouse]::keybd_event(0x1B, 0, 2, [UIntPtr]::Zero)
  }
  'probe' {
    $ok = [LabFloatNativeMouse]::SetCursorPos($X1, $Y1)
    Start-Sleep -Milliseconds 120
    $p = New-Object LabFloatNativeMouse+POINT
    [void][LabFloatNativeMouse]::GetCursorPos([ref]$p)
    Write-Output "set=$ok cursor=$($p.X),$($p.Y)"
  }
  'screen' {
    $w = [LabFloatNativeMouse]::GetSystemMetrics(0)
    $h = [LabFloatNativeMouse]::GetSystemMetrics(1)
    Write-Output "$w x $h"
  }
  default { throw "Unknown action: $Action" }
}
