using FastLane.Host.Core;

// Arguments: save folder, slot id, start file. Waits for the start file, then writes generation 1
// over and over until another writer has moved it on. Exit code 0 means this process wrote it.
var (root, slot, start) = (args[0], args[1], args[2]);
var store = new SlotStore(root);
File.WriteAllText(Path.Combine(root, $"ready-{Environment.ProcessId}"), "");
while (!File.Exists(start)) Thread.Sleep(1);
try
{
    store.Write(slot, $"writer-{Environment.ProcessId}", 1);
    return 0;
}
catch (SlotConflictException)
{
    return 2;
}
