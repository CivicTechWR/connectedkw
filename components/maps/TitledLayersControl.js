'use client'
import { useEffect, useRef } from 'react'
import { LayersControl } from 'react-leaflet'

// Leaflet's layers control has no title, so two of them would collapse to identical buttons.
// This writes the title beside the collapsed button's icon and as a heading at the top of the open list.
export default function TitledLayersControl({ title, children, ...props }) {
  const ref = useRef(null)

  useEffect(() => {
    const container = ref.current?.getContainer()
    if (!container) return
    const toggle = container.querySelector('.leaflet-control-layers-toggle')
    const list = container.querySelector('.leaflet-control-layers-list')

    // The button is a square with the layers icon as its background, so widen it and put the text after the icon
    const size = toggle.offsetHeight
    Object.assign(toggle.style, {
      width: 'auto',
      paddingLeft: `${size}px`,
      paddingRight: '10px',
      lineHeight: `${size}px`,
      backgroundPosition: '6px center',
      color: '#333',
      fontWeight: '600',
      textDecoration: 'none',
    })
    toggle.setAttribute('aria-label', title)
    toggle.title = title
    const toggleText = document.createElement('span')
    toggleText.textContent = title
    toggle.appendChild(toggleText)

    const heading = document.createElement('div')
    heading.textContent = title
    Object.assign(heading.style, { fontWeight: '600', marginBottom: '4px' })
    list.prepend(heading)

    return () => {
      toggleText.remove()
      heading.remove()
    }
  }, [title])

  return <LayersControl ref={ref} {...props}>{children}</LayersControl>
}
