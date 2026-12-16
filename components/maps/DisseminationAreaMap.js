'use client'
import { useState, useMemo, useRef, useEffect, useCallback } from 'react'
import { createPortal } from 'react-dom'
import dynamic from 'next/dynamic'
import Legend from './LeafletMapLegend'
import { BOUNDARY_LEVELS, DEFAULT_LEVEL, areaKey } from 'components/one-million-neighbours/boundaryLevels'
import { AMENITY_LAYERS, parkTooltip } from './amenityLayers'
import findShownArea from './findShownArea'
import { NARROW_MAP_WIDTH, leftControlsWidth, topControlsHeight } from './controlsClearance'
import { areaScores } from 'components/one-million-neighbours/utils/calculateCombinedAssetRanks'
import { getScoreStyle, formatScore } from 'components/one-million-neighbours/scoreFormat'
import 'leaflet/dist/leaflet.css'

const MapContainer = dynamic(() => import('react-leaflet').then(mod => mod.MapContainer), { ssr: false })
const TileLayer = dynamic(() => import('react-leaflet').then(mod => mod.TileLayer), { ssr: false })
const GeoJSON = dynamic(() => import('react-leaflet').then(mod => mod.GeoJSON), { ssr: false })
const Pane = dynamic(() => import('react-leaflet').then(mod => mod.Pane), { ssr: false })
const TitledLayersControl = dynamic(() => import('./TitledLayersControl'), { ssr: false })
const AddressSearch = dynamic(() => import('./AddressSearch'), { ssr: false })
const LayersControlOverlay = dynamic(() => import('react-leaflet').then(mod => mod.LayersControl.Overlay), { ssr: false })
const LayersControlBaseLayer = dynamic(() => import('react-leaflet').then(mod => mod.LayersControl.BaseLayer), { ssr: false })


const MapControllerWrapper = dynamic(() => Promise.resolve(({ children }) => <>{children}</>), { ssr: false })

const categories = [
  { name: 1, color: '#00B88A', label: 'More access' },
  { name: 2, color: '#FFC800', label: 'Average access' },
  { name: 3, color: '#DB162F', label: 'Less access' }
]

// Waterloo Region's extent as [[south, west], [north, east]], measured from its municipal boundaries in
// December 2026, for if the municipalities don't load
const REGION_EXTENT_FALLBACK = [[43.267, -80.869], [43.690, -80.188]]

// The [[south, west], [north, east]] extent of a GeoJSON FeatureCollection of polygons
const geojsonExtent = (collection) => {
  let [south, west, north, east] = [Infinity, Infinity, -Infinity, -Infinity]
  const visit = (coordinates) => {
    if (typeof coordinates[0] === 'number') {
      const [lng, lat] = coordinates
      south = Math.min(south, lat); north = Math.max(north, lat)
      west = Math.min(west, lng); east = Math.max(east, lng)
    } else {
      coordinates.forEach(visit)
    }
  }
  collection.features.forEach(feature => feature.geometry && visit(feature.geometry.coordinates))
  return Number.isFinite(south) ? [[south, west], [north, east]] : REGION_EXTENT_FALLBACK
}

// An extent grown on every side by a fraction of its size
const padExtent = ([[south, west], [north, east]], fraction) => {
  const dLat = (north - south) * fraction
  const dLng = (east - west) * fraction
  return [[south - dLat, west - dLng], [north + dLat, east + dLng]]
}

// Areas are filled with their access tier's colour. The grey outline lets neighbouring areas in the same tier
// still be told apart, and selected areas get a darker, thicker outline and a stronger fill.
const areaStyle = (category, isSelected) => ({
  fillColor: category ? category.color : '#ccc',
  fillOpacity: isSelected ? 0.5 : 0.2,
  color: isSelected ? '#111827' : '#4B5563',
  weight: isSelected ? 3 : 1,
  opacity: isSelected ? 1 : 0.6,
})

// Applied on top of an area's style while the mouse is over it
const highlightStyle = (style) => ({
  fillOpacity: Math.max(style.fillOpacity, 0.4),
  weight: Math.max(style.weight, 2),
  opacity: 1,
})

