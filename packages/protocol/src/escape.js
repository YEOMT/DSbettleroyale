// Server to client only. Older clients fail the release fingerprint.
export const MAX_ESCAPE_PADS=6;
export const validPadClocks=s=>Array.isArray(s?.pads)&&s.pads.length===MAX_ESCAPE_PADS&&s.pads.every(n=>Number.isSafeInteger(n)&&n>=0);
