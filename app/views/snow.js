const flakes = Array.from({ length: 45 }, (_, index) => ({
  left: `${(index * 61.8) % 100}%`,
  top: `${(index * 37.3) % 100}%`,
  size: 3 + (index % 4) * 2,
  duration: `${18 + (index % 7) * 4}s`,
  delay: `-${(index * 2.7) % 30}s`,
}));

export default function Snow() {
  return <div className="snow" aria-hidden="true">
    {flakes.map(({ left, top, size, duration, delay }, index) => <i key={index} style={{ left, top, width: size, height: size, animationDuration: duration, animationDelay: delay }} />)}
  </div>;
}
