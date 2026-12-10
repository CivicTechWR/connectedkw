// The services the map ranks neighbourhoods by, and the button that opens the detailed comparison table below
// the map. The table's own checkboxes use the same selectedAssets, so the two stay in step.
// selectedAreaCount: how many neighbourhoods are selected on the map, shown on the button while the table is closed
export default function AssetFilters({
    selectedAssets,
    onAssetToggle,
    assetTypes,
    selectedAreaCount = 0,
    isComparisonOpen = false,
    onComparisonToggle,
}) {
    const selectedAssetCount = Object.values(selectedAssets).filter(Boolean).length;

    return (
      <aside className="bg-white w-full md:w-80 flex flex-col h-auto md:h-full">
          <div className="flex-1 overflow-y-auto">
              <section className="p-4 md:p-6" aria-labelledby="assets-heading">
                  <div className="flex items-center justify-between mb-4">
                      <h2 id="assets-heading" className="text-sm font-semibold text-gray-900">
                          Rank neighbourhoods by:
                      </h2>
                      <span className="text-xs text-gray-500 bg-gray-100 px-2 py-1 rounded-full">
                            {selectedAssetCount} of {assetTypes.length}
                        </span>
                  </div>
                  <div className="space-y-3">
                      {assetTypes.map(({ key, label }) => {
                          const isSelected = selectedAssets[key];
                          const isDisabled = selectedAssetCount === 1 && isSelected;
                          return (
                            <label key={key} className={`flex items-center p-3 border rounded-lg transition-all ${isSelected ? 'border-blue-300 bg-blue-50' : 'border-gray-200'} ${isDisabled ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer hover:bg-gray-50'}`}>
                                <input type="checkbox" checked={isSelected} onChange={() => onAssetToggle(key)} disabled={isDisabled} className="w-4 h-4 text-blue-600 border-gray-300 rounded focus:ring-blue-500" />
                                <span className="ml-3 text-sm font-medium text-gray-900">{label}</span>
                            </label>
                          );
                      })}
                  </div>
                  <button
                    type="button"
                    onClick={onComparisonToggle}
                    aria-expanded={isComparisonOpen}
                    aria-controls="detailed-comparison"
                    className="mt-6 w-full flex items-center justify-between gap-2 px-4 py-3 rounded-lg bg-blue-600 text-white text-sm font-medium text-left hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 transition-colors"
                  >
                      <span>
                          {isComparisonOpen ? 'Hide detailed comparison' : 'See detailed comparison'}
                          {!isComparisonOpen && selectedAreaCount > 0 && (
                            <span className="font-normal text-blue-100"> ({selectedAreaCount} selected)</span>
                          )}
                      </span>
                      <svg className={`w-4 h-4 flex-shrink-0 transform transition-transform ${isComparisonOpen ? 'rotate-180' : ''}`}
                           fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                      </svg>
                  </button>
              </section>
          </div>
      </aside>
    );
}