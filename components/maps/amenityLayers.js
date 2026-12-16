// The amenity point layers in the map's "Services" control, keyed like the `amenities` data in
// getOneMillionNeighboursData.js. Each layer has its own drawing as well as its own colour, so the layers can
// still be told apart by colour-blind visitors and where markers overlap. The same marker appears beside the
// layer's name in the control.

// Drawings on a 20×20 grid, for inside a round badge. c is the badge's colour, for the cut-outs (a door, a window,
// a book's spine); g is the drawing's colour.
const DRAWINGS = {
  schoolhouse: (c, g) => `<path d="M10 3.4 15.9 8.1H14.5V15.4H5.5V8.1H4.1Z" fill="${g}"/><rect x="8.75" y="11.3" width="2.5" height="4.1" fill="${c}"/><circle cx="10" cy="8.7" r="1.15" fill="${c}"/>`,
  book: (c, g) => `<path d="M10 6.3C8.3 5.1 6.2 4.8 4.1 5.2V14.7C6.2 14.3 8.3 14.6 10 15.8 11.7 14.6 13.8 14.3 15.9 14.7V5.2C13.8 4.8 11.7 5.1 10 6.3Z" fill="${g}"/><path d="M10 6.6V15.3" stroke="${c}" stroke-width="1.1"/>`,
  medicalCross: (c, g) => `<path d="M8.2 4.6H11.8V8.2H15.4V11.8H11.8V15.4H8.2V11.8H4.6V8.2H8.2Z" fill="${g}"/>`,
  twoPeople: (c, g) => `<circle cx="7.2" cy="7.4" r="1.8" fill="${g}"/><path d="M4.3 15.3C4.3 12.6 5.5 10.9 7.2 10.9 7.9 10.9 8.5 11.2 9 11.7 8.2 12.8 7.8 14 7.8 15.3Z" fill="${g}"/><circle cx="11.9" cy="6.6" r="2.1" fill="${g}"/><path d="M8.6 15.5C8.6 12.3 10 10.3 11.9 10.3S15.2 12.3 15.2 15.5Z" fill="${g}"/>`,
  child: (c, g) => `<circle cx="10" cy="5.5" r="2.2" fill="${g}"/><path d="M7.6 8.7H12.4L13.1 12.4H11.7V15.9H10.55V13.1H9.45V15.9H8.3V12.4H6.9Z" fill="${g}"/><path d="M7.8 9.2 5.3 11.3M12.2 9.2 14.7 11.3" stroke="${g}" stroke-width="1.4" stroke-linecap="round"/>`,
}

// A drawing in a round badge with a darker ring, at any size in pixels
const badgeIcon = ({ drawing, fill, ring, ink = '#FFFFFF' }) => (size) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 20 20"><circle cx="10" cy="10" r="9.1" fill="${fill}" stroke="${ring}" stroke-width="1.3"/>${DRAWINGS[drawing](fill, ink)}</svg>`

// A white dot in a thick ring, like a station on a transit map. Kept small, since there are thousands of stops.
const stationRingIcon = ({ colour }) => (size) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 20 20"><circle cx="10" cy="10" r="6.9" fill="#FFFFFF" stroke="${colour}" stroke-width="4.6"/></svg>`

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
// icon: draws the layer's marker at a given size in pixels (badgeIcon or stationRingIcon)
// markerSize: the marker's size on the map; the control shows it at 14px
// zIndex: the layer's pane, above the boundaries (410) and parks (430). Later layers draw on top, so the many small
//   transit stops sit underneath everything else.
// tooltip: the lines shown on hover, from a feature's properties, with the first in bold. Some places have no name,
//   so they fall back to what kind of place it is. Lines the place has no data for are left out.
const amenityLayer = ({ label, icon, markerSize = 20, zIndex, tooltip }) => {
  return {
    label,
    controlName: `<span style="display:inline-flex;align-items:center;gap:4px">${icon(14)}${label}</span>`,
    markerHtml: icon(markerSize),
    markerSize,
    zIndex,
    tooltip: (properties) => tooltip(properties).filter(Boolean),
  }
}

// In the same order as the services in the table
export const AMENITY_LAYERS = {
  schools: amenityLayer({
    label: 'Schools', zIndex: 490,
    icon: badgeIcon({ drawing: 'schoolhouse', fill: '#EA580C', ring: '#9A3412' }),
    tooltip: (p) => [
      p.name || 'School',
      p.operator,
      languageLine(p.language),
      childrenWithin(p.nearby_children_under_20_2025_estimate, 20, 'within 1 km'),
    ],
  }),
  libraries: amenityLayer({
    label: 'Libraries', zIndex: 480,
    icon: badgeIcon({ drawing: 'book', fill: '#7C3AED', ring: '#4C1D95' }),
    tooltip: (p) => [
      p.name || 'Library',
      peopleWithin(p.nearby_population_2025_estimate, 'within 2.5 km'),
    ],
  }),
  health: amenityLayer({
    label: 'Healthcare', zIndex: 470,
    // The dark ring keeps the red badge distinct on the red "Least access" areas
    icon: badgeIcon({ drawing: 'medicalCross', fill: '#DC2626', ring: '#7F1D1D' }),
    tooltip: (p) => [
      p.name || healthcareType(p.type),
      p.name && healthcareType(p.type),
      peopleWithin(p.nearby_population_2025_estimate, HEALTHCARE_REACH[p.type] || 'within 1 km'),
    ],
  }),
  transit: amenityLayer({
    // ION light rail stops look the same as bus stops; their label says ION light rail
    label: 'Transit stops', markerSize: 12, zIndex: 440,
    icon: stationRingIcon({ colour: '#0F766E' }),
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
    label: 'Community spaces', zIndex: 460,
    icon: badgeIcon({ drawing: 'twoPeople', fill: '#2563EB', ring: '#1E3A8A' }),
    tooltip: (p) => [
      p.name || (p.description && capitalize(p.description)) || 'Community space',
      p.name && p.description && capitalize(p.description),
      peopleWithin(p.nearby_population_2025_estimate, 'within 1 km'),
    ],
  }),
  childcare: amenityLayer({
    label: 'Childcare', zIndex: 450,
    // Fuchsia rather than yellow, which was too close to the yellow "Average access" areas
    icon: badgeIcon({ drawing: 'child', fill: '#C026D3', ring: '#701A75' }),
    tooltip: (p) => [
      p.name || 'Childcare',
      p.program_options && `Programs: ${p.program_options.split(/,\s*/).map(option => CHILDCARE_PROGRAMS[option] || option).join(', ')}`,
      languageLine(p.language),
      childrenWithin(p.nearby_children_under_10_2025_estimate, 10, 'within 1 km'),
    ],
  }),
}