const PARK_GREEN = '#166534'
const PARK_LIGHT_GREEN = '#bbf7d0'
const PARK_PATTERN_ID = 'park-trees-pattern'

// The park pattern's trees are tied to the ground (ParkTreesOnGround), so a park shows the same trees at every zoom
// and they grow as the map is zoomed in. The 16px pattern tile is drawn at its own size at this zoom, where it
// covers about 56 m: a typical neighbourhood park shows several trees.
const PARK_PATTERN_ZOOM = 15
// Zoomed further out, the trees would shrink below a pixel and shimmer, so the tile stops shrinking at 4px
// (from zoom 13 out). By then the trees read as a fine texture anyway.
const PARK_PATTERN_MIN_SCALE = 0.25
// A fixed point the pattern's tiles line up on, so the trees stay put on the ground between zoom levels
const PARK_PATTERN_ANCHOR = [43.45, -80.5]

const treePath = (x, y) => `M${x} ${y - 3}l2.5 4.5h-5zM${x - 0.5} ${y + 1.5}h1v1.5h-1z`

const parkStyle = {
  fillColor: `url(#${PARK_PATTERN_ID})`,
  fillOpacity: 0.9,
  color: PARK_GREEN,
  weight: 1,
  opacity: 1,
}

const treeIconSvg = (size) => `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 14 14"><circle cx="7" cy="7" r="6.5" fill="${PARK_LIGHT_GREEN}" stroke="${PARK_GREEN}"/><path d="${treePath(7, 7)}" fill="${PARK_GREEN}"/></svg>`

const parksLayerName = `<span style="display:inline-flex;align-items:center;gap:4px">${treeIconSvg(14)}Green space</span>`

// A park's or amenity marker's hover label, one line each, with the first in bold.
// Set as text rather than HTML, so names from the data can't add markup.
const tooltipContent = (lines) => {
  const content = document.createElement('div')
  // Leaflet's labels don't wrap, so a long line would make a very wide label, cut off at the edge of a phone's map.
  // These let lines wrap at a set width instead.
  Object.assign(content.style, { whiteSpace: 'normal', width: 'max-content', maxWidth: '16rem' })
  lines.forEach((line, index) => {
    const row = document.createElement('div')
    row.textContent = line
    if (index === 0) row.style.fontWeight = '600'
    content.appendChild(row)
  })
  return content
}

// Builds the markers for each amenity layer. Clicking a marker does nothing yet. Leaflet markers don't pass their
// clicks on to the map, so it doesn't clear the selected neighbourhoods either.
const AMENITY_POINT_TO_LAYER = Object.fromEntries(Object.entries(AMENITY_LAYERS).map(([key, { markerHtml, markerSize, tooltip }]) => [
  key,
  (feature, latlng) => {
    // Leaflet needs window, so it's only loaded here, once the map is rendering in the browser
    const L = require('leaflet')
    return L.marker(latlng, {
      icon: L.divIcon({ html: markerHtml, className: '', iconSize: [markerSize, markerSize] }),
      pane: `amenity-${key}`,
      // Otherwise each of the thousands of markers would be a stop when tabbing through the page
      keyboard: false,
    }).bindTooltip(() => tooltipContent(tooltip(feature.properties)), { direction: 'top', offset: [0, -markerSize / 2] })
  },
]))

// Parks show their hover label, following the mouse since parks can be large. They sit above the boundaries, so a
// click on a park is passed to the area underneath, the same as clicking the area itself: it selects the area and
// opens its popup.
// Leaflet has no public way to get a layer's map, so this uses its _map.
const onEachPark = (feature, layer) => {
  layer.bindTooltip(() => tooltipContent(parkTooltip(feature.properties)), { sticky: true, direction: 'top', offset: [0, -8] })
  layer.on('click', (e) => {
    findShownArea(layer._map, e.latlng)?.fire('click', { latlng: e.latlng })
  })
}

