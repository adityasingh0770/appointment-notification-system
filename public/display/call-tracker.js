// A changed screen is not necessarily a new call: completing or skipping the
// latest patient can reveal an earlier appointment that is still Called.
const callKey = current => current?.calledAt ? `${current.id}|${current.calledAt}` : null;

/** Tracks full snapshots and identifies calls that this display has not seen. */
export function createCallTracker() {
    let initialized = false;
    let previousKey = null;
    let knownCalls = new Map();

    return ({ appointments, current }) => {
        const key = callKey(current);
        const changed = key !== previousKey;
        const announce = initialized && key !== null &&
            knownCalls.get(current.id) !== current.calledAt;

        // Remember every patient's call, including those hidden behind current.
        // Rebuild from the snapshot so deleted patients do not accumulate here.
        knownCalls = new Map(appointments
            .filter(a => a.calledAt)
            .map(a => [a.id, a.calledAt]));
        previousKey = key;
        initialized = true;

        // The first snapshot restores the screen silently, including on refresh.
        return { changed, announce };
    };
}
