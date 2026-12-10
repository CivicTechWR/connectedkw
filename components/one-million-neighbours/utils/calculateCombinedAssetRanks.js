// Rank areas into three access tiers (1 = most access, 2 = average, 3 = least) from the assets ticked in the table.
//
// Every boundary level (municipalities, wards, ADAs, planning areas, DAs) is ranked the same way, separately from
// the other levels: each area's scores for the selected assets are averaged into a combined metric, the areas are
// sorted by it, and the top, middle and bottom thirds become tiers 1, 2 and 3.
//
// The scores are used as the data provides them. The DA scores are z-scores across all DAs (mean 0, standard
// deviation 1 for every asset). At the other levels the scores aren't re-standardized, so how spread out they are
// differs from asset to asset, and the assets that vary most between areas count for more in the combined metric.

import { SCORE_FIELDS } from '../boundaryLevels'

// Asset keys, in the order their scores are added up
export const ASSET_KEYS = Object.keys(SCORE_FIELDS)

// filters is the table's ticked assets, e.g. { parks: true, schools: false, ... }
// getScore(area, key) returns the area's score for one asset
// Returns copies of the areas, sorted from most to least access, with combined_metric and combined_rank added
export function rankByCombinedMetric(areas, filters, getScore) {
    // With fewer than 2 areas there is nothing to compare, so everything is in the first group
    if (areas.length < 2) {
        return areas.map((area) => ({ ...area, combined_rank: 1 }));
    }

    // The combined metric is the average of the scores. An asset that isn't selected counts as 0,
    // so it doesn't move the combined metric. Dividing by the full number of assets doesn't change the order.
    const scoredAreas = areas.map(area => {
        const total = ASSET_KEYS.reduce((sum, key) => sum + (filters[key] ? getScore(area, key) : 0), 0);
        return { ...area, combined_metric: Math.round(total / ASSET_KEYS.length * 1000000) / 1000000 };
    });

    // Sort in descending order (highest combined_metric first)
    const sortedAreas = scoredAreas.sort((a, b) => b.combined_metric - a.combined_metric);

    const combined_metric_max = sortedAreas[0].combined_metric;
    const combined_metric_min = sortedAreas[sortedAreas.length - 1].combined_metric;
    const combined_metric_range = combined_metric_max - combined_metric_min;
    const getRankFromMetric = (combined_metric, index) => {
        // The lowest-scoring area always goes in the 3rd group
        const combined_metric_percent = (combined_metric - combined_metric_min) / combined_metric_range * 100;
        if (combined_metric_percent === 0) return 3;

        // Otherwise group them by their sorted position:
        // top third in group 1, middle third in group 2, bottom third in group 3
        if (index < (sortedAreas.length / 3)) {
            return 1;
        } else if (index < (sortedAreas.length / 3 * 2)) {
            return 2;
        } else {
            return 3;
        }
    }

    return sortedAreas.map((area, index) => ({
        ...area,
        combined_rank: getRankFromMetric(area.combined_metric, index),
    }));
}

// An area's score for one asset. A missing score counts as 0, i.e. as the regional average for that asset.
const readScore = (area, key) => {
    const value = area[SCORE_FIELDS[key]];
    if (value === null || value === undefined || value === '') return 0;
    return Number.isFinite(Number(value)) ? Number(value) : 0;
};

// An area's score for each asset, keyed by asset, e.g. { parks: 1.2, schools: -0.3, ... }, as the ranking reads
// them. The table and the map's neighbourhood popups show these.
export const areaScores = (area) => Object.fromEntries(ASSET_KEYS.map(key => [key, readScore(area, key)]));

// Rank the areas of one boundary level. Each area needs the score columns in SCORE_FIELDS.
//
// Returns copies of the areas, sorted from most to least access, with combined_metric and combined_rank added,
// and scores: from areaScores
export default function calculateAreaRanks(filters, areas) {
    const scoredAreas = areas.map(area => ({
        ...area,
        scores: areaScores(area),
    }));

    return rankByCombinedMetric(scoredAreas, filters, (area, key) => area.scores[key]);
}
