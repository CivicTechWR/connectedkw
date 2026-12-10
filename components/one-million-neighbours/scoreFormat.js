// How a service score is shown, shared by the comparison table and the map's neighbourhood popups so they match.
// Scores are relative to the region: 0 is the Waterloo Region average.

// Tailwind classes colouring a score: green above average, pink around average, purple below average.
// ±0.43 splits a normal distribution into thirds, like the map's three access tiers
export const getScoreStyle = (scoreVal) => {
  const score = parseFloat(scoreVal);
  if (isNaN(score)) return 'bg-transparent text-gray-900';

  if (score >= 1.0) return 'bg-[#00B88A]/30 text-[#006b50]';
  if (score >= 0.43) return 'bg-[#00B88A]/15 text-[#006b50]';
  if (score <= -1.0) return 'bg-[#7378cc]/30 text-[#404373]';
  if (score <= -0.43) return 'bg-[#7378cc]/15 text-[#404373]';
  if (Math.abs(score) < 0.15) return 'bg-[#DE54A0]/10 text-[#8a3463]';
  return 'bg-[#DE54A0]/25 text-[#8a3463]';
};

// One decimal place with a sign, e.g. +1.2, 0.0, −0.4
export const formatScore = (score) => {
  if (!Number.isFinite(score)) return '–';
  const rounded = Math.round(score * 10) / 10;
  if (rounded === 0) return '0.0';
  return rounded > 0 ? `+${rounded.toFixed(1)}` : `−${Math.abs(rounded).toFixed(1)}`;
};
