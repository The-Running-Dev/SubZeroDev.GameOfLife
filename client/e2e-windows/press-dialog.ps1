# Presses a button of the message box a process is showing, as a click on it does.
# Exit code 0: pressed. 2: the process showed no message box in time.
param(
    [Parameter(Mandatory)][uint32]$ProcessId,
    [Parameter(Mandatory)][ValidateSet('Yes', 'No')][string]$Button,
    [int]$WaitSeconds = 10
)

Add-Type @'
using System;
using System.Runtime.InteropServices;
using System.Text;

public static class MessageBoxButtons {
    delegate bool EachWindow(IntPtr window, IntPtr extra);
    [DllImport("user32.dll")] static extern bool EnumWindows(EachWindow each, IntPtr extra);
    [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr window, out uint processId);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetClassName(IntPtr window, StringBuilder name, int length);
    [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr window);
    [DllImport("user32.dll")] static extern IntPtr GetDlgItem(IntPtr dialog, int id);
    [DllImport("user32.dll")] static extern bool PostMessage(IntPtr window, uint message, IntPtr wParam, IntPtr lParam);

    public static bool Press(uint processId, int id) {
        bool pressed = false;
        EnumWindows((window, extra) => {
            uint owner;
            GetWindowThreadProcessId(window, out owner);
            var kind = new StringBuilder(32);
            GetClassName(window, kind, kind.Capacity);
            if (owner != processId || kind.ToString() != "#32770" || !IsWindowVisible(window)) return true;
            IntPtr button = GetDlgItem(window, id);
            if (button == IntPtr.Zero) return true;
            // WM_COMMAND from the button, which is what a click sends the dialog.
            pressed = PostMessage(window, 0x0111, (IntPtr)id, button);
            return false;
        }, IntPtr.Zero);
        return pressed;
    }
}
'@

$id = if ($Button -eq 'Yes') { 6 } else { 7 }
$until = (Get-Date).AddSeconds($WaitSeconds)
do {
    if ([MessageBoxButtons]::Press($ProcessId, $id)) { exit 0 }
    Start-Sleep -Milliseconds 200
} while ((Get-Date) -lt $until)
exit 2
