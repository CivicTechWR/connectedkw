'use client'
import { useState, useMemo, useRef, useEffect, useCallback } from 'react'
import { createPortal } from 'react-dom'
import dynamic from 'next/dynamic'
import Legend from './LeafletMapLegend'
import { BOUNDARY_LEVELS, DEFAULT_LEVEL, areaKey } from 'components/one-million-neighbours/boundaryLevels'
import { AMENITY_LAYERS } from './amenityLayers'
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
  { name: 1, color: '#00B88A', label: 'Most access' },
  { name: 2, color: '#FFC800', label: 'Average access' },
  { name: 3, color: '#DB162F', label: 'Least access' }
]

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

const treePath = (x, y) => `M${x} ${y - 3}l2.5 4.5h-5zM${x - 0.5} ${y + 1.5}h1v1.5h-1z`

const parkStyle = {
  fillColor: `url(#${PARK_PATTERN_ID})`,
  fillOpacity: 0.9,
  color: PARK_GREEN,
  weight: 1,
  opacity: 1,
}

const treeIconSvg = (size) => `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 14 14"><circle cx="7" cy="7" r="6.5" fill="${PARK_LIGHT_GREEN}" stroke="${PARK_GREEN}"/><path d="${treePath(7, 7)}" fill="${PARK_GREEN}"/></svg>`

const parksLayerName = `<span style="display:inline-flex;align-items:center;gap:4px">${treeIconSvg(14)}Parks</span>`

