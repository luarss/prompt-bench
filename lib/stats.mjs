export function meanAndStderr(values) {
  if (values.length === 0) return { mean: null, stderr: null, count: 0 };
  const mean = values.reduce((sum, value) => sum + value, 0) / values.length;
  if (values.length === 1) return { mean, stderr: null, count: 1 };
  const variance = values.reduce((sum, value) => sum + (value - mean) ** 2, 0) / (values.length - 1);
  return { mean, stderr: Math.sqrt(variance / values.length), count: values.length };
}

export function differenceOfMeans(candidate, baseline) {
  if (candidate.mean === null || baseline.mean === null) return { delta: null, stderr: null };
  const delta = candidate.mean - baseline.mean;
  if (candidate.stderr === null || baseline.stderr === null) return { delta, stderr: null };
  return { delta, stderr: Math.sqrt(candidate.stderr ** 2 + baseline.stderr ** 2) };
}

export function isLikelyReal(difference) {
  return difference.delta !== null && difference.stderr !== null && Math.abs(difference.delta) > 2 * difference.stderr;
}
