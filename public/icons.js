const PATHS = {
  wire: 'M21 7a14 14 0 1 0 0 28 14 14 0 0 0 0-28M21 15a6 6 0 1 0 0 12 6 6 0 0 0 0-12M21 35h14a6 6 0 0 1 6 6',
  switch: 'M13 6h22v36H13zM19 13h10v22H19zM19 24h10M24 17v3',
  socket: 'M8 8h32v32H8zM24 15v.1M17 27v3M31 27v3M24 12a3 3 0 1 0 0 6 3 3 0 0 0 0-6',
  plate: 'M5 13h38v22H5zM12 18h7v12h-7zM21 18h7v12h-7zM30 18h7v12h-7z',
  pipe: 'M7 14h20a8 8 0 0 1 8 8v19M7 24h16a2 2 0 0 1 2 2v15M7 11v16M22 41h16',
  breaker: 'M12 5h24v38H12zM18 16h12v14H18zM21 20h6v5h-6zM24 9v3M24 34v4',
  light: 'M24 5a13 13 0 0 0-7 24v5h14v-5a13 13 0 0 0-7-24M19 39h10M21 43h6M20 22l4 4 4-4',
  fan: 'M24 21a4 4 0 1 0 0 8 4 4 0 0 0 0-8M24 21c-7-6-5-15 1-15s6 9-1 15M27.500 27c9-3 15 3 12 8s-10 0-14-6M20.500 27c-1 9-9 12-12 7s5-9 12-10',
  earth: 'M24 6v18M9 24h30M14 31h20M19 38h10',
  screw: 'M16 7h16v6H16zM20 13h8v20l-4 8-4-8zM20 20l8-3M20 26l8-3M20 32l8-3',
  own: 'M24 11v26M11 24h26',
};
const NS = 'http://www.w3.org/2000/svg';
export function icon(name) {
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 48 48');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('class', 'icon');
  const path = document.createElementNS(NS, 'path');
  path.setAttribute('d', PATHS[name] ?? PATHS.own);
  svg.append(path);
  return svg;
}
