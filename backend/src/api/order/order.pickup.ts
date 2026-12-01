export const PICKUP_UNDO_WINDOW_MS = 60_000;

/**
 * Whether a pickup marked at `pickedUpAt` can still be undone. Measured from
 * pickedUpAt rather than updatedAt so that other edits to the order (such as
 * changing its referrer) don't reopen the window. Orders picked up before
 * pickedUpAt existed have no timestamp and are never undoable.
 */
export const isWithinPickupUndoWindow = (
  pickedUpAt: Date | null,
  nowMs: number = Date.now(),
) =>
  pickedUpAt !== null &&
  nowMs - new Date(pickedUpAt).getTime() <= PICKUP_UNDO_WINDOW_MS;
