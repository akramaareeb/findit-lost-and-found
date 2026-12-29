const STOP_WORDS = new Set([
  'the',
  'and',
  'for',
  'with',
  'from',
  'this',
  'that',
  'near',
  'lost',
  'found',
  'item',
  'please',
]);
function words(value = '') {
  return new Set(
    String(value)
      .toLowerCase()
      .replace(/[^\p{L}\p{N} ]/gu, ' ')
      .split(/\s+/)
      .filter((w) => w.length > 2 && !STOP_WORDS.has(w)),
  );
}
function overlapScore(a, b, max) {
  if (!a.size || !b.size) return 0;
  const common = [...a].filter((word) => b.has(word)).length;
  return Math.round((common / Math.max(a.size, b.size)) * max);
}
function locationWords(item) {
  return words(
    [item.location?.label, item.location?.city, item.location?.state, item.location?.country]
      .filter(Boolean)
      .join(' '),
  );
}
function distanceKm(a, b) {
  const ca = a.location?.geo?.coordinates;
  const cb = b.location?.geo?.coordinates;
  if (!ca?.length || !cb?.length) return null;
  const rad = (v) => (v * Math.PI) / 180;
  const dLat = rad(cb[1] - ca[1]);
  const dLon = rad(cb[0] - ca[0]);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(rad(ca[1])) * Math.cos(rad(cb[1])) * Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}
function scoreMatch(source, candidate) {
  let score = 0;
  const reasons = [];
  if (source.category === candidate.category) {
    score += 20;
    reasons.push('Same category');
  }
  const title = overlapScore(words(source.title), words(candidate.title), 25);
  if (title) {
    score += title;
    reasons.push('Similar title');
  }
  const description = overlapScore(words(source.description), words(candidate.description), 20);
  if (description) {
    score += description;
    reasons.push('Similar description keywords');
  }
  const distance = distanceKm(source, candidate);
  if (distance !== null) {
    const points = distance <= 2 ? 20 : distance <= 10 ? 15 : distance <= 50 ? 8 : 0;
    if (points) {
      score += points;
      reasons.push(`Location within ${Math.max(1, Math.round(distance))} km`);
    }
  } else {
    const location = overlapScore(locationWords(source), locationWords(candidate), 20);
    if (location) {
      score += location;
      reasons.push('Similar location');
    }
  }
  const days =
    Math.abs(new Date(source.dateLostOrFound) - new Date(candidate.dateLostOrFound)) / 86400000;
  const datePoints = days <= 1 ? 10 : days <= 7 ? 7 : days <= 30 ? 4 : 0;
  if (datePoints) {
    score += datePoints;
    reasons.push('Close lost/found dates');
  }
  const tags = overlapScore(
    words((source.tags || []).join(' ')),
    words((candidate.tags || []).join(' ')),
    5,
  );
  if (tags) {
    score += tags;
    reasons.push('Matching tags');
  }
  const hasEvidence = title > 0 || description > 0 || tags > 0 || reasons.includes('Similar location') || distance !== null;
  if (!hasEvidence) score = Math.min(score, 24);
  return { score: Math.min(100, score), reasons };
}
module.exports = { scoreMatch };
