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
const capitalize = (text) => text.charAt(0).toUpperCase() + text.slice(1)
const healthcareType = (type) => HEALTHCARE_TYPES[type] || (type ? capitalize(type.replace(/_/g, ' ')) : 'Healthcare')

// How far the healthcare data counts the nearby population, by type
const HEALTHCARE_REACH = {
  hospital: 'within 3 km',
  ambulance_station: 'within a 6-minute drive',
}

// The childcare data's program options, shortened
const CHILDCARE_PROGRAMS = {
  'Full Day(6 hours or more in a day)': 'Full day (6+ hours)',
  'Half day(Less than 6 hours in a day)': 'Half day (under 6 hours)',
}

// The transit data's yes/no fields for a stop's features. Only the confirmed ones are listed: "no" most likely
// means nobody has recorded it in OpenStreetMap, rather than that the stop doesn't have one.
const TRANSIT_FEATURES = [
  ['shelter_confirmed', 'shelter'],
  ['bench_confirmed', 'bench'],
  ['light_confirmed', 'light'],
  ['bin_confirmed', 'bin'],
]

// "a", "a and b", "a, b and c"
const listOf = (items) => items.length > 1 ? `${items.slice(0, -1).join(', ')} and ${items.at(-1)}` : items.join('')

// A population estimate with thousands separators, e.g. 2,854. Null when the place has no figure.
const formatCount = (count) => {
  if (count === null || count === undefined || count === '') return null
  const number = Number(count)
  return Number.isFinite(number) ? number.toLocaleString('en-CA') : null
}

// The nearby population lines. The figures are estimates, so they're shown as they are but labelled as approximate.
const peopleWithin = (count, reach) => formatCount(count) && `Approximately ${formatCount(count)} people live ${reach}`
const childrenWithin = (count, age, reach) => formatCount(count) && `Approximately ${formatCount(count)} children under ${age} live ${reach}`

// "Language: English", or "Languages: English, French"
const languageLine = (language) => language && `${language.includes(',') ? 'Languages' : 'Language'}: ${capitalize(language)}`

// The parks layer's hover label, alongside the amenity layers' below
export const parkTooltip = ({ name, nearby_population_2025_estimate }) => [
  name || 'Park',
  peopleWithin(nearby_population_2025_estimate, 'within 400 m'),
].filter(Boolean)

// label: the name in the layer control
// zIndex: the layer's pane, above the boundaries (410) and parks (430). Later layers draw on top, so the many small
//   transit stops sit underneath everything else.
// tooltip: the lines shown on hover, from a feature's properties, with the first in bold. Some places have no name,
//   so they fall back to what kind of place it is. Lines the place has no data for are left out.
const amenityLayer = ({ label, shape, fill, stroke, markerSize = 16, zIndex, tooltip }) => {
  const iconSvg = (size) => `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 14 14" fill="${fill}" stroke="${stroke}" stroke-width="1.5" stroke-linejoin="round">${MARKER_SHAPES[shape]}</svg>`
  return {
    label,
    controlName: `<span style="display:inline-flex;align-items:center;gap:4px">${iconSvg(14)}${label}</span>`,
    markerHtml: iconSvg(markerSize),
    markerSize,
    zIndex,
    tooltip: (properties) => tooltip(properties).filter(Boolean),
  }
}

// In the same order as the services in the table
export const AMENITY_LAYERS = {
  schools: amenityLayer({
    label: 'Schools', shape: 'diamond', fill: '#EA580C', stroke: '#431407', zIndex: 490,
    tooltip: (p) => [
      p.name || 'School',
      p.operator,
      languageLine(p.language),
      childrenWithin(p.nearby_children_under_20_2025_estimate, 20, 'within 1 km'),
    ],
  }),
  libraries: amenityLayer({
    label: 'Libraries', shape: 'triangle', fill: '#7C3AED', stroke: '#2E1065', zIndex: 480,
    tooltip: (p) => [
      p.name || 'Library',
      peopleWithin(p.nearby_population_2025_estimate, 'within 2.5 km'),
    ],
  }),
  health: amenityLayer({
    label: 'Healthcare', shape: 'plus', fill: '#DC2626', stroke: '#FFFFFF', zIndex: 470,
    tooltip: (p) => [
      p.name || healthcareType(p.type),
      p.name && healthcareType(p.type),
      peopleWithin(p.nearby_population_2025_estimate, HEALTHCARE_REACH[p.type] || 'within 1 km'),
    ],
  }),
  transit: amenityLayer({
    label: 'Transit stops', shape: 'circle', fill: '#0F766E', stroke: '#FFFFFF', markerSize: 10, zIndex: 440,
    tooltip: (p) => {
      const confirmed = TRANSIT_FEATURES.filter(([field]) => p[field] === true).map(([, feature]) => feature)
      const walk = formatCount(p.pedestrian_commuters_2025_estimate)
      const transit = formatCount(p.transit_commuters_2025_estimate)
      return [
        p.name || 'Transit stop',
        // Some stops have two operators, separated by a semicolon
        [p.operator?.split(';').join(', '), p.light_rail === 'yes' && 'ION light rail'].filter(Boolean).join(' · '),
        p.nearby_routes && `${p.nearby_routes.includes(',') ? 'Routes' : 'Route'} ${p.nearby_routes}`,
        confirmed.length > 0 && `${capitalize(listOf(confirmed))} confirmed`,
        walk && transit && `Approximately ${walk} pedestrian and ${transit} transit commuters live within 400 m`,
      ]
    },
  }),
  community: amenityLayer({
    label: 'Community spaces', shape: 'square', fill: '#2563EB', stroke: '#172554', zIndex: 460,
    tooltip: (p) => [
      p.name || (p.description && capitalize(p.description)) || 'Community space',
      p.name && p.description && capitalize(p.description),
      peopleWithin(p.nearby_population_2025_estimate, 'within 1 km'),
    ],
  }),
  childcare: amenityLayer({
    label: 'Childcare', shape: 'circle', fill: '#FACC15', stroke: '#713F12', zIndex: 450,
    tooltip: (p) => [
      p.name || 'Childcare',
      p.program_options && `Programs: ${p.program_options.split(/,\s*/).map(option => CHILDCARE_PROGRAMS[option] || option).join(', ')}`,
      languageLine(p.language),
      childrenWithin(p.nearby_children_under_10_2025_estimate, 10, 'within 1 km'),
    ],
  }),
}
