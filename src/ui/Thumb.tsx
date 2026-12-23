import { useEffect, useRef } from 'react'
import { MapRenderer } from '../render/MapRenderer'
import type { Theme } from '../render/palette'
import { decodeSession } from '../share/code'

/** A small picture of a saved map, drawn from its code. */
export function Thumb({ code, theme }: { code: string; theme: Theme }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    let current = true
    void decodeSession(code).then((session) => {
      if (!current || !session || !canvas.current) return
      const renderer = new MapRenderer(canvas.current)
      renderer.resize(112, 76, devicePixelRatio || 1)
      renderer.draw({ map: session.map, theme, playhead: null, result: null, lab: null, reveal: 0, hover: -1, inspect: -1 })
    })
    return () => {
      current = false
    }
  }, [code, theme])
  return <canvas ref={canvas} className="thumb" aria-hidden="true" />
}