// The popup for a clicked neighbourhood: its name, the second line from boundaryLevels.js where it has one, its 2025
// population estimate, and its score for each service, formatted and coloured as in the comparison table.
// Services that aren't ticked in "Rank neighbourhoods by" are faded, as in the table, since they don't count
// towards the neighbourhood's colour. Built as text rather than HTML, so names from the data can't add markup.
// compact: smaller text and tighter rows, so the popup fits below the controls on a narrow map, e.g. a phone
const areaPopupContent = (feature, assetTypes, selectedAssets, compact) => {
  const element = (tag, className, text) => {
    const el = document.createElement(tag)
    el.className = className
    if (text !== undefined) el.textContent = text
    return el
  }
  const { name, subtitle, population_2025_estimate } = feature.properties
  const scores = areaScores(feature.properties)
  const rowPadding = compact ? 'py-0' : 'py-0.5'

  const content = element('div', compact ? 'text-xs' : 'text-sm')
  content.appendChild(element('div', `font-semibold leading-tight ${compact ? 'text-sm' : 'text-base'}`, name))
  if (subtitle) content.appendChild(element('div', 'text-gray-500', subtitle))
  const population = population_2025_estimate === null || population_2025_estimate === '' ? NaN : Number(population_2025_estimate)
  if (Number.isFinite(population)) {
    content.appendChild(element('div', compact ? 'text-xs text-gray-500 mt-0.5' : 'text-xs text-gray-500 mt-1', `2025 population estimate: ${population.toLocaleString('en-CA')}`))
  }

  const rows = element('tbody', '')
  assetTypes.forEach(({ key, label }) => {
    const row = element('tr', selectedAssets[key] ? '' : 'opacity-50 grayscale')
    row.appendChild(element('td', `pr-4 ${rowPadding}`, label))
    const scoreCell = element('td', `text-right ${rowPadding}`)
    scoreCell.appendChild(element('span', `inline-block min-w-[2.75rem] px-1 rounded text-center font-medium ${getScoreStyle(scores[key])}`, formatScore(scores[key])))
    row.appendChild(scoreCell)
    rows.appendChild(row)
  })
  const table = element('table', `w-full ${compact ? 'mt-0' : 'mt-0.5'}`)
  table.appendChild(rows)
  content.appendChild(table)

  content.appendChild(element('div', `text-xs text-gray-500 ${compact ? 'mt-1' : 'mt-2'}`, 'These scores measure service levels weighted by population. A score of 0 represents the Waterloo Region average.'))
  return content
}

// Opens a neighbourhood's popup where it was clicked, in place of any other popup, and returns it with whether
// it's compact. Leaflet closes it when the empty map is clicked.
const openAreaPopup = (map, feature, latlng, assetTypes, selectedAssets) => {
  const L = require('leaflet')
  const compact = map.getSize().x < NARROW_MAP_WIDTH
  // Closing a popup this one replaces first, so it brings the legend back before this one hides it
  map.closePopup()

  // On a narrow map the legend is the lowest of the controls across the top, so it's hidden while a popup is open
  // to leave room for the popup below the others. The popup's scores are coloured, so it isn't needed meanwhile.
  const legend = compact ? map.getContainer().querySelector('.legend-compact') : null
  if (legend) legend.style.display = 'none'

  const popup = L.popup({
    maxWidth: 280,
    // If the popup would open under the map's controls, the map moves it clear of them: beside the open Boundaries
    // and Amenities lists on a wide map, and below the controls across the top of a narrow one
    autoPanPaddingTopLeft: compact ? [10, topControlsHeight(map) + 10] : [leftControlsWidth(map) + 10, 10],
  })
      .setLatLng(latlng)
      .setContent(areaPopupContent(feature, assetTypes, selectedAssets, compact))
      .openOn(map)
  if (legend) popup.once('remove', () => { legend.style.display = '' })
  return { popup, compact }
}

const ParkPatternDefs = () => (
    <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true">
      <defs>
        <pattern id={PARK_PATTERN_ID} width="16" height="16" patternUnits="userSpaceOnUse">
          <rect width="16" height="16" fill={PARK_LIGHT_GREEN} />
          <path d={`${treePath(4, 4)}${treePath(12, 7)}${treePath(6, 12)}`} fill={PARK_GREEN} />
        </pattern>
      </defs>
    </svg>
)

