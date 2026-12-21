import type mapboxgl from 'mapbox-gl'

export const CAM_3D = { pitch: 52, bearing: -18, closer: 0.15 }
export const MAX_PITCH = 72

export function orbit(bearing: number, pitch: number, dx: number, dy: number) {
  return {
    bearing: bearing + dx * 0.45,
    pitch: Math.max(0, Math.min(MAX_PITCH, pitch - dy * 0.32)),
  }
}

// Mantém o zoom, o deslocamento com um dedo e o clique nos estados sob controle do Mapbox.
export function enableOrbit(map: mapboxgl.Map) {
  const canvas = map.getCanvas()
  let stop: (() => void) | undefined

  function start(event: mapboxgl.MapMouseEvent) {
    const mouse = event.originalEvent
    if (mouse.button !== 0 || mouse.ctrlKey || mouse.shiftKey) return
    event.preventDefault()
    stop?.()
    if (map.isMoving()) map.stop()
    const bearing = map.getBearing()
    const pitch = map.getPitch()
    let frame = 0
    let next = { bearing, pitch }
    let dragged = false

    function draw() {
      frame = 0
      map.jumpTo(next)
    }
    function move(e: MouseEvent) {
      if (!(e.buttons & 1)) return finish()
      const dx = e.clientX - mouse.clientX
      const dy = e.clientY - mouse.clientY
      if (!dragged && Math.hypot(dx, dy) < 3) return
      dragged = true
      next = orbit(bearing, pitch, dx, dy)
      canvas.classList.add('omap-grabbing')
      if (!frame) frame = requestAnimationFrame(draw)
    }
    function finish() {
      window.removeEventListener('mousemove', move)
      window.removeEventListener('mouseup', finish)
      window.removeEventListener('blur', finish)
      if (frame) {
        cancelAnimationFrame(frame)
        if (canvas.isConnected) draw()
      }
      canvas.classList.remove('omap-grabbing')
      stop = undefined
    }
    stop = finish
    window.addEventListener('mousemove', move)
    window.addEventListener('mouseup', finish)
    window.addEventListener('blur', finish)
  }
  map.on('mousedown', start)
  return () => {
    stop?.()
    map.off('mousedown', start)
  }
}
