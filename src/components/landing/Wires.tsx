/**
 * The one graphic device of the identity: thin branches that converge into a
 * single channel. It appears twice on the page — once as the flow diagram, once
 * faintly behind the closing call — and nowhere else.
 */

const STREAM_Y = [30, 90, 150, 210, 270];

export function FlowWires({ active = null }: { active?: number | null }) {
  return (
    <svg
      className="rw-diagram__wires"
      viewBox="0 0 132 300"
      fill="none"
      aria-hidden="true"
      focusable="false"
    >
      {STREAM_Y.map((y, index) => (
        <path
          key={y}
          className={index === active ? 'is-hot' : y === 150 ? 'is-accent' : undefined}
          d={`M132 ${y} C 78 ${y} 56 150 0 150`}
        />
      ))}
    </svg>
  );
}

export function CloseWires() {
  return (
    <svg
      className="rw-close__wires"
      viewBox="0 0 600 420"
      fill="none"
      preserveAspectRatio="none"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M600 18C470 18 420 360 60 360" />
      <path d="M600 96C500 96 470 360 140 360" />
      <path d="M600 174C530 174 520 360 220 360" />
      <path d="M600 252C560 252 570 360 300 360" className="is-accent" />
      <path d="M600 330C590 330 610 360 380 360" />
      <path d="M20 360H600" />
    </svg>
  );
}