// Scales and places the park pattern for the current zoom (see PARK_PATTERN_ZOOM). Leaflet draws the parks in
// pixel coordinates measured from a point that moves when the map zooms, so the pattern is moved to the same
// fixed point on the ground each time, and scaled by 2 for each zoom level.
function ParkTreesOnGround() {
  const { useMap } = require('react-leaflet')
  const map = useMap()

  useEffect(() => {
    const pattern = document.getElementById(PARK_PATTERN_ID)
    if (!pattern) return
    const update = () => {
      const scale = Math.max(2 ** (map.getZoom() - PARK_PATTERN_ZOOM), PARK_PATTERN_MIN_SCALE)
      const anchor = map.latLngToLayerPoint(PARK_PATTERN_ANCHOR)
      pattern.setAttribute('patternTransform', `translate(${anchor.x} ${anchor.y}) scale(${scale})`)
    }
    update()
    map.on('zoomend viewreset', update)
    return () => map.off('zoomend viewreset', update)
  }, [map])

  return null
}

// Clears the selection when the map itself is clicked, follows the boundary radio buttons in the layer control,
// and counts the ticked amenity layers (the only overlays) for the Amenities button
function MapController({ setSelectedAreas, featureClickedRef, lassoFinishedRef, setRankingLevel, setShownAmenityCount }) {
  const { useMapEvents } = require('react-leaflet')

  useMapEvents({
    click() {
      if (featureClickedRef.current || lassoFinishedRef.current) return
      setSelectedAreas([])
    },
    baselayerchange(e) {
      const level = Object.keys(BOUNDARY_LEVELS).find(key => BOUNDARY_LEVELS[key].label === e.name)
      if (level) {
        setRankingLevel(level)
        // The selected areas belong to the level that was just hidden
        setSelectedAreas([])
      }
    },
    overlayadd() {
      setShownAmenityCount(count => count + 1)
    },
    overlayremove() {
      setShownAmenityCount(count => count - 1)
    },
  })

  return null
}

// How far past the region's edge the map can be moved, as a fraction of the region's size (about 19 km north and
// south). The popup of a neighbourhood at the edge needs that room: Leaflet moves the map to fit the popup in, then
// moves it back inside these limits.
const REGION_MARGIN = 0.4

// The map zooms in half levels: each press of + or −, or double-click, is half a level, and the map can rest between
// whole levels. Map tiles are slightly softer at the half levels, since Leaflet stretches the nearest whole level's.
const ZOOM_STEP = 0.5

// Keeps the map on Waterloo Region: it can't be dragged far past the region, or zoomed out more than a whole level
// beyond showing all of it, where the region fills a bit under half the map. That zoom depends on the map's size, so
// it's worked out again when the map is resized.
function KeepToRegion({ regionExtent }) {
  const { useMap } = require('react-leaflet')
  const map = useMap()

  useEffect(() => {
    map.setMaxBounds(padExtent(regionExtent, REGION_MARGIN))
    const updateMinZoom = () => map.setMinZoom(map.getBoundsZoom(padExtent(regionExtent, 0.05)) - 1)
    updateMinZoom()
    map.on('resize', updateMinZoom)
    return () => {
      map.off('resize', updateMinZoom)
      map.setMaxBounds(null)
    }
  }, [map, regionExtent])

  return null
}

