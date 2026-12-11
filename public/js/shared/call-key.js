export const callKey = current => current?.calledAt
    ? current.callId ?? `${current.id}|${current.calledAt}` : null;
