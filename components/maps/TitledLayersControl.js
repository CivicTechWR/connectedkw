'use client'
import { useEffect, useRef } from 'react'
import { LayersControl, useMap } from 'react-leaflet'
import useIsNarrowMap from './useIsNarrowMap'

const CHEVRON_DOWN = '<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>'

// A Leaflet layers control with a title, which Leaflet's doesn't have.
// On a wide map the list is always open, headed by the title. On a narrow map (useIsNarrowMap), e.g. a phone, it
// collapses into a dropdown-style button showing the title, the current setting (summary) and a ▾ arrow, so it's
// clear it opens. Tapping the button opens the list; tapping the map closes it.
// closeOnChoice: close the list as soon as an option is picked, for radio buttons such as the boundary levels
// doneButton: add a Done button under the list that closes it, for checkboxes where several may be ticked
export default function TitledLayersControl({ title, summary, closeOnChoice = false, doneButton = false, children, ...props }) {
  const ref = useRef(null)
  const summaryRef = useRef(null)
  const doneRef = useRef(null)
  const map = useMap()
  const isNarrow = useIsNarrowMap()

  // The heading, the button's contents and the Done button
  useEffect(() => {
    const control = ref.current
    const container = control?.getContainer()
    if (!container) return
    const toggle = container.querySelector('.leaflet-control-layers-toggle')
    const list = container.querySelector('.leaflet-control-layers-list')

    // The button is a square with the layers icon as its background, so it's widened to fit its text after the icon.
    // getComputedStyle rather than offsetHeight, because the button is hidden while the list is open.
    const size = parseFloat(getComputedStyle(toggle).height) || 44
    Object.assign(toggle.style, {
      width: 'auto',
      paddingLeft: `${size}px`,
      paddingRight: '10px',
      backgroundPosition: '6px center',
      color: '#333',
      textDecoration: 'none',
    })
    const contents = document.createElement('span')
    Object.assign(contents.style, { display: 'flex', alignItems: 'center', gap: '10px', height: '100%' })
    const text = document.createElement('span')
    Object.assign(text.style, { display: 'flex', flexDirection: 'column', lineHeight: '1.25' })
    const titleLine = document.createElement('span')
    titleLine.style.fontWeight = '600'
    titleLine.textContent = title
    const summaryLine = document.createElement('span')
    summaryLine.style.color = '#555'
    summaryRef.current = summaryLine
    text.append(titleLine, summaryLine)
    const chevron = document.createElement('span')
    chevron.innerHTML = CHEVRON_DOWN
    chevron.style.display = 'flex'
    contents.append(text, chevron)
    toggle.appendChild(contents)

    const heading = document.createElement('div')
    heading.textContent = title
    Object.assign(heading.style, { fontWeight: '600', marginBottom: '4px' })
    list.prepend(heading)

    // Leaflet rebuilds the list of layers inside the list element when layers change, but leaves this alone
    let done = null
    if (doneButton) {
      done = document.createElement('button')
      done.type = 'button'
      done.textContent = 'Done'
      done.className = 'mt-2 w-full rounded bg-blue-600 px-3 py-1.5 font-semibold text-white hover:bg-blue-700'
      done.style.display = 'none'
      done.addEventListener('click', () => control.collapse())
      list.appendChild(done)
      doneRef.current = done
    }

    return () => {
      contents.remove()
      heading.remove()
      done?.remove()
    }
  }, [title, doneButton])

  // The current setting, shown under the title in the button
  useEffect(() => {
    const toggle = ref.current?.getContainer()?.querySelector('.leaflet-control-layers-toggle')
    if (summaryRef.current) summaryRef.current.textContent = summary ?? ''
    if (toggle) {
      const label = summary ? `${title}: ${summary}` : title
      toggle.setAttribute('aria-label', label)
      toggle.title = label
    }
  }, [title, summary])

  // Open on a wide map; collapsed into the button on a narrow one, closing again when the map is tapped,
  // an option is picked (closeOnChoice) or Done is pressed
  useEffect(() => {
    const control = ref.current
    if (!control?.getContainer()) return
    if (doneRef.current) doneRef.current.style.display = isNarrow ? '' : 'none'
    if (!isNarrow) {
      control.expand()
      return
    }

    control.collapse()
    const close = () => control.collapse()
    map.on('click', close)
    if (closeOnChoice) map.on('baselayerchange', close)
    return () => {
      map.off('click', close)
      map.off('baselayerchange', close)
    }
  }, [isNarrow, map, closeOnChoice])

  // Created open, with none of Leaflet's own collapsing, which opens on hover; the effect above collapses it instead
  return <LayersControl ref={ref} {...props} collapsed={false}>{children}</LayersControl>
}
