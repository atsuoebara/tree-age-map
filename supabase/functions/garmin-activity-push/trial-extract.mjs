// Narrow, non-blocking candidate extractor for the Rings Now Activity Details trial.
// Garmin sample values stay in their published units; absent values are never filled.
export const TRIAL_LIMITS = Object.freeze({
  activities: 4,
  samplesPerActivity: 20_000,
  samplesPerBatch: 80_000,
  bytesPerActivity: 2 * 1024 * 1024,
  totalBytes: 8 * 1024 * 1024,
  numericSampleKeyNames: 128,
  sampleObjectKeys: 256,
  sampleFields: Object.freeze([
    'startTimeInSeconds',
    'clockDurationInSeconds',
    'timerDurationInSeconds',
    'totalDistanceInMeters',
    'heartRate',
    'stepsPerMinute',
    'speedMetersPerSecond',
    'elevationInMeters',
  ]),
});

const outdoorRunTypes = new Set([
  'RUNNING', 'STREET_RUNNING', 'TRACK_RUNNING', 'TRAIL_RUNNING', 'ULTRA_RUN',
]);
const encoder = new TextEncoder();
const isRecord = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const finite = value => typeof value === 'number' && Number.isFinite(value);

function extractOne(detail) {
  if (!isRecord(detail) || !isRecord(detail.summary) || !Array.isArray(detail.samples)) return null;
  const summary = detail.summary;
  if (!outdoorRunTypes.has(summary.activityType) || summary.manual === true || summary.isParent === true) return null;
  if (!finite(summary.startTimeInSeconds) || summary.startTimeInSeconds <= 0) return null;
  if (detail.samples.length > TRIAL_LIMITS.samplesPerActivity) return null;
  const numericSampleKeyNames = new Set();
  for (const sample of detail.samples) {
    if (!isRecord(sample)) continue;
    const keys = Object.keys(sample);
    if (keys.length > TRIAL_LIMITS.sampleObjectKeys) return null;
    for (const key of keys) {
      if (!finite(sample[key])) continue;
      if (!/^[A-Za-z][A-Za-z0-9_]{0,63}$/.test(key)) return null;
      numericSampleKeyNames.add(key);
      if (numericSampleKeyNames.size > TRIAL_LIMITS.numericSampleKeyNames) return null;
    }
  }
  const rawActivityId = detail.activityId ?? summary.activityId ?? detail.summaryId;
  if (!['string', 'number'].includes(typeof rawActivityId)) return null;
  const activityId = String(rawActivityId);
  if (!activityId.length || activityId.length > 256) return null;

  const samples = [];
  let missingTimestamp = 0;
  for (const sample of detail.samples) {
    if (!isRecord(sample) || !finite(sample.startTimeInSeconds)) {
      missingTimestamp++;
      continue;
    }
    const selected = {};
    for (const key of TRIAL_LIMITS.sampleFields) {
      if (finite(sample[key])) selected[key] = sample[key];
    }
    samples.push(selected);
  }
  if (!samples.length) return null;

  if (typeof detail.userId !== 'string' || !detail.userId.length || detail.userId.length > 256
    || typeof detail.summaryId !== 'string' || !detail.summaryId.length || detail.summaryId.length > 256) return null;
  const candidate = {
    garminUserId: detail.userId,
    summaryId: detail.summaryId,
    activityId,
    activityStartTimeInSeconds: summary.startTimeInSeconds,
    activityType: summary.activityType,
    deviceName: typeof summary.deviceName === 'string' ? summary.deviceName.slice(0, 80) : null,
    inputSampleCount: detail.samples.length,
    missingTimestampSampleCount: missingTimestamp,
    numericSampleKeyNames: [...numericSampleKeyNames].sort(),
    samples,
  };
  const bytes = encoder.encode(JSON.stringify(candidate)).byteLength;
  if (bytes > TRIAL_LIMITS.bytesPerActivity) return null;
  return {candidate, bytes};
}

export function extractGarminTrialCandidates(details) {
  if (!Array.isArray(details) || details.length > 100) return [];
  const candidates = [];
  let totalBytes = 0;
  let totalSamples = 0;
  for (const detail of details) {
    if (isRecord(detail) && Array.isArray(detail.samples)) {
      if (totalSamples + detail.samples.length > TRIAL_LIMITS.samplesPerBatch) continue;
      totalSamples += detail.samples.length;
    }
    const result = extractOne(detail);
    if (!result || totalBytes + result.bytes > TRIAL_LIMITS.totalBytes) continue;
    candidates.push(result.candidate);
    totalBytes += result.bytes;
  }
  return candidates;
}

// The trial task is detached from the receipt path. The caller invokes this only
// after garmin_receive_details succeeds; failures cannot change that RPC or its 200.
export function scheduleGarminTrial(details, {enabled, waitUntil, preflight, store}) {
  if (enabled !== true || typeof waitUntil !== 'function' || typeof preflight !== 'function' || typeof store !== 'function') return false;
  if (!Array.isArray(details) || !details.length || details.length > 100) return false;
  const task = Promise.resolve().then(() => preflight()).then(active => {
    if (active !== true) return undefined;
    const candidates = extractGarminTrialCandidates(details);
    return candidates.length ? store(candidates) : undefined;
  }).catch(() => undefined);
  try {
    waitUntil(task);
    return true;
  } catch {
    return false;
  }
}