// The lasso button lets one freehand selection be drawn, then turns itself off.
// lassoFinishedRef: set briefly when a lasso is finished, so the click handlers ignore the click it ends with
function LassoSelection({ lassoEnabled, setLassoEnabled, setSelectedAreas, lassoFinishedRef }) {
  const { useMap } = require('react-leaflet')
  const map = useMap()
  const lassoRef = useRef(null)

  useEffect(() => {
    if (!map) return
    let isMounted = true

    import('leaflet').then((leafletModule) => {
      const L = leafletModule.default || leafletModule
      window.L = L

      import('leaflet-lasso').then(() => {
        if (!isMounted || !map) return

        if (!lassoRef.current) {
          lassoRef.current = L.lasso(map, { intersect: true })
        }

        const handleLassoFinished = (event) => {
          // Letting go of the mouse to finish the lasso also clicks whatever is under it. The lasso is already off
          // by the time that click arrives, so without this it would replace the lassoed areas with the one area
          // under the mouse, or clear them if it's over the empty map.
          lassoFinishedRef.current = true
          setTimeout(() => { lassoFinishedRef.current = false }, 50)

          const lassoedAreas = []
          const addArea = (layer) => {
            const feature = layer.feature
            // Only boundary areas have a level, so parks are skipped. Only the shown level is on the map.
            if (!feature?.properties?.level) return
            if (lassoedAreas.some(f => areaKey(f) === areaKey(feature))) return
            lassoedAreas.push(feature)
            layer.bringToFront()
          }

          event.layers.forEach(layer => {
            if (layer.feature) {
              addArea(layer)
            } else if (layer.eachLayer) {
              layer.eachLayer(addArea)
            }
          })

          if (lassoedAreas.length > 0) {
            setSelectedAreas(lassoedAreas)
          }
          setLassoEnabled(false)
        }

        map.on('lasso.finished', handleLassoFinished)
      })
    })

    return () => {
      isMounted = false
      if (map) {
        map.off('lasso.finished')
      }
    }
  }, [map, setLassoEnabled, setSelectedAreas, lassoFinishedRef])

  useEffect(() => {
    if (!map || !lassoRef.current) return

    if (lassoEnabled) {
      map.dragging.disable()
      map.getContainer().style.cursor = 'crosshair'
      lassoRef.current.enable()
    } else {
      map.dragging.enable()
      map.getContainer().style.cursor = ''
      lassoRef.current.disable()
    }
  }, [lassoEnabled, map])

  return null
}

// The map's top-right corner: the zoom buttons, with the `tools` buttons and a reset-view button to their left and
// the `legend` below. All three are added together so they always come in that order. The tools and legend are
// React content, rendered into Leaflet controls so they stack with the zoom buttons instead of overlapping them.
// regionExtent: what the reset-view button shows
function TopRightControls({ tools, legend, regionExtent }) {
  const { useMap } = require('react-leaflet')
  const useIsNarrowMap = require('./useIsNarrowMap').default
  const map = useMap()
  const isNarrow = useIsNarrowMap()
  const [containers, setContainers] = useState(null)

  useEffect(() => {
    const L = require('leaflet')
    const zoom = L.control.zoom({ position: 'topright' }).addTo(map)

    const addControl = (className, style = {}) => {
      const container = L.DomUtil.create('div', className)
      Object.assign(container.style, style)
      // Clicking or scrolling on the control shouldn't clear the selection or move the map
      L.DomEvent.disableClickPropagation(container)
      L.DomEvent.disableScrollPropagation(container)
      const control = L.control({ position: 'topright' })
      control.onAdd = () => container
      return control.addTo(map)
    }
    // Leaflet puts each control below the last; without `clear` the tools sit to the left of the zoom buttons instead
    const toolsControl = addControl('flex flex-row gap-2', { clear: 'none' })
    const legendControl = addControl('leaflet-bar')
    setContainers({ tools: toolsControl.getContainer(), legend: legendControl.getContainer() })

    return () => {
      zoom.remove()
      toolsControl.remove()
      legendControl.remove()
    }
  }, [map])

  // On a narrow map the legend is kept narrow (see LeafletMapLegend), so it stays clear of the Boundaries and
  // Amenities buttons on the left
  useEffect(() => {
    containers?.legend.classList.toggle('legend-compact', isNarrow)
  }, [containers, isNarrow])

  if (!containers) return null
  return (
      <>
        {createPortal(
            <>
              {tools}
              <button
                  onClick={() => map.fitBounds(regionExtent, {
                    // Beside the open Boundaries and Amenities lists, when the map is wide enough to leave room
                    paddingTopLeft: [leftControlsWidth(map) + 10, 10],
                    paddingBottomRight: [10, 10],
                  })}
                  title="Show the whole region"
                  aria-label="Show the whole region"
                  className="p-2 bg-white rounded shadow border-2 border-transparent text-gray-700 hover:bg-gray-100 transition-colors"
              >
                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="20" height="20" fill="none"
                     stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M3 10.5L12 3l9 7.5" />
                  <path d="M5 9.5V21h5v-6h4v6h5V9.5" />
                </svg>
              </button>
            </>,
            containers.tools,
        )}
        {createPortal(legend, containers.legend)}
      </>
  )
}

