import type { MapData } from '../core/map'
import { playSeconds, revealAt, totalSteps } from '../engine/playback'
import { getAlgorithm } from '../engine/registry'
import type { RunResult } from '../engine/run'
import { Playhead } from '../engine/trace'
import { getLab } from '../labs/catalogue'
import { dstarAt, mapAfter } from '../labs/dstar'
import type { LabId, LabResult } from '../labs/types'
import { MapRenderer } from '../render/MapRenderer'
import { PALETTES, type Theme } from '../render/palette'

export interface Picture {
  map: MapData
  theme: Theme
  results: RunResult[]
  lab: { id: LabId; result: LabResult } | null
}

const TITLE = 56
const GAP = 16

/** Paints any moment of a run on its own canvas, apart from the one on screen. */
function painter({ map, theme, results, lab }: Picture, longest: number) {
  const names = lab ? [getLab(lab.id).name] : results.map((r) => getAlgorithm(r.algorithm).name)
  const beside = map.h >= map.w
  const scale = Math.floor(longest / Math.max(map.w, map.h))
  // Video encoders want even sizes.
  const width = map.w * scale + ((map.w * scale) % 2)
  const height = map.h * scale + ((map.h * scale) % 2)
  const sheet = document.createElement('canvas')
  sheet.width = beside ? names.length * width + (names.length - 1) * GAP : width
  sheet.height = (beside ? 1 : names.length) * (height + TITLE)
  const ctx = sheet.getContext('2d')!
  const panels = names.map((name, i) => {
    const canvas = document.createElement('canvas')
    const renderer = new MapRenderer(canvas)
    renderer.resize(width, height, 1)
    const head = lab ? null : new Playhead(results[i].trace, results[i].trace.length ? map.terrain.length : 0)
    return { name, canvas, renderer, head, x: beside ? i * (width + GAP) : 0, y: beside ? 0 : i * (height + TITLE) }
  })
  let changes = -1
  let shown = map

  const paint = (position: number) => {
    const palette = PALETTES[theme]
    if (lab?.result.kind === 'dstar') {
      const now = dstarAt(lab.result, map.start, position).changes
      // Keep the same map object while nothing changes, so its ground isn't redrawn every frame.
      if (now !== changes) shown = mapAfter(map, lab.result.changes.slice(0, now))
      changes = now
    }
    ctx.fillStyle = palette.sheet
    ctx.fillRect(0, 0, sheet.width, sheet.height)
    panels.forEach(({ name, canvas, renderer, head, x, y }, i) => {
      head?.seek(position)
      renderer.draw({
        map: shown, theme, playhead: head, hover: -1, inspect: -1,
        result: lab ? null : results[i],
        lab: lab && { result: lab.result, position },
        reveal: lab ? 0 : revealAt(results[i], position),
      })
      ctx.fillStyle = palette.pin
      ctx.font = '700 26px "Overpass Variable", sans-serif'
      ctx.textBaseline = 'middle'
      ctx.fillText(name, x + 18, y + TITLE / 2 + 2)
      ctx.drawImage(canvas, x, y + TITLE)
    })
  }
  return { sheet, paint }
}

const save = (blob: Blob, name: string) => {
  const link = document.createElement('a')
  link.href = URL.createObjectURL(blob)
  link.download = name
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000)
}

export async function makeImage(picture: Picture, position: number): Promise<Blob> {
  const { sheet, paint } = painter(picture, 1600)
  paint(position)
  return new Promise((resolve, reject) => sheet.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('No image'))), 'image/png'))
}

export const saveImage = async (picture: Picture, position: number) => save(await makeImage(picture, position), 'pathfinder.png')

const FORMATS = [
  ['video/mp4;codecs=avc1.640028', 'mp4'],
  ['video/webm;codecs=vp9', 'webm'],
  ['video/webm', 'webm'],
] as const

export const videoFormat = () =>
  typeof MediaRecorder === 'undefined' ? undefined : FORMATS.find(([type]) => MediaRecorder.isTypeSupported(type))

/** Records a run from start to finish in real time, holding the last frame for a moment. */
export async function makeVideo(picture: Picture, onProgress: (part: number) => void): Promise<Blob> {
  const format = videoFormat()
  if (!format) throw new Error('No video support')
  const { sheet, paint } = painter(picture, 960)
  const total = totalSteps(picture.results, picture.lab?.result ?? null)
  const seconds = playSeconds(total, picture.lab?.result ?? null)
  paint(0)
  const stream = sheet.captureStream(30)
  const recorder = new MediaRecorder(stream, { mimeType: format[0], videoBitsPerSecond: 6_000_000 })
  const parts: Blob[] = []
  recorder.ondataavailable = ({ data }) => data.size && parts.push(data)
  const stopped = new Promise<void>((resolve, reject) => {
    recorder.onstop = () => resolve()
    recorder.onerror = () => reject(new Error('Recording failed'))
  })
  recorder.start(500)
  const begin = performance.now()
  for (;;) {
    const elapsed = (performance.now() - begin) / 1000
    paint(Math.min(total, (elapsed / seconds) * total))
    onProgress(Math.min(1, elapsed / (seconds + 1.2)))
    if (elapsed >= seconds + 1.2) break
    await new Promise((resolve) => setTimeout(resolve, 33))
  }
  recorder.stop()
  await stopped
  stream.getTracks().forEach((track) => track.stop())
  return new Blob(parts, { type: format[0].split(';')[0] })
}

export const saveVideo = async (picture: Picture, onProgress: (part: number) => void) =>
  save(await makeVideo(picture, onProgress), `pathfinder.${videoFormat()![1]}`)
