using FastLane.Host.Core;

// Arguments: save folder, slot id, start file, expected revision. Waits for the start file, then
// writes once. Exit code 0 means this process wrote it, 2 that another writer got there first.
var (root, slot, start, expected) = (args[0], args[1], args[2], args[3]);
var store = new SlotStore(root);
File.WriteAllText(Path.Combine(root, $"ready-{Environment.ProcessId}"), "");
while (!File.Exists(start)) Thread.Sleep(1);
try
{
    store.Write(slot, $"writer-{Environment.ProcessId}", expected);
    return 0;
}
catch (SlotConflictException)
{
    return 2;
}