// areas: a GeoJSON FeatureCollection for each level in BOUNDARY_LEVELS, e.g. { csd, ada, da }
// rankings: each level's access tiers by area id, e.g. { ada: { '35300001': 2, ... }, ... }
// selectedAreas: the selected area features, which the parent keeps so the table can show them
// amenitiesGeojson: a GeoJSON FeatureCollection of points for each layer in AMENITY_LAYERS
// assetTypes, selectedAssets: the services, and which are ticked in "Rank neighbourhoods by", for the popups
export default function DisseminationAreaMap({
  areas, rankings, parksGeojson, amenitiesGeojson, assetTypes, selectedAssets, selectedAreas, setSelectedAreas,
}) {
  // Which level is shown and coloured by its access ranking. The layer control switches the layers itself;
  // this follows it so the legend matches
  const [rankingLevel, setRankingLevel] = useState(DEFAULT_LEVEL)
  const [lassoEnabled, setLassoEnabled] = useState(false)
  const [compareEnabled, setCompareEnabled] = useState(false)
  // How many amenity layers are ticked, for the Amenities button on a narrow map
  const [shownAmenityCount, setShownAmenityCount] = useState(0)
  // The open neighbourhood popup, the area feature it's for, and whether it's compact, e.g. { popup, feature, compact }
  const popupRef = useRef(null)

  const featureClickedRef = useRef(false)
  const lassoFinishedRef = useRef(false)
  const lassoEnabledRef = useRef(lassoEnabled)
  const compareEnabledRef = useRef(compareEnabled)
  const [isMounted, setIsMounted] = useState(false)

  useEffect(() => {
    setIsMounted(true)
  }, [])

  useEffect(() => {
    lassoEnabledRef.current = lassoEnabled
    if (lassoEnabled) setCompareEnabled(false)
  }, [lassoEnabled])

  useEffect(() => {
    compareEnabledRef.current = compareEnabled
    if (compareEnabled) {
      setLassoEnabled(false)
      // Selecting multiple areas doesn't use popups, so one left open from before closes
      popupRef.current?.popup.close()
    }
  }, [compareEnabled])

  const selectedKeys = useMemo(() => new Set(selectedAreas.map(areaKey)), [selectedAreas])

  // Waterloo Region's extent, from the municipalities, which cover all of it
  const regionExtent = useMemo(() => areas?.csd ? geojsonExtent(areas.csd) : REGION_EXTENT_FALLBACK, [areas])

  // The click handlers below are attached once, when each layer is created, so they read these through refs
  const assetTypesRef = useRef(assetTypes)
  assetTypesRef.current = assetTypes
  const selectedAssetsRef = useRef(selectedAssets)
  selectedAssetsRef.current = selectedAssets

  // A popup always belongs to a selected neighbourhood, so it closes when that neighbourhood is deselected:
  // by the lasso, a searched address, clicking the empty map, or switching boundary level
  useEffect(() => {
    const open = popupRef.current
    if (open?.popup.isOpen() && !selectedKeys.has(areaKey(open.feature))) open.popup.close()
  }, [selectedKeys])

  // Ticking or unticking a service fades or unfades its score in an open popup
  useEffect(() => {
    const open = popupRef.current
    if (open?.popup.isOpen()) open.popup.setContent(areaPopupContent(open.feature, assetTypes, selectedAssets, open.compact))
  }, [assetTypes, selectedAssets])

  // One style function per level, from its tiers and the selection.
  // react-leaflet restyles a layer's areas whenever its style function changes.
  const styles = useMemo(() => Object.fromEntries(Object.keys(BOUNDARY_LEVELS).map(level => [level, (feature) => {
    const category = categories.find(c => c.name === rankings?.[level]?.[feature.properties.id])
    return areaStyle(category, selectedKeys.has(areaKey(feature)))
  }])), [rankings, selectedKeys])

  // The handlers below are attached once, when each layer is created, so they read the current styles through a ref
  const stylesRef = useRef(styles)
  stylesRef.current = styles

  // Shared by every level; each area's properties say which level it belongs to
  const onEachArea = useMemo(() => (feature, layer) => {
    const currentStyle = () => stylesRef.current[feature.properties.level](feature)

    layer.on({
      click: (e) => {
        if (e.originalEvent) e.originalEvent.stopPropagation()
        // The click that ends a lasso, which shouldn't undo its selection
        if (lassoFinishedRef.current) return
        featureClickedRef.current = true
        setTimeout(() => { featureClickedRef.current = false }, 50)

        if (lassoEnabledRef.current) return

        // "Select multiple" adds or removes the clicked area, without a popup: the comparison table shows the
        // selected areas side by side. Otherwise the click replaces the selection and opens the area's popup.
        if (compareEnabledRef.current) {
          setSelectedAreas(prev => prev.some(f => areaKey(f) === areaKey(feature))
              ? prev.filter(f => areaKey(f) !== areaKey(feature))
              : [...prev, feature])
          return
        }
        setSelectedAreas([feature])
        popupRef.current = {
          feature,
          ...openAreaPopup(layer._map, feature, e.latlng, assetTypesRef.current, selectedAssetsRef.current),
        }
      },
      mouseover: (e) => {
        e.target.setStyle(highlightStyle(currentStyle()))
        e.target.bringToFront()
      },
      mouseout: (e) => {
        e.target.setStyle(currentStyle())
      },
    })
  }, [setSelectedAreas])

  // The area containing a searched address. "Select multiple" adds it, without removing it if it was already
  // selected as a click would; otherwise it replaces the selection.
  const selectSearchedArea = useCallback((feature) => {
    if (compareEnabledRef.current) {
      setSelectedAreas(prev => prev.some(f => areaKey(f) === areaKey(feature)) ? prev : [...prev, feature])
    } else {
      setSelectedAreas([feature])
    }
  }, [setSelectedAreas])

  // On a phone the map is three-quarters of the screen high, with the sidebar below it, so a neighbourhood's popup
  // has room below the controls across the top. Beside the sidebar it fills the height.
  if (!isMounted) {
    return <div className="w-full h-[75vh] md:h-full bg-gray-50 flex items-center justify-center text-gray-400">Loading map...</div>
  }

  return (
      <div className="w-full h-[75vh] md:h-full overflow-hidden relative">
        <ParkPatternDefs />
        <MapContainer
            center={[43.45, -80.5]}
            zoom={11}
            style={{ height: '100%', width: '100%' }}
            // The zoom buttons are added in the top-right corner by TopRightControls
            zoomControl={false}
            // Scrolling over the map scrolls the page; zooming is with the buttons, double-click or pinch
            scrollWheelZoom={false}
            // Dragging stops firmly at the edge of the region (KeepToRegion sets the edge)
            maxBoundsViscosity={1.0}
            zoomSnap={ZOOM_STEP}
            zoomDelta={ZOOM_STEP}
        >
          <TileLayer
              attribution='&copy; <a href="https://carto.com/attribution/" target="_blank">Carto</a> &copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
              url="https://basemaps.cartocdn.com/rastertiles/light_all/{z}/{x}/{y}.png?key=cb1_5ny6_1_9445703c412c1b351df8e68f"
          />



          {/* Only one boundary level is shown at a time, so they share a pane */}
          <Pane name="boundaries" style={{ zIndex: 410 }} />
          <Pane name="parks" style={{ zIndex: 430 }} />
          {Object.entries(AMENITY_LAYERS).map(([key, { zIndex }]) => <Pane key={key} name={`amenity-${key}`} style={{ zIndex }} />)}

          {/* The boundary levels are radio buttons: the shown one is coloured by its own access ranking */}
          {/* Both lists stay open on a wide map. On a narrow one, e.g. a phone, they collapse into dropdown buttons
              showing the current setting (TitledLayersControl) */}
          <TitledLayersControl
              title="Boundaries"
              summary={BOUNDARY_LEVELS[rankingLevel].shortLabel}
              closeOnChoice
              position="topleft"
          >
            {Object.entries(BOUNDARY_LEVELS).map(([level, { label }]) => areas?.[level] && (
                <LayersControlBaseLayer key={level} checked={level === DEFAULT_LEVEL} name={label}>
                  <GeoJSON
                      data={areas[level]}
                      style={styles[level]}
                      onEachFeature={onEachArea}
                      pane="boundaries"
                  />
                </LayersControlBaseLayer>
            ))}
          </TitledLayersControl>

          <TitledLayersControl
              title="Services"
              summary={shownAmenityCount > 0 ? `${shownAmenityCount} shown` : 'None shown'}
              doneButton
              position="topleft"
          >
            {parksGeojson && (
                <LayersControlOverlay name={parksLayerName}>
                  <GeoJSON
                      data={parksGeojson}
                      style={parkStyle}
                      onEachFeature={onEachPark}
                      pane="parks"
                  />
                </LayersControlOverlay>
            )}
            {Object.entries(AMENITY_LAYERS).map(([key, { controlName }]) => amenitiesGeojson?.[key] && (
                <LayersControlOverlay key={key} name={controlName}>
                  <GeoJSON data={amenitiesGeojson[key]} pointToLayer={AMENITY_POINT_TO_LAYER[key]} />
                </LayersControlOverlay>
            ))}
          </TitledLayersControl>

          <MapControllerWrapper>
            <MapController
                setSelectedAreas={setSelectedAreas}
                featureClickedRef={featureClickedRef}
                lassoFinishedRef={lassoFinishedRef}
                setRankingLevel={setRankingLevel}
                setShownAmenityCount={setShownAmenityCount}
            />
            <LassoSelection
                lassoEnabled={lassoEnabled}
                setLassoEnabled={setLassoEnabled}
                setSelectedAreas={setSelectedAreas}
                lassoFinishedRef={lassoFinishedRef}
            />
            <KeepToRegion regionExtent={regionExtent} />
            <ParkTreesOnGround />
            <TopRightControls
                regionExtent={regionExtent}
                tools={
                  <>
                    <button
                        onClick={() => setLassoEnabled(!lassoEnabled)}
                        title="Draw a freehand lasso to select neighbourhoods"
                        aria-pressed={lassoEnabled}
                        className={`p-2 bg-white rounded shadow-md border-2 transition-colors ${lassoEnabled ? 'border-blue-500 text-blue-500 bg-blue-50' : 'border-transparent text-gray-700 hover:bg-gray-50'}`}
                    >
                      <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M7 22a5 5 0 0 1-2-4" />
                        <path strokeLinecap="round" strokeLinejoin="round" d="M3.3 14A6.8 6.8 0 0 1 2 10c0-4.4 4.5-8 10-8s10 3.6 10 8-4.5 8-10 8a12 12 0 0 1-5-1" />
                        <path strokeLinecap="round" strokeLinejoin="round" d="M5 18a2 2 0 1 0 0-4 2 2 0 0 0 0 4z" />
                      </svg>
                    </button>
                    <button
                        onClick={() => setCompareEnabled(!compareEnabled)}
                        title="Click multiple neighbourhoods to compare"
                        aria-pressed={compareEnabled}
                        className={`p-2 bg-white rounded shadow border-2 transition-colors ${compareEnabled ? 'border-blue-500 text-blue-500 bg-blue-50' : 'border-transparent text-gray-700 hover:bg-gray-100'}`}
                    >
                      <svg
                          xmlns="http://www.w3.org/2000/svg"
                          viewBox="0 0 24 24"
                          width="20"
                          height="20"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                      >
                        <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
                        <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
                      </svg>
                    </button>
                  </>
                }
                legend={
                  <Legend
                      categories={categories}
                      title={BOUNDARY_LEVELS[rankingLevel].legendTitle}
                      note={BOUNDARY_LEVELS[rankingLevel].coverageNote}
                  />
                }
            />
          </MapControllerWrapper>

          <AddressSearch onAreaFound={selectSearchedArea} regionExtent={regionExtent} />
        </MapContainer>
      </div>
  )
}
