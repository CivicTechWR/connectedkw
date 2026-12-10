'use client'
import { useEffect, useState } from 'react'
import { useMap } from 'react-leaflet'
import { NARROW_MAP_WIDTH } from './controlsClearance'

// Whether the map is narrower than NARROW_MAP_WIDTH, following it as the window changes size,
// e.g. when a phone is turned sideways. For components inside the map.
export default function useIsNarrowMap() {
  const map = useMap()
  const [isNarrow, setIsNarrow] = useState(() => map.getSize().x < NARROW_MAP_WIDTH)

  useEffect(() => {
    const update = () => setIsNarrow(map.getSize().x < NARROW_MAP_WIDTH)
    update()
    map.on('resize', update)
    return () => map.off('resize', update)
  }, [map])

  return isNarrow
}
