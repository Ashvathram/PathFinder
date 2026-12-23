import { ramp, type Rgb } from '../render/palette'

export const gradient = (stops: Rgb[]) =>
  `linear-gradient(90deg, ${[0, 0.5, 1].map((t) => `rgb(${ramp(stops, t).join(' ')})`).join(', ')})`
