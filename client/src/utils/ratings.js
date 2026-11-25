// TEMPORARY hardcoded ratings.
// Deterministic per product id, so the value stays the same on every render and reload.
// When the admin panel gets a rating field, pass p.rating / p.review_count and these fallbacks go unused.
export const getRating = (id, apiRating, apiCount) => {
  const n = Math.abs(parseInt(id, 10)) || 1;
  const hardRating = 4 + ((n * 7) % 10) / 10;      // 4.0 – 4.9
  const hardCount = 12 + ((n * 37) % 188);          // 12 – 199

  const r = parseFloat(apiRating);
  const c = parseInt(apiCount, 10);
  return {
    rating: !isNaN(r) && r > 0 ? r : hardRating,
    reviewCount: !isNaN(c) && c >= 0 ? c : hardCount,
  };
};