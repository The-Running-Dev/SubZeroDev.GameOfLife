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
Add-Type -AssemblyName System.Windows.Forms, System.Drawing
Add-Type @'
using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using System.Text;

public static class FileDialogs {
    delegate bool EachWindow(IntPtr window, IntPtr extra);
    [DllImport("user32.dll")] static extern bool EnumWindows(EachWindow each, IntPtr extra);
    [DllImport("user32.dll")] static extern bool EnumChildWindows(IntPtr parent, EachWindow each, IntPtr extra);
    [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr window, out uint processId);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetClassName(IntPtr window, StringBuilder name, int length);
    [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr window);
    [DllImport("user32.dll")] static extern int GetDlgCtrlID(IntPtr window);
    [DllImport("user32.dll")] static extern IntPtr GetParent(IntPtr window);
    [DllImport("user32.dll")] public static extern IntPtr GetDlgItem(IntPtr dialog, int id);
    [DllImport("user32.dll")] public static extern bool PostMessage(IntPtr window, uint message, IntPtr wParam, IntPtr lParam);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern IntPtr SendMessage(IntPtr window, uint message, IntPtr wParam, IntPtr lParam);
    [DllImport("user32.dll", CharSet = CharSet.Unicode, EntryPoint = "SendMessage")] static extern IntPtr ReadMessage(IntPtr window, uint message, IntPtr wParam, StringBuilder lParam);

    static string Class(IntPtr window) {
        var name = new StringBuilder(128);
        GetClassName(window, name, name.Capacity);
        return name.ToString();
    }

    static List<IntPtr> Tops(uint processId) {
        var found = new List<IntPtr>();
        EnumWindows((window, extra) => {
            uint owner;
            GetWindowThreadProcessId(window, out owner);
            if (owner == processId) found.Add(window);
            return true;
        }, IntPtr.Zero);
        return found;
    }

    static List<IntPtr> Children(IntPtr window) {
        var found = new List<IntPtr>();
        EnumChildWindows(window, (child, extra) => { found.Add(child); return true; }, IntPtr.Zero);
        return found;
    }

    // The visible dialog with both of a file dialog's buttons.
    public static IntPtr Find(uint processId) {
        foreach (var window in Tops(processId))
            if (IsWindowVisible(window) && Class(window) == "#32770" && GetDlgItem(window, 2) != IntPtr.Zero) return window;
        return IntPtr.Zero;
    }

    // The file name box: an edit inside a combo box, 1001 in the save dialog and 1148 in the open one.
    public static IntPtr NameBox(IntPtr dialog) {
        IntPtr inCombo = IntPtr.Zero;
        foreach (var child in Children(dialog)) {
            if (Class(child) != "Edit" || !IsWindowVisible(child)) continue;
            int id = GetDlgCtrlID(child);
            if (id == 1001 || id == 1148) return child;
            if (inCombo == IntPtr.Zero && Class(GetParent(child)) == "ComboBox") inCombo = child;
        }
        return inCombo;
    }

    // Typed a character at a time over the selected name: the save dialog keeps its own copy of the
    // name from what is typed, and saved under the suggested one when the text was only set.
    public static string Type(IntPtr box, string text) {
        SendMessage(box, 0x00B1, IntPtr.Zero, new IntPtr(-1));
        foreach (var character in text) SendMessage(box, 0x0102, new IntPtr(character), IntPtr.Zero);
        var read = new StringBuilder(1024);
        ReadMessage(box, 0x000D, (IntPtr)read.Capacity, read);
        return read.ToString();
    }

    // For a failure: every window the process has, and what is inside its dialogs.
    public static string Describe(uint processId) {
        var text = new StringBuilder();
        foreach (var window in Tops(processId)) {
            text.AppendLine(Class(window) + (IsWindowVisible(window) ? " visible" : " hidden"));
            if (Class(window) != "#32770") continue;
            foreach (var child in Children(window))
                text.AppendLine("  " + Class(child) + " " + GetDlgCtrlID(child) + (IsWindowVisible(child) ? "" : " hidden"));
        }
        return text.ToString();
    }
}
'@

function Save-Screen([string]$file) {
    $screen = [System.Windows.Forms.Screen]::PrimaryScreen.Bounds
    $image = New-Object System.Drawing.Bitmap($screen.Width, $screen.Height)
    [System.Drawing.Graphics]::FromImage($image).CopyFromScreen($screen.Location, [System.Drawing.Point]::Empty, $screen.Size)
    $image.Save($file, [System.Drawing.Imaging.ImageFormat]::Png)
}

function Stop-Failing([string]$why) {
    Write-Output $why
    Write-Output ([FileDialogs]::Describe($ProcessId))
    exit 2
}

$until = (Get-Date).AddSeconds($WaitSeconds)
$box = [IntPtr]::Zero
do {
    $dialog = [FileDialogs]::Find($ProcessId)
    # The window shows before its controls are built.
    if ($dialog -ne [IntPtr]::Zero) {
        if ($Answer -eq 'Cancel') { break }
        $box = [FileDialogs]::NameBox($dialog)
        if ($box -ne [IntPtr]::Zero) { break }
    }
    Start-Sleep -Milliseconds 200
} while ((Get-Date) -lt $until)
if ($dialog -eq [IntPtr]::Zero) { Stop-Failing 'No file dialog appeared.' }
# Let it finish opening: a command sent while it is still being built is dropped.
Start-Sleep -Milliseconds 1000

if ($Answer -eq 'Accept') {
    if ($box -eq [IntPtr]::Zero) { Stop-Failing 'The dialog has no file name box.' }
    $held = [FileDialogs]::Type($box, $Path)
    if ($held -ne $Path) { Stop-Failing "The file name box holds '$held'." }
}
if ($Screenshot) { Save-Screen $Screenshot }

# IDOK and IDCANCEL, sent as the button's own click.
$id = if ($Answer -eq 'Accept') { 1 } else { 2 }
[void][FileDialogs]::PostMessage($dialog, 0x0111, [IntPtr]$id, [FileDialogs]::GetDlgItem($dialog, $id))
do {
    if ([FileDialogs]::Find($ProcessId) -eq [IntPtr]::Zero) { exit 0 }
    Start-Sleep -Milliseconds 200
} while ((Get-Date) -lt $until)
Stop-Failing 'The dialog did not close.'
