# The developer tools check. Seeing no tools window shows something only if the keys reached the game.

# $Reaches says whether a key sent now arrives in the game window, $Send sends F12 and Ctrl+Shift+I, and
# $Titles lists the titles of the windows then open. A tools window is a failure. Anything that leaves the
# delivery unshown is 'unverified', never a pass.
function Test-DevToolsClosed([scriptblock]$Reaches, [scriptblock]$Send, [scriptblock]$Titles) {
    $unshown = $null
    try {
        if (& $Reaches) { & $Send }
        else { $unshown = 'no key could be shown to reach the game window' }
    }
    catch { $unshown = "the keys could not be sent: $($_.Exception.Message)" }
    if (@(& $Titles) -like '*DevTools*') { throw 'A developer tools window opened.' }
    if ($unshown) { return [pscustomobject]@{ Passed = $false; Detail = "unverified: $unshown" } }
    [pscustomobject]@{ Passed = $true; Detail = 'F12 and Ctrl+Shift+I delivered to the game, no tools window' }
}
