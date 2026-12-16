// The boundary levels the map can be ranked and coloured by, and the service scores they all share.
//
// Each boundary dataset names its ID and name fields differently. When the data is loaded, every area is given
// the same `level`, `id`, `name` and `subtitle` properties from the functions below, so the map, ranking and
// selection code can treat every level the same way. IDs are only unique within a level (ADA 35300002 and
// DA 35300002 both exist), so an area is identified by its level and ID together.

// The 2025 score column each sidebar service reads. All the boundary datasets use the same column names.
export const SCORE_FIELDS = {
    parks: 'green_space_score_2025',
    schools: 'school_score_2025',
    libraries: 'library_score_2025',
    health: 'health_score_2025',
    transit: 'transit_score_2025',
    community_spaces: 'community_score_2025',
    childcare: 'child_care_score_2025',
}

// In the order the layer control lists them, largest areas first.
// shortLabel is shown on the Boundaries button when the list is collapsed on a phone.
// coverageNote is shown in the legend for levels that don't cover the whole region.
export const BOUNDARY_LEVELS = {
    csd: {
        label: 'Municipalities',
        shortLabel: 'Municipalities',
        legendTitle: 'Access ranking (Municipalities)',
        coverageNote: 'Cities and townships in Waterloo Region',
        getId: area => area.CSDUID,
        getName: area => area.CSDNAME,
    },
    wards: {
        label: 'Wards',
        shortLabel: 'Wards',
        legendTitle: 'Access ranking (Wards)',
        coverageNote: 'Municipal wards in Waterloo Region',
        // e.g. "Cambridge Ward 1", which already includes the city
        getId: area => area.WARD,
        getName: area => area.WARD,
    },
    ada: {
        label: 'Aggregate Dissemination Areas',
        shortLabel: 'ADAs',
        legendTitle: 'Access ranking (ADAs)',
        coverageNote: 'Blocks of approx. 5k-15k people, defined by Statistics Canada',
        getId: area => area.ADAUID,
        // e.g. "Breslau, Bloomingdale, Maryhill"
        getName: area => area.name || `Aggregate dissemination area ${area.ADAUID}`,
    },
    planning: {
        label: 'Planning Areas',
        shortLabel: 'Planning Areas',
        legendTitle: 'Access ranking (Planning Areas)',
        coverageNote: 'Cities and township settlement areas only',
        // Each city defines its own, e.g. "Kitchener Planning Community". NAME is unique across all of them.
        getId: area => area.NAME,
        getName: area => area.NAME,
        getSubtitle: area => area.TYPE,
    },
    da: {
        label: 'Dissemination Areas',
        shortLabel: 'DAs',
        legendTitle: 'Access ranking (DAs)',
        coverageNote: 'Blocks of approx. 400-700 people, defined by Statistics Canada',
        getId: area => area.DAUID,
        getName: area => `Dissemination area ${area.DAUID}`,
        getSubtitle: area => area.city,
    },
}

// The level the map shows first
export const DEFAULT_LEVEL = 'wards'

// Identifies an area feature across all the levels
export const areaKey = (feature) => `${feature.properties.level}:${feature.properties.id}`
