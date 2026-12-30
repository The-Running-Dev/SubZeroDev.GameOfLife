# Answers the native save or open dialog a process is showing: types a path and accepts, or cancels.
# Exit code 0: answered and the dialog closed. 2: no dialog in time, or it would not close.
param(
    [Parameter(Mandatory)][uint32]$ProcessId,
    [Parameter(Mandatory)][ValidateSet('Accept', 'Cancel')][string]$Answer,
    [string]$Path,
    [string]$Screenshot,
    [int]$WaitSeconds = 30
)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes, System.Windows.Forms, System.Drawing
Add-Type @'
using System;
using System.Runtime.InteropServices;
using System.Text;

public static class FileDialogs {
    delegate bool EachWindow(IntPtr window, IntPtr extra);
    [DllImport("user32.dll")] static extern bool EnumWindows(EachWindow each, IntPtr extra);
    [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr window, out uint processId);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetClassName(IntPtr window, StringBuilder name, int length);
    [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr window);
    [DllImport("user32.dll")] public static extern IntPtr GetDlgItem(IntPtr dialog, int id);
    [DllImport("user32.dll")] public static extern bool PostMessage(IntPtr window, uint message, IntPtr wParam, IntPtr lParam);

    public static IntPtr Find(uint processId) {
        IntPtr found = IntPtr.Zero;
        EnumWindows((window, extra) => {
            uint owner;
            GetWindowThreadProcessId(window, out owner);
            var kind = new StringBuilder(32);
            GetClassName(window, kind, kind.Capacity);
            if (owner != processId || kind.ToString() != "#32770" || !IsWindowVisible(window)) return true;
            found = window;
            return false;
        }, IntPtr.Zero);
        return found;
    }
}
'@

# The file name box: 1001 in the save dialog, 1148 in the open dialog.
function Find-NameBox([IntPtr]$dialog) {
    $root = [System.Windows.Automation.AutomationElement]::FromHandle($dialog)
    $edit = New-Object System.Windows.Automation.PropertyCondition(
        [System.Windows.Automation.AutomationElement]::ControlTypeProperty, [System.Windows.Automation.ControlType]::Edit)
    $root.FindAll([System.Windows.Automation.TreeScope]::Descendants, $edit) |
        Where-Object { $_.Current.AutomationId -in '1001', '1148' } | Select-Object -First 1
}

$until = (Get-Date).AddSeconds($WaitSeconds)
$box = $null
do {
    $dialog = [FileDialogs]::Find($ProcessId)
    # The window shows before its controls are built.
    if ($dialog -ne [IntPtr]::Zero) { $box = Find-NameBox $dialog }
    if ($box) { break }
    Start-Sleep -Milliseconds 200
} while ((Get-Date) -lt $until)
if (-not $box) { Write-Output 'No file dialog appeared.'; exit 2 }

if ($Answer -eq 'Accept') {
    $value = $box.GetCurrentPattern([System.Windows.Automation.ValuePattern]::Pattern)
    $value.SetValue($Path)
    if ($value.Current.Value -ne $Path) { Write-Output "The file name box holds '$($value.Current.Value)'."; exit 2 }
}
if ($Screenshot) {
    $screen = [System.Windows.Forms.Screen]::PrimaryScreen.Bounds
    $image = New-Object System.Drawing.Bitmap($screen.Width, $screen.Height)
    [System.Drawing.Graphics]::FromImage($image).CopyFromScreen($screen.Location, [System.Drawing.Point]::Empty, $screen.Size)
    $image.Save($Screenshot, [System.Drawing.Imaging.ImageFormat]::Png)
}

# IDOK and IDCANCEL, sent as the button's own click.
$id = if ($Answer -eq 'Accept') { 1 } else { 2 }
[void][FileDialogs]::PostMessage($dialog, 0x0111, [IntPtr]$id, [FileDialogs]::GetDlgItem($dialog, $id))
do {
    if ([FileDialogs]::Find($ProcessId) -eq [IntPtr]::Zero) { exit 0 }
    Start-Sleep -Milliseconds 200
} while ((Get-Date) -lt $until)
Write-Output 'The dialog did not close.'
exit 2
