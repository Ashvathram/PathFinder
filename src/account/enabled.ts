/** Off when the app is hosted without its API, as on GitHub Pages. Sign-in, named maps and the daily map are then hidden. */
export const HAS_SERVER = import.meta.env.VITE_SERVER !== 'off'
