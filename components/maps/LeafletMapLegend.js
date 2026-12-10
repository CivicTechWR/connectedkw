// The legend box. The map puts it in a Leaflet control, so it stacks with the map's other corner controls.
// note: an optional line under the categories, e.g. which part of the region the shown layer covers
const Legend = ({ categories, title = 'Legend', note }) => {
    if (!categories || categories.length === 0) return null

    // On a narrow map, e.g. a phone, the map marks the legend's box legend-compact. The legend is then kept narrow,
    // with the title and note wrapping, so it stays clear of the Boundaries and Amenities buttons.
    return (
      <div className="legend bg-white p-2 [.legend-compact_&]:max-w-[7rem]">
        <p className="font-semibold text-black mb-2">{title}</p>
        {categories.map((category, index) => (
          <div key={index} className="legend-item flex items-center gap-2">
            <div className={`w-3 h-3 rounded-full`} style={{ backgroundColor: category.color }} />
            <div className="legend-item-label">{category.label}</div>
          </div>
        ))}
        {/* A div rather than a paragraph: globals.css gives every <p> the theme's text colour, which would override
            the grey */}
        {note && <div className="text-xs text-gray-500 mt-2 max-w-[12rem]">{note}</div>}
      </div>
    )
  }

  export default Legend
