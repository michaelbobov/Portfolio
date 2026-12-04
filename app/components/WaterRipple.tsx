import styles from './WaterRipple.module.css'

// The lightweight stand-in uses the same lens diameter and light direction.
function Drop({ id }: { id: string }) {
  return (
    <svg viewBox="0 0 48 48" width="48" height="48" aria-hidden="true">
      <defs>
        <linearGradient id={id + '-light'} x1=".3" y1="1" x2=".7" y2="0">
          <stop stopColor="#bec6ce" /><stop offset=".22" stopColor="#fafbfd" />
          <stop offset=".53" stopColor="#f6f8fa" /><stop offset=".66" stopColor="#899097" />
          <stop offset=".73" stopColor="#535c65" /><stop offset=".84" stopColor="#c6cdd2" />
          <stop offset="1" stopColor="#eef1f4" />
        </linearGradient>
        <radialGradient id={id + '-rim'} cx=".49" cy=".47" r=".52">
          <stop offset=".73" stopColor="#27343e" stopOpacity="0" />
          <stop offset=".95" stopColor="#283038" stopOpacity=".56" />
          <stop offset="1" stopColor="#c3cbd1" stopOpacity=".52" />
        </radialGradient>
      </defs>
      <circle cx="24" cy="24" r="23.8" fill={`url(#${id}-light)`} />
      <circle cx="24" cy="24" r="23.8" fill={`url(#${id}-rim)`} />
      <path d="M7.8 16.7Q9.4 9.8 15.4 7.2L16.9 9.4Q11.5 12.3 10 17.2Z" fill="white" />
      <path d="M37 36.9Q40.3 33.5 40.8 29.7" fill="none" stroke="white" strokeWidth="1.1" />
    </svg>
  )
}

export default function WaterRipple() {
  return (
    <>
      <div className={styles.water} aria-hidden="true">
        <canvas className={styles.canvas} data-pond-canvas hidden />
        {/* The deep ocean below the pond, for Experiments. */}
        <canvas className={`${styles.canvas} ${styles.ocean}`} data-ocean />
        {/* Where the drop will land, its shadow gathers on the water as it falls. */}
        <i className={styles.shade} data-pond-shade />
        {/* The drop's reflection lives in the water, under the words. */}
        <i className={`${styles.drop} ${styles.mirror}`} data-pond-mirror><Drop id="drop-mirror" /></i>
      </div>
      {/* The drop itself falls in the air, in front of them. */}
      <i className={styles.drop} data-pond-drop aria-hidden="true"><Drop id="drop" /></i>
    </>
  )
}
