import {
    getAggregateDisseminationAreas,
    getCensusSubdivisions,
    getChildcare,
    getCommunitySpaces,
    getDisseminationAreas,
    getHealthcare,
    getLibraries,
    getParks,
    getPlanningBoundaries,
    getSchools,
    getTransit,
    getWards,
} from 'integrations/directus';

// Everything OneMillionNeighboursComponent needs. The main page and the embed both load their data here,
// so the embed can't fall behind when the map gets new data.
export default async function getOneMillionNeighboursData() {
    const [
        censusSubdivisions, wards, aggregateDisseminationAreas, planningBoundaries, disseminationAreas,
        parks, childcare, community, health, libraries, schools, transit,
    ] = await Promise.all([
        getCensusSubdivisions(),
        getWards(),
        getAggregateDisseminationAreas(),
        getPlanningBoundaries(),
        getDisseminationAreas(),
        getParks(),
        getChildcare(),
        getCommunitySpaces(),
        getHealthcare(),
        getLibraries(),
        getSchools(),
        getTransit(),
    ]);

    return {
        // Keyed by the levels in boundaryLevels.js
        boundaries: {
            csd: censusSubdivisions,
            wards,
            ada: aggregateDisseminationAreas,
            planning: planningBoundaries,
            da: disseminationAreas,
        },
        parks,
        // Keyed by the layers in components/maps/amenityLayers.js
        amenities: { childcare, community, health, libraries, schools, transit },
    };
}
