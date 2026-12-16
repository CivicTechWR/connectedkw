// Unit tests for the access-tier ranking of each boundary level. Run with: npm run test:rank
// They use small made-up areas, so the expected values can be worked out by hand.

import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import calculateAreaRanks, { ASSET_KEYS, rankByCombinedMetric } from '../calculateCombinedAssetRanks'
import { SCORE_FIELDS } from '../../boundaryLevels'

const allSelected = Object.fromEntries(ASSET_KEYS.map(key => [key, true]))
const onlySelected = (...keys) => Object.fromEntries(ASSET_KEYS.map(key => [key, keys.includes(key)]))

const rankById = (ranked) => Object.fromEntries(ranked.map(area => [area.id, area.combined_rank]))

describe('rankByCombinedMetric', () => {
  const byScore = (area, key) => area.scores[key]
  const areaWith = (id, score) => ({ id, scores: Object.fromEntries(ASSET_KEYS.map(key => [key, score])) })

  it('splits sorted areas into top, middle and bottom thirds', () => {
    const areas = [1, 6, 3, 5, 2, 4].map(score => areaWith(`area${score}`, score))
    const ranked = rankByCombinedMetric(areas, allSelected, byScore)

    assert.deepEqual(ranked.map(a => a.id), ['area6', 'area5', 'area4', 'area3', 'area2', 'area1'])
    assert.deepEqual(ranked.map(a => a.combined_rank), [1, 1, 2, 2, 3, 3])
  })

  it('averages the selected scores over all seven assets', () => {
    const area = { id: 'a', scores: { ...areaWith('', 0).scores, parks: 3.5, schools: 3.5 } }
    const other = areaWith('b', 0)
    const [first] = rankByCombinedMetric([area, other], allSelected, byScore)

    assert.equal(first.id, 'a')
    assert.equal(first.combined_metric, 1) // (3.5 + 3.5) / 7
  })

  it('treats unselected assets as 0', () => {
    const goodParks = { id: 'parks', scores: { ...areaWith('', 0).scores, parks: 2, schools: -5 } }
    const goodSchools = { id: 'schools', scores: { ...areaWith('', 0).scores, parks: -1, schools: 10 } }
    const ranked = rankByCombinedMetric([goodSchools, goodParks], onlySelected('parks'), byScore)

    assert.deepEqual(ranked.map(a => a.id), ['parks', 'schools'])
  })

  it('always puts the lowest-scoring area in the bottom tier', () => {
    // With 2 areas the second is at index 1, which is still in the top third by position
    const ranked = rankByCombinedMetric([areaWith('high', 1), areaWith('low', 0)], allSelected, byScore)
    assert.deepEqual(rankById(ranked), { high: 1, low: 3 })
  })

  it('puts a single area in the top tier', () => {
    assert.equal(rankByCombinedMetric([areaWith('only', 0)], allSelected, byScore)[0].combined_rank, 1)
  })
})

describe('calculateAreaRanks', () => {
  // An area with a score of 0 for every asset unless overridden (keys are asset keys)
  const area = (id, scores = {}) => ({
    id,
    ...Object.fromEntries(ASSET_KEYS.map(key => [SCORE_FIELDS[key], scores[key] ?? 0])),
  })

  it('reads the 2025 score column for each asset', () => {
    assert.deepEqual(SCORE_FIELDS, {
      parks: 'green_space_score_2025',
      schools: 'school_score_2025',
      libraries: 'library_score_2025',
      health: 'health_score_2025',
      transit: 'transit_score_2025',
      community_spaces: 'community_score_2025',
      childcare: 'child_care_score_2025',
    })
  })

  it('ranks areas by their scores for the selected assets', () => {
    const areas = [
      area('low', { parks: -1 }),
      area('high', { parks: 2 }),
      area('mid', { parks: 0.5 }),
    ]
    assert.deepEqual(rankById(calculateAreaRanks(onlySelected('parks'), areas)), { high: 1, mid: 2, low: 3 })
  })

  it('uses the scores as provided, so an asset that varies more between areas counts for more', () => {
    // Parks scores are 4x as spread out as transit scores, in the opposite order, so parks decide the order
    const areas = [
      area('transit', { parks: -2, transit: 0.5 }),
      area('middle', { parks: 0, transit: 0 }),
      area('parks', { parks: 2, transit: -0.5 }),
    ]
    assert.deepEqual(
      rankById(calculateAreaRanks(onlySelected('parks', 'transit'), areas)),
      { parks: 1, middle: 2, transit: 3 },
    )
  })

  it('returns each asset\'s score as provided, which the table shows', () => {
    const areas = [
      area('a', { parks: 1.25, schools: -0.5 }),
      { ...area('b'), [SCORE_FIELDS.schools]: null },
    ]
    const byId = Object.fromEntries(calculateAreaRanks(allSelected, areas).map(a => [a.id, a.scores]))

    assert.equal(byId.a.parks, 1.25)
    assert.equal(byId.a.schools, -0.5)
    assert.equal(byId.b.schools, 0)
    assert.deepEqual(Object.keys(byId.a), ASSET_KEYS)
  })

  it('includes childcare when it is selected', () => {
    const areas = [area('less', { childcare: -1 }), area('more', { childcare: 1 })]
    assert.deepEqual(rankById(calculateAreaRanks(onlySelected('childcare'), areas)), { more: 1, less: 3 })
  })

  it('treats a missing score as 0, the regional average', () => {
    const areas = [
      { ...area('missing'), [SCORE_FIELDS.parks]: null },
      area('above', { parks: 1 }),
      area('below', { parks: -1 }),
    ]
    assert.deepEqual(rankById(calculateAreaRanks(onlySelected('parks'), areas)), { above: 1, missing: 2, below: 3 })
  })

  it('keeps the original area fields', () => {
    const [first] = calculateAreaRanks(allSelected, [{ ...area('a'), name: 'Alpha' }, area('b')])
    assert.equal(first.name, 'Alpha')
    assert.equal(typeof first[SCORE_FIELDS.parks], 'number')
  })
})
