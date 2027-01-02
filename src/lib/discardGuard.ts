/** Wraps a dialog's close action so unsaved changes are never dropped by a
 *  stray click, Escape or Cancel. */
export function guardClose(dirty: boolean, close: () => void) {
  return () => {
    if (!dirty || window.confirm("Discard your unsaved changes?")) close()
  }
}