// An amenity marker's hover label, one line each, with the first in bold.
// Set as text rather than HTML, so names from the data can't add markup.
const tooltipContent = (lines) => {
  const content = document.createElement('div')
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

// Clears the selection when the map itself is clicked, and follows the boundary radio buttons in the layer control
function MapController({ setSelectedAreas, featureClickedRef, setRankingLevel }) {
  const { useMapEvents } = require('react-leaflet')

  useMapEvents({
    click() {
      if (featureClickedRef.current) return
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
  })

  return null
}

function LassoSelection({ lassoEnabled, setSelectedAreas }) {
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
  }, [map, setSelectedAreas])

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

// On a map narrower than this, e.g. on a phone, the legend goes in the bottom-right corner, because the open
// Boundaries list leaves no room for it under the zoom buttons
const NARROW_MAP_WIDTH = 500
const legendPosition = (map) => map.getSize().x < NARROW_MAP_WIDTH ? 'bottomright' : 'topright'

// The map's top-right corner: the zoom buttons, with the `tools` buttons to their left and the `legend` below.
// All three are added together so they always come in that order. The tools and legend are React content,
// rendered into Leaflet controls so they stack with the zoom buttons instead of overlapping them.
function TopRightControls({ tools, legend }) {
  const { useMap } = require('react-leaflet')
  const map = useMap()
  const [containers, setContainers] = useState(null)

  useEffect(() => {
    const L = require('leaflet')
    const zoom = L.control.zoom({ position: 'topright' }).addTo(map)

    const addControl = (className, style = {}, position = 'topright') => {
      const container = L.DomUtil.create('div', className)
      Object.assign(container.style, style)
      // Clicking or scrolling on the control shouldn't clear the selection or move the map
      L.DomEvent.disableClickPropagation(container)
      L.DomEvent.disableScrollPropagation(container)
      const control = L.control({ position })
      // The same element every time, since React renders into it and setPosition adds the control again
      control.onAdd = () => container
      return control.addTo(map)
    }
    // Leaflet puts each control below the last; without `clear` the tools sit to the left of the zoom buttons instead
    const toolsControl = addControl('flex flex-row gap-2', { clear: 'none' })
    const legendControl = addControl('leaflet-bar', {}, legendPosition(map))
    setContainers({ tools: toolsControl.getContainer(), legend: legendControl.getContainer() })

    // Follow the map's width, e.g. when a phone is turned sideways. setPosition moves the same element, so the
    // legend's React content goes with it.
    const moveLegend = () => {
      if (legendControl.getPosition() !== legendPosition(map)) legendControl.setPosition(legendPosition(map))
    }
    map.on('resize', moveLegend)

    return () => {
      map.off('resize', moveLegend)
      zoom.remove()
      toolsControl.remove()
      legendControl.remove()
    }
  }, [map])

  if (!containers) return null
  return (
      <>
        {createPortal(tools, containers.tools)}
        {createPortal(legend, containers.legend)}
      </>
  )
}

// areas: a GeoJSON FeatureCollection for each level in BOUNDARY_LEVELS, e.g. { csd, ada, da }
// rankings: each level's access tiers by area id, e.g. { ada: { '35300001': 2, ... }, ... }
// selectedAreas: the selected area features, which the parent keeps so the table can show them
// amenitiesGeojson: a GeoJSON FeatureCollection of points for each layer in AMENITY_LAYERS
export default function DisseminationAreaMap({ areas, rankings, parksGeojson, amenitiesGeojson, selectedAreas, setSelectedAreas }) {
  // Which level is shown and coloured by its access ranking. The layer control switches the layers itself;
  // this follows it so the legend matches
  const [rankingLevel, setRankingLevel] = useState(DEFAULT_LEVEL)
  const [lassoEnabled, setLassoEnabled] = useState(false)
  const [compareEnabled, setCompareEnabled] = useState(false)

  const featureClickedRef = useRef(false)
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
    if (compareEnabled) setLassoEnabled(false)
  }, [compareEnabled])

  const selectedKeys = useMemo(() => new Set(selectedAreas.map(areaKey)), [selectedAreas])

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
        featureClickedRef.current = true
        setTimeout(() => { featureClickedRef.current = false }, 50)

        if (lassoEnabledRef.current) return

        // "Select multiple" adds or removes the clicked area; otherwise it replaces the selection
        if (compareEnabledRef.current) {
          setSelectedAreas(prev => prev.some(f => areaKey(f) === areaKey(feature))
              ? prev.filter(f => areaKey(f) !== areaKey(feature))
              : [...prev, feature])
        } else {
          setSelectedAreas([feature])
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

  if (!isMounted) {
    return <div className="w-full h-[60vh] md:h-full bg-gray-50 flex items-center justify-center text-gray-400">Loading map...</div>
  }

  return (
      <div className="w-full h-[60vh] md:h-full overflow-hidden relative">
        <ParkPatternDefs />
        <MapContainer
            center={[43.45, -80.5]}
            zoom={11}
            style={{ height: '100%', width: '100%' }}
            // The zoom buttons are added in the top-right corner by TopRightControls
            zoomControl={false}
            // Scrolling over the map scrolls the page; zooming is with the buttons, double-click or pinch
            scrollWheelZoom={false}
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
          {/* Both lists stay open, rather than only opening while the mouse is over them */}
          <TitledLayersControl title="Boundaries" position="topleft" collapsed={false}>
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

          <TitledLayersControl title="Services" position="topleft" collapsed={false}>
            {parksGeojson && (
                <LayersControlOverlay name={parksLayerName}>
                  <GeoJSON
                      data={parksGeojson}
                      style={parkStyle}
                      interactive={false}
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
                setRankingLevel={setRankingLevel}
            />
            <LassoSelection
                lassoEnabled={lassoEnabled}
                setSelectedAreas={setSelectedAreas}
            />
            <TopRightControls
                tools={
                  <>
                    <button
                        onClick={() => setLassoEnabled(!lassoEnabled)}
                        title="Toggle Lasso"
                        aria-pressed={lassoEnabled}
                        className={`pt-1 px-1 flex flex-col bg-white rounded shadow-md border-2 transition-colors ${lassoEnabled ? 'border-blue-500 text-blue-500 bg-blue-50' : 'border-transparent text-gray-700 hover:bg-gray-50'}`}
                    >
                      <svg className="w-5 h-5 mx-auto" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M7 22a5 5 0 0 1-2-4" />
                        <path strokeLinecap="round" strokeLinejoin="round" d="M3.3 14A6.8 6.8 0 0 1 2 10c0-4.4 4.5-8 10-8s10 3.6 10 8-4.5 8-10 8a12 12 0 0 1-5-1" />
                        <path strokeLinecap="round" strokeLinejoin="round" d="M5 18a2 2 0 1 0 0-4 2 2 0 0 0 0 4z" />
                      </svg>
                      <small>Draw Selection</small>
                    </button>
                    <button
                        onClick={() => setCompareEnabled(!compareEnabled)}
                        title="Select multiple"
                        aria-pressed={compareEnabled}
                        className={`pt-1 px-1 flex flex-col bg-white rounded shadow border-2 transition-colors ${compareEnabled ? 'border-blue-500 text-blue-500 bg-blue-50' : 'border-transparent text-gray-700 hover:bg-gray-100'}`}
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
                          className="mx-auto"
                      >
                        <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
                        <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
                      </svg>
                      <small>Multi-Select</small>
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

          <AddressSearch onAreaFound={selectSearchedArea} />
        </MapContainer>
      </div>
  )
}
