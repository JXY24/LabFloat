param(
  [int]$Seconds = 120
)
Add-Type @"
using System;
using System.Runtime.InteropServices;
public static class LabFloatKeepAwake {
  [DllImport("kernel32.dll", SetLastError = true)]
  public static extern uint SetThreadExecutionState(uint esFlags);
}
"@
# ES_CONTINUOUS | ES_SYSTEM_REQUIRED | ES_DISPLAY_REQUIRED
[void][LabFloatKeepAwake]::SetThreadExecutionState(0x80000003)
$deadline = (Get-Date).AddSeconds($Seconds)
while ((Get-Date) -lt $deadline) {
  Start-Sleep -Milliseconds 500
}
[void][LabFloatKeepAwake]::SetThreadExecutionState(0x80000000)
