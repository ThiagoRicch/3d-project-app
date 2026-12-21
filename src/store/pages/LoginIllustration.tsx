import '@fontsource-variable/fraunces/index.css'
import './login.css'

/** As duas metades de papel giram em torno do vinco central. */
function Butterfly({ side }: { side: 'left' | 'right' }) {
  return (
    <div className={'paper-flight flight-' + side}>
      <div className="paper-fold">
        {['left', 'right'].map((wing) => (
          <svg className={'paper-wing wing-' + wing} viewBox="0 0 46 86" key={wing}>
            <path fill="var(--paper-light)" d="M0 37 46 0 41 37 0 53Z" />
            <path fill="var(--paper-mid)" d="M0 37 46 0 36 28Z" />
            <path fill="var(--paper-dark)" d="M0 53 36 28 41 37Z" />
            <path fill="var(--paper-light)" d="M0 52 30 42 38 65 16 85Z" />
            <path fill="var(--paper-mid)" d="M0 52 38 65 16 85Z" />
            <path fill="var(--paper-dark)" d="M0 52 23 71 16 85Z" />
            <path fill="var(--paper-mid)" d="M0 30 4 38 0 69Z" />
          </svg>
        ))}
      </div>
    </div>
  )
}

export function LoginIllustration() {
  return (
    <div className="login-desk" aria-hidden="true">
      <Butterfly side="left" />
      <Butterfly side="right" />
    </div>
  )
}
