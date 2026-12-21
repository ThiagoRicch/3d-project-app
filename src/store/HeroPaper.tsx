import { useId } from 'react'

/** Folhas sobrepostas com a padronagem de um caderno pontilhado. */
export function HeroPaper() {
  const dots = useId()
  const edge = 'M0 12 C210 28 265 114 525 88 S865 127 1110 88 S1340 12 1440 38 V240 H0 Z'

  return (
    <svg className="hc-paper" viewBox="0 0 1440 240" preserveAspectRatio="none" aria-hidden="true" focusable="false">
      <defs>
        <pattern id={dots} width="16" height="16" patternUnits="userSpaceOnUse">
          <circle cx="8" cy="8" r="1.3" fill="currentColor" />
        </pattern>
      </defs>
      <path className="hc-paper-back" d={edge} />
      <path d={edge} fill={`url(#${dots})`} opacity="0.26" />
      <path className="hc-paper-middle" d="M0 88 C190 35 320 165 640 120 S1050 184 1440 77 V240 H0 Z" />
      <path fill="var(--paper)" d="M0 117 C270 192 425 138 665 158 S1190 211 1440 123 V240 H0 Z" />
    </svg>
  )
}
