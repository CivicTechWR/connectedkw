'use client'

import { useState, useMemo, useEffect, useRef } from "react";

import DisseminationAreaMap from "components/maps/DisseminationAreaMap";
import calculateAreaRanks from "components/one-million-neighbours/utils/calculateCombinedAssetRanks";
import OneMillionNeighboursLayout from "components/one-million-neighbours/OneMillionNeighboursLayout";
import AssetFilters from "components/one-million-neighbours/AssetFilters";
import OneMillionNeighboursTable from "components/one-million-neighbours/OneMillionNeighboursTable";
import { BOUNDARY_LEVELS, areaKey } from "components/one-million-neighbours/boundaryLevels";

// The services neighbourhoods can be ranked by, in the order the table lists them.
// Each key has a score column in SCORE_FIELDS (boundaryLevels.js)
const ASSET_TYPES = [
    { key: 'parks', label: 'Green Space' },
    { key: 'schools', label: 'Schools' },
    { key: 'libraries', label: 'Libraries' },
    { key: 'health', label: 'Healthcare' },
    { key: 'transit', label: 'Transit' },
    { key: 'community_spaces', label: 'Community Spaces' },
    { key: 'childcare', label: 'Childcare' },
];

// Directus rows carry their GeoJSON geometry in a `geometry` field; every other field becomes a feature property
const toFeatureCollection = (rows) => ({
    "type": "FeatureCollection",
    "features": rows.map(({ geometry, ...properties }) => ({
        "type": "Feature",
        "properties": properties,
        "geometry": geometry,
    })),
})

// The same for one boundary level's areas, which also get the `level`, `id`, `name` and `subtitle` properties
// described in boundaryLevels.js
const toAreaFeatureCollection = (rows, level) => {
    const { getId, getName, getSubtitle } = BOUNDARY_LEVELS[level]
    return {
        "type": "FeatureCollection",
        "features": rows.map(({ geometry, ...properties }) => ({
            "type": "Feature",
            "properties": {
                ...properties,
                level,
                id: getId(properties),
                name: getName(properties),
                subtitle: getSubtitle ? getSubtitle(properties) : null,
            },
            "geometry": geometry,
        })),
    }
}

// The "Combined selection" column: each asset's score averaged over the selected neighbourhoods, weighted by
// their 2025 population, so a neighbourhood with more people counts for more
const averageScores = (regions) => {
    const totalPopulation = regions.reduce((sum, region) => sum + region.population, 0)
    return Object.fromEntries(ASSET_TYPES.map(({ key }) => [
        key,
        totalPopulation > 0
            ? regions.reduce((sum, region) => sum + region.scores[key] * region.population, 0) / totalPopulation
            : regions.reduce((sum, region) => sum + region.scores[key], 0) / regions.length,
    ]))
}

// boundaries: each level's rows from Directus, keyed by the levels in boundaryLevels.js
// amenities: each amenity layer's points from Directus, keyed by the layers in components/maps/amenityLayers.js
export default function OneMillionNeighboursComponent({ boundaries, parks, amenities }) {
    // Every service counts towards the ranking to start
    const [selectedAssets, setSelectedAssets] = useState(() => Object.fromEntries(ASSET_TYPES.map(({ key }) => [key, true])));
    // The area features selected on the map
    const [selectedAreas, setSelectedAreas] = useState([]);
    // The detailed comparison table below the map stays hidden until it's opened from the sidebar
    const [isComparisonOpen, setIsComparisonOpen] = useState(false);
    const comparisonRef = useRef(null);

    // Opening the table scrolls down to it, since it's below the map and could otherwise go unnoticed
    useEffect(() => {
        if (isComparisonOpen) {
            comparisonRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
    }, [isComparisonOpen]);

    const handleAssetToggle = (key) => {
        setSelectedAssets({
            ...selectedAssets,
            [key]: !selectedAssets[key]
        });
    };

    // The map's GeoJSON layers keep the data they were created with, so these are only built when the data changes
    const areas = useMemo(() => Object.fromEntries(
        Object.keys(BOUNDARY_LEVELS)
            .filter(level => boundaries?.[level])
            .map(level => [level, toAreaFeatureCollection(boundaries[level], level)])
    ), [boundaries])
    const parksGeoJSON = useMemo(() => toFeatureCollection(parks), [parks])
    const amenitiesGeoJSON = useMemo(() => Object.fromEntries(
        Object.entries(amenities ?? {}).map(([key, rows]) => [key, toFeatureCollection(rows)])
    ), [amenities])

    // Each level's areas by id, ranked separately from the other levels, with the access tier the map colours
    // them by and the scores the table shows
    const rankedAreas = useMemo(() => Object.fromEntries(
        Object.entries(areas).map(([level, collection]) => [
            level,
            new Map(
                calculateAreaRanks(selectedAssets, collection.features.map(feature => feature.properties))
                    .map(area => [area.id, area])
            ),
        ])
    ), [areas, selectedAssets])

    // Each level's access tier (1, 2 or 3) by area id
    const rankings = useMemo(() => Object.fromEntries(
        Object.entries(rankedAreas).map(([level, byId]) => [
            level,
            Object.fromEntries([...byId].map(([id, area]) => [id, area.combined_rank])),
        ])
    ), [rankedAreas])

    // A table column for each neighbourhood selected on the map
    const selectedRegions = selectedAreas.map(feature => {
        const { level, id, name, subtitle, population_2025_estimate } = feature.properties
        return {
            key: areaKey(feature),
            name,
            subtitle,
            population: Number(population_2025_estimate) || 0,
            scores: rankedAreas[level]?.get(id)?.scores ?? {},
        }
    })
    const selectionScores = selectedRegions.length > 1 ? averageScores(selectedRegions) : null

    return (
      <>
          <OneMillionNeighboursLayout
            sidebar={
                <AssetFilters
                  assetTypes={ASSET_TYPES}
                  selectedAssets={selectedAssets}
                  onAssetToggle={handleAssetToggle}
                  selectedAreaCount={selectedAreas.length}
                  isComparisonOpen={isComparisonOpen}
                  onComparisonToggle={() => setIsComparisonOpen(!isComparisonOpen)}
                />
            }
          >
              <DisseminationAreaMap
                areas={areas}
                rankings={rankings}
                parksGeojson={parksGeoJSON}
                amenitiesGeojson={amenitiesGeoJSON}
                assetTypes={ASSET_TYPES}
                selectedAssets={selectedAssets}
                selectedAreas={selectedAreas}
                setSelectedAreas={setSelectedAreas}
              />
          </OneMillionNeighboursLayout>

          <div id="detailed-comparison" ref={comparisonRef} hidden={!isComparisonOpen}>
              {isComparisonOpen && (
                <OneMillionNeighboursTable
                  assetTypes={ASSET_TYPES}
                  selectedAssets={selectedAssets}
                  onAssetToggle={handleAssetToggle}
                  selectedRegions={selectedRegions}
                  selectionScores={selectionScores}
                />
              )}
          </div>
      </>
    );
}
