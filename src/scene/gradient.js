export function waterGradientStops(water) {
  return [
    { offset: 0, color: water.topColor },
    { offset: 0.5, color: water.midColor },
    { offset: 1, color: water.deepColor },
  ];
}
