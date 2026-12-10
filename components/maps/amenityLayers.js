// The amenity point layers in the map's "Amenities" control, keyed like the `amenities` data in
// getOneMillionNeighboursData.js. Each layer has its own marker shape as well as its own colour, so the layers can
// still be told apart by colour-blind visitors and where markers overlap. The same marker appears beside the
// layer's name in the control.

// Marker shapes on a 14×14 grid
const MARKER_SHAPES = {
  circle: '<circle cx="7" cy="7" r="5.5"/>',
  square: '<rect x="1.5" y="1.5" width="11" height="11" rx="1.5"/>',
  plus: '<path d="M5 1h4v4h4v4h-4v4h-4v-4h-4v-4h4z"/>',
  triangle: '<path d="M7 1.5l5.75 10.5h-11.5z"/>',
  diamond: '<path d="M7 1l6 6-6 6-6-6z"/>',
}

// The health data's `type` values, as readable labels
const HEALTHCARE_TYPES = {
  dentist: 'Dentist',
  pharmacy: 'Pharmacy',
  clinic: 'Clinic',
  doctors: 'Doctor',
  ambulance_station: 'Ambulance station',
  hospital: 'Hospital',
}
const healthcareType = (type) => HEALTHCARE_TYPES[type] || (type ? type.charAt(0).toUpperCase() + type.slice(1).replace(/_/g, ' ') : 'Healthcare')

// label: the name in the layer control
// zIndex: the layer's pane, above the boundaries (410) and parks (430). Later layers draw on top, so the many small
//   transit stops sit underneath everything else.
// tooltip: the lines shown on hover, from a feature's properties. Some places have no name, so they fall back to
//   what kind of place it is.
const amenityLayer = ({ label, shape, fill, stroke, markerSize = 16, zIndex, tooltip }) => {
  const iconSvg = (size) => `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 14 14" fill="${fill}" stroke="${stroke}" stroke-width="1.5" stroke-linejoin="round">${MARKER_SHAPES[shape]}</svg>`
  return {
    controlName: `<span style="display:inline-flex;align-items:center;gap:4px">${iconSvg(14)}${label}</span>`,
    markerHtml: iconSvg(markerSize),
    markerSize,
    zIndex,
    tooltip,
  }
}

// In the same order as the services in the table
export const AMENITY_LAYERS = {
  schools: amenityLayer({
    label: 'Schools', shape: 'diamond', fill: '#EA580C', stroke: '#431407', zIndex: 490,
    tooltip: ({ name }) => [name || 'School'],
  }),
  libraries: amenityLayer({
    label: 'Libraries', shape: 'triangle', fill: '#7C3AED', stroke: '#2E1065', zIndex: 480,
    tooltip: ({ name }) => [name || 'Library'],
  }),
  health: amenityLayer({
    label: 'Healthcare', shape: 'plus', fill: '#DC2626', stroke: '#FFFFFF', zIndex: 470,
    tooltip: ({ name, type }) => name ? [name, healthcareType(type)] : [healthcareType(type)],
  }),
  transit: amenityLayer({
    label: 'Transit stops', shape: 'circle', fill: '#0F766E', stroke: '#FFFFFF', markerSize: 10, zIndex: 440,
    tooltip: ({ name }) => [name || 'Transit stop'],
  }),
  community: amenityLayer({
    label: 'Community spaces', shape: 'square', fill: '#2563EB', stroke: '#172554', zIndex: 460,
    tooltip: ({ name, description }) => [name || description || 'Community space'],
  }),
  childcare: amenityLayer({
    label: 'Childcare', shape: 'circle', fill: '#FACC15', stroke: '#713F12', zIndex: 450,
    tooltip: ({ name }) => [name || 'Childcare'],
  }),
}
