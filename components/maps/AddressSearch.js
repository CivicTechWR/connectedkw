'use client'
import { useEffect, useRef } from 'react'
import { useMap } from 'react-leaflet'
import L from 'leaflet'
import leafletPip from 'leaflet-pip'
import 'leaflet.photon/leaflet.photon.css'
import './addressSearch.css'

// leaflet.photon adds itself to the global L, so L has to be set before it loads.
// This file is only loaded in the browser (see DisseminationAreaMap), where window exists.
window.L = L
require('leaflet.photon')

// The search settings and what happens when an address is chosen are from the WRvotes ward map:
// https://github.com/CivicTechWR/WRvotes/blob/master/docs/assets/js/show-map.js
// Photon (https://photon.komoot.io) is a free address search built on OpenStreetMap data.
const WATERLOO_REGION_BBOX = [-80.7907, 43.2281, -80.0834, 43.6032]
const ADDRESS_ZOOM = 16

// A result's title (the place's name, or its house number and street) and details (its type, city, province and
// country), the same as the plugin shows them
const resultText = (feature, type) => {
  const p = feature.properties
  const title = p.name || [p.housenumber, p.street].filter(Boolean).join(' ')
  const details = [
    type,
    p.city && p.city !== p.name && p.city,
    p.state && p.state !== p.name && p.state,
    p.country,
  ].filter(Boolean)
  return { title, details: details.join(', ') }
}

// Replaces the plugin's own result formatting, which sets the text as HTML. Anyone can edit OpenStreetMap,
// so the text is set as text instead, and place names can't add markup to the page.
// Called by the plugin with `this` set to its search, for formatType.
function formatResult(feature, el) {
  const { title, details } = resultText(feature, this.formatType(feature))
  L.DomUtil.create('strong', '', el).textContent = title
  L.DomUtil.create('small', '', el).textContent = details
}

// The pin on the searched address, with the address as its hover label
const PIN_HTML = '<svg xmlns="http://www.w3.org/2000/svg" width="26" height="36" viewBox="0 0 26 36"><path d="M13 1C6.4 1 1 6.2 1 12.7 1 21.5 13 35 13 35s12-13.5 12-22.3C25 6.2 19.6 1 13 1z" fill="#111827" stroke="#fff" stroke-width="2"/><circle cx="13" cy="13" r="4.5" fill="#fff"/></svg>'

const pinLabel = (feature) => {
  const { title } = resultText(feature)
  const label = document.createElement('div')
  const titleLine = document.createElement('div')
  titleLine.style.fontWeight = '600'
  titleLine.textContent = title
  label.appendChild(titleLine)
  if (feature.properties.city && feature.properties.city !== title) {
    const cityLine = document.createElement('div')
    cityLine.textContent = feature.properties.city
    label.appendChild(cityLine)
  }
  return label
}

// The address search box in the map's top-left corner. Choosing an address puts a pin on it, zooms to the area
// that contains it at the shown boundary level, and passes that area to onAreaFound.
// An address outside every area (e.g. outside the wards' three cities) just gets the pin and a zoom to it.
export default function AddressSearch({ onAreaFound }) {
  const map = useMap()
  const onAreaFoundRef = useRef(onAreaFound)
  onAreaFoundRef.current = onAreaFound

  useEffect(() => {
    let pin = null

    const showAddress = (feature) => {
      const [lng, lat] = feature.geometry.coordinates
      const latlng = L.latLng(lat, lng)

      pin?.remove()
      pin = L.marker(latlng, {
        icon: L.divIcon({ html: PIN_HTML, className: '', iconSize: [26, 36], iconAnchor: [13, 35] }),
        keyboard: false,
      }).bindTooltip(() => pinLabel(feature), { direction: 'top', offset: [0, -34] }).addTo(map)

      // Only the shown level's areas are on the map, and only boundary areas have a level, so this looks through
      // the shown level. leaflet-pip only needs something with eachLayer.
      const shownAreas = { eachLayer: (fn) => map.eachLayer(layer => layer.feature?.properties?.level && fn(layer)) }
      const [area] = leafletPip.pointInLayer([lng, lat], shownAreas, true)

      if (!area) {
        map.setView(latlng, ADDRESS_ZOOM)
        return
      }

      // Fit the whole area beside the Boundaries and Amenities lists, when the map is wide enough to leave room
      const leftControls = map.getContainer().querySelector('.leaflet-top.leaflet-left')
      const controlsWidth = leftControls?.offsetWidth ?? 0
      const leftPadding = map.getSize().x - controlsWidth > 320 ? controlsWidth : 0
      map.fitBounds(area.getBounds(), {
        paddingTopLeft: [leftPadding + 20, 20],
        paddingBottomRight: [20, 20],
        maxZoom: ADDRESS_ZOOM,
      })
      onAreaFoundRef.current?.(area.feature)
    }

    const control = L.control.photon({
      url: 'https://photon.komoot.io/api/?',
      placeholder: 'Type your address',
      minChar: 3,
      includePosition: true,
      bbox: WATERLOO_REGION_BBOX,
      lang: 'en',
      position: 'topleft',
      noResultLabel: 'No addresses found',
      // Otherwise the results end with a link for emailing feedback to komoot
      feedbackEmail: null,
      formatResult,
      onSelected: showAddress,
    }).addTo(map)

    const container = control.getContainer()
    // Above the Boundaries and Amenities lists, whichever order they were added in
    container.parentNode.insertBefore(container, container.parentNode.firstChild)
    // Clicking or scrolling in the search box shouldn't clear the selection or move the map
    L.DomEvent.disableClickPropagation(container)
    L.DomEvent.disableScrollPropagation(container)
    control.input.setAttribute('aria-label', 'Search by address to find your neighbourhood')

    // The plugin stops the Tab key so it can choose the highlighted result, which leaves keyboard users stuck in
    // the search box. Stopping Tab here, before it reaches the search box, lets it move on as usual; Enter chooses.
    const letTabThrough = (e) => { if (e.key === 'Tab') e.stopPropagation() }
    container.addEventListener('keydown', letTabThrough, true)

    return () => {
      container.removeEventListener('keydown', letTabThrough, true)
      // The plugin puts its result list at the end of the page and has no clean-up of its own
      control.search?.resultsContainer?.remove()
      control.remove()
      pin?.remove()
    }
  }, [map])

  return null
}
