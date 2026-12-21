import './dataTip.css'

export interface TipLine {
  label: string
  value?: string
  color?: string
}

interface TipContent {
  kind: 'omap' | 'viz'
  heading: string
  color?: string
  value?: string
  unit?: string
  lines: TipLine[]
}

// ECharts e Mapbox recebem o mesmo elemento, sem interpolar nomes em HTML.
export function dataTip({ kind, heading, color, value, unit, lines }: TipContent) {
  const root = document.createElement('div')
  root.className = kind + '-tip data-tip'
  root.setAttribute('role', 'tooltip')
  const note = document.createElement('div')
  note.className = 'data-tip-note'
  root.append(note)

  function line(style: string, label: string, marker?: string) {
    const row = document.createElement('div')
    row.className = 'data-tip-' + style
    if (marker) {
      const dot = document.createElement('i')
      dot.style.backgroundColor = marker
      row.append(dot)
    }
    const text = document.createElement('span')
    text.textContent = label
    row.append(text)
    note.append(row)
    return row
  }

  line('heading', heading, color)
  if (value) {
    const main = line('value', value)
    if (unit) {
      const suffix = document.createElement('small')
      suffix.textContent = unit
      main.append(suffix)
    }
  }
  for (const detail of lines) {
    const row = line('detail', detail.label, detail.color)
    if (detail.value) {
      const amount = document.createElement('b')
      amount.textContent = detail.value
      row.append(amount)
    }
  }
  return root
}
