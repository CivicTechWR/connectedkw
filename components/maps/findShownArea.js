import leafletPip from 'leaflet-pip'

// The Leaflet layer of the area containing latlng, at the boundary level shown on the map, or undefined.
// Only the shown level's areas are on the map, and only boundary areas have a level, so this looks through those.
// leaflet-pip (as used by the WRvotes ward map) only needs something with eachLayer.
export default function findShownArea(map, latlng) {
  const shownAreas = { eachLayer: (fn) => map.eachLayer(layer => layer.feature?.properties?.level && fn(layer)) }
  return leafletPip.pointInLayer(latlng, shownAreas, true)[0]
}
