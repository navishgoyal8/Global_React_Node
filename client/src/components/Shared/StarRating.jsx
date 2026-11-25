const Star = ({ fill, size }) => (
  <span className="sr-star">
    <svg width={size} height={size} viewBox="0 0 24 24" fill="#e2e8f0" aria-hidden="true">
      <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01z" />
    </svg>
    <span className="sr-star-fill" style={{ width: `${fill * 100}%` }}>
      <svg width={size} height={size} viewBox="0 0 24 24" fill="#f59e0b" aria-hidden="true">
        <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01z" />
      </svg>
    </span>
  </span>
);

const StarRating = ({ rating = 0, count = null, size = 18 }) => {
  const value = Math.max(0, Math.min(5, Number(rating) || 0));
  return (
    <div className="sr-wrap" aria-label={`Rated ${value.toFixed(1)} out of 5`} style={{ '--sr-size': `${size}px` }}>
      <span className="sr-stars">
        {[0, 1, 2, 3, 4].map(i => (
          <Star key={i} fill={Math.max(0, Math.min(1, value - i))} size={size} />
        ))}
      </span>
      <span className="sr-value">{value.toFixed(1)}</span>
      {count !== null && <span className="sr-count">({count})</span>}
    </div>
  );
};

export default StarRating;