export function buildManifest(fileNames) {
  return fileNames
    .filter((n) => /\.(png|webp)$/i.test(n))
    .sort((a, b) => a.localeCompare(b));
}
