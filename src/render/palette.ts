export type Theme = 'light' | 'dark'

export interface Palette {
  sheet: string
  grid: string
  /** By terrain id; ridges are drawn separately. */
  ground: string[]
  marks: string[]
  ridge: string[]
  ridgeLight: string
  ridgeShade: string
  shadow: string
  /** Search ink from first explored to last, for the start side and the goal side. */
  ink: [Rgb[], Rgb[]]
  inkAlpha: number
  frontier: [string, string]
  scan: string
  ghost: string
  current: string
  route: string
  casing: string
  pin: string
  pinText: string
  goal: string
  goalText: string
  waypoint: string
  waypointText: string
  /** Travellers in a team, in fixed order; always shown with their numbers. */
  team: string[]
  teamText: string
}

export type Rgb = [number, number, number]

export const PALETTES: Record<Theme, Palette> = {
  light: {
    sheet: '#e9efe8',
    grid: '#b9c7bd',
    ground: ['#e9efe8', '#c4dcae', '#f0e0a8', '#a3c4a8', '#9fcbe3', '#8a7466'],
    marks: ['', '#8fb372', '#cfb865', '#5f8f70', '#6da5c6', ''],
    ridge: ['#a08a79', '#8a7363', '#735d50'],
    ridgeLight: '#c7b5a5',
    ridgeShade: '#584439',
    shadow: 'rgba(49, 60, 52, 0.28)',
    ink: [
      [[150, 160, 235], [104, 92, 210], [70, 40, 150]],
      [[240, 170, 205], [214, 98, 160], [150, 34, 104]],
    ],
    inkAlpha: 0.72,
    frontier: ['#4a35b0', '#b12c7c'],
    scan: 'rgba(104, 92, 210, 0.2)',
    ghost: 'rgba(92, 88, 140, 0.24)',
    current: '#ffffff',
    route: '#f0441f',
    casing: '#ffffff',
    pin: '#16302b',
    pinText: '#ffffff',
    goal: '#f0441f',
    goalText: '#ffffff',
    waypoint: '#ffffff',
    waypointText: '#16302b',
    team: ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17'],
    teamText: '#0b181b',
  },
  dark: {
    sheet: '#13262a',
    grid: '#2d474b',
    ground: ['#13262a', '#1d4035', '#4a4530', '#1c4a4c', '#164a6b', '#50616a'],
    marks: ['', '#35694f', '#776c44', '#357d73', '#2f7199', ''],
    ridge: ['#41545c', '#546871', '#6b808a'],
    ridgeLight: '#8ca1aa',
    ridgeShade: '#22343a',
    shadow: 'rgba(0, 0, 0, 0.42)',
    ink: [
      [[60, 88, 170], [74, 150, 214], [140, 232, 226]],
      [[120, 60, 130], [206, 92, 160], [250, 176, 200]],
    ],
    inkAlpha: 0.66,
    frontier: ['#a9f5ec', '#ffc2da'],
    scan: 'rgba(116, 180, 226, 0.17)',
    ghost: 'rgba(140, 160, 200, 0.2)',
    current: '#ffffff',
    route: '#ffb938',
    casing: '#0b181b',
    pin: '#f2f7f4',
    pinText: '#13262a',
    goal: '#ffb938',
    goalText: '#13262a',
    waypoint: '#13262a',
    waypointText: '#f2f7f4',
    team: ['#338ced', '#e76624', '#00a888', '#d28e05', '#e24d8b', '#0aac23'],
    teamText: '#0b181b',
  },
}

/** Colour along a multi-stop ramp, with t from 0 to 1. */
export function ramp(stops: Rgb[], t: number): Rgb {
  const at = Math.max(0, Math.min(1, t)) * (stops.length - 1)
  const i = Math.min(stops.length - 2, Math.floor(at))
  const f = at - i
  return stops[i].map((v, k) => Math.round(v + (stops[i + 1][k] - v) * f)) as Rgb
}
