// Where the map's controls are, so popups and searched areas can be kept clear of them.

// On a map narrower than this, e.g. on a phone or a tablet held upright, the Boundaries and Amenities lists collapse
// into dropdown buttons (TitledLayersControl), the legend is kept narrow, and popups open below the controls
export const NARROW_MAP_WIDTH = 500

// How much of the map's left side the open Boundaries and Amenities lists (and the search box above them) cover.
// On a narrow map there's no room to keep clear of them, so this is 0.
export function leftControlsWidth(map) {
  const leftControls = map.getContainer().querySelector('.leaflet-top.leaflet-left')
  const width = leftControls?.offsetWidth ?? 0
  return map.getSize().x - width > 320 ? width : 0
}

// How far down the map the controls in its top corners reach. An open Boundaries or Amenities list on a narrow
// map is left out: tapping the map closes it, and that same tap is what opens a popup.
export function topControlsHeight(map) {
  const mapTop = map.getContainer().getBoundingClientRect().top
  const bottoms = [...map.getContainer().querySelectorAll('.leaflet-top .leaflet-control:not(.leaflet-control-layers-expanded)')]
    .map(control => control.getBoundingClientRect().bottom - mapTop)
  return Math.max(0, ...bottoms)
}
