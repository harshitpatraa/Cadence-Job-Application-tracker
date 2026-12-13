const W = 640;
const H = 220;
const PAD = { left: 32, right: 8, top: 14, bottom: 28 };

const label = (iso) => new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' });

/** Bar chart of applications per week. Drawn as SVG, with a hidden table so screen readers get the numbers too. */
export default function WeeklyChart({ data }) {
  const max = Math.max(...data.map((d) => d.count), 1);
  const yMax = max <= 4 ? 4 : Math.ceil(max / 4) * 4;
  const innerW = W - PAD.left - PAD.right;
  const innerH = H - PAD.top - PAD.bottom;
  const band = innerW / data.length;
  const barW = band * 0.58;
  const total = data.reduce((n, d) => n + d.count, 0);

  return (
    <figure className="m-0">
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label={`Applications per week over the last ${data.length} weeks, ${total} in total`}>
        {[0, yMax / 2, yMax].map((tick) => {
          const y = PAD.top + innerH - (tick / yMax) * innerH;
          return (
            <g key={tick}>
              <line x1={PAD.left} x2={W - PAD.right} y1={y} y2={y} className="stroke-outline-variant" strokeDasharray={tick === 0 ? undefined : '3 4'} strokeWidth="1" opacity={tick === 0 ? 1 : 0.5} />
              <text x={PAD.left - 8} y={y + 4} textAnchor="end" className="fill-outline" fontSize="11">{tick}</text>
            </g>
          );
        })}

        {data.map((d, i) => {
          const h = (d.count / yMax) * innerH;
          const x = PAD.left + i * band + (band - barW) / 2;
          const y = PAD.top + innerH - h;
          const current = i === data.length - 1;
          return (
            <g key={d.weekStart}>
              <rect x={x} y={y} width={barW} height={Math.max(h, d.count ? 2 : 0)} rx="4" className={current ? 'fill-cyan-accent' : 'fill-indigo-accent'}>
                <title>{`Week of ${label(d.weekStart)}: ${d.count}`}</title>
              </rect>
              {d.count > 0 && (
                <text x={x + barW / 2} y={y - 5} textAnchor="middle" className="fill-ink-variant" fontSize="11">{d.count}</text>
              )}
              {(data.length - 1 - i) % 2 === 0 && (
                <text x={x + barW / 2} y={H - 8} textAnchor="middle" className="fill-outline" fontSize="11">{label(d.weekStart)}</text>
              )}
            </g>
          );
        })}
      </svg>

      <table className="sr-only">
        <caption>Applications per week</caption>
        <thead>
          <tr><th>Week starting</th><th>Applications</th></tr>
        </thead>
        <tbody>
          {data.map((d) => (
            <tr key={d.weekStart}><td>{label(d.weekStart)}</td><td>{d.count}</td></tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}
