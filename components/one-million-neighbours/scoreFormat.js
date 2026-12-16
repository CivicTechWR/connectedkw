// How a service score is shown, shared by the comparison table and the map's neighbourhood popups so they match.
// Scores are relative to the region: 0 is the Waterloo Region average.

// Tailwind classes colouring a score: green above average, pink around average, purple below average.
// ±0.43 splits a normal distribution into thirds, like the map's three access tiers
// This table only uses yellow for true zero, and red and green with varying strengths, to better illustrate the components of the combined score for each boundary
export const getScoreStyle = (scoreVal) => {
  const score = parseFloat(scoreVal);
  if (isNaN(score)) return 'bg-transparent text-gray-900';

  // More access
  if (score >= 1.0) return 'bg-[#00B88A]/30 text-[#006b50]';
  if (score >= 0.43) return 'bg-[#00B88A]/20 text-[#006b50]';
  if (score > 0.05) return 'bg-[#00B88A]/10 text-[#006b50]';

  // Less access
  if (score <= -1.0) return 'bg-[#DB162F]/30 text-[#8a3463]';
  if (score <= -0.43) return 'bg-[#DB162F]/20 text-[#8a3463]';
  if (score < -0.05) return 'bg-[#DB162F]/10 text-[#8a3463]';
  
  // Average (between -0.05 and 0.05)
  return 'bg-[#FFC800]/10 text-[#8a3463]';
};

// Whole number score with a sign, e.g. +12, 0, −4
// Arbitrarily multiply scores by 10 to eliminate decimal points and make a cleaner comparison between whole numbers
export const formatScore = (score) => {
  if (!Number.isFinite(score)) return '–';
  const rounded = Math.round(score * 10);
  if (rounded === 0) return '0';
  return rounded > 0 ? `+${rounded}` : `−${Math.abs(rounded)}`;
};
