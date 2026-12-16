'use client'
import { useState } from "react";
import { getScoreStyle, formatScore } from "components/one-million-neighbours/scoreFormat";

// The ticked rows are the services the map ranks neighbourhoods by.
// selectedRegions: a column for each neighbourhood selected on the map, with its score for each service
// selectionScores: the "Combined selection" average when two or more are selected, otherwise null
export default function OneMillionNeighboursTable({
                                                    assetTypes = [],
                                                    selectedAssets = {},
                                                    onAssetToggle,
                                                    selectedRegions = [],
                                                    selectionScores = null,
                                                  }) {
  const selectedAssetCount = Object.values(selectedAssets || {}).filter(Boolean).length;
  // With two or more neighbourhoods selected, their own columns are shown beside the "Combined selection" average
  // to start, and can be collapsed to just the average
  const [isExpanded, setIsExpanded] = useState(true);

  const regionColumns = selectedRegions.length === 1 || (selectionScores && isExpanded) ? selectedRegions : [];

  return (
    <div
      className="w-full max-w-full bg-white overflow-x-auto mt-6 mb-12 border border-gray-200 shadow-sm rounded-lg relative z-10">
      <div className="p-4 md:p-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-semibold text-gray-900">
            Compare Neighbourhoods
          </h2>
          <span className="text-xs text-gray-500 bg-gray-100 px-2 py-1 rounded-full ml-4">
            {selectedAssetCount} of {assetTypes.length}
          </span>
        </div>

        <div className="overflow-x-auto w-full">
          <table className="table-auto w-full text-sm">
            <thead>
            <tr className="border-b border-gray-200">
              <th className="py-2 px-1 font-semibold text-left align-bottom whitespace-nowrap">Rank neighbourhoods by</th>

              {regionColumns.map(region => (
                <th key={region.key}
                    className="w-28 min-w-[7rem] py-2 px-1 font-semibold text-center text-blue-800 text-xs break-words align-bottom leading-tight">
                  {region.name}
                  {region.subtitle && <span className="block font-normal text-gray-500">{region.subtitle}</span>}
                </th>
              ))}

              {selectionScores && (
                <th
                  className="w-28 min-w-[7rem] py-2 px-1 font-semibold text-center text-blue-600 break-words align-bottom leading-tight">
                  <div className="flex flex-col items-center justify-center gap-1">
                    <button
                      onClick={() => setIsExpanded(!isExpanded)}
                      className="p-1 rounded hover:bg-blue-50 text-blue-400 hover:text-blue-600 transition-colors"
                      aria-label={isExpanded ? 'Hide the selected neighbourhoods' : 'Show the selected neighbourhoods'}
                      aria-expanded={isExpanded}
                    >
                      <svg className={`w-4 h-4 transform transition-transform ${isExpanded ? 'rotate-180' : ''}`}
                           fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
                      </svg>
                    </button>
                    <span>Combined selection</span>
                  </div>
                </th>
              )}
            </tr>
            </thead>
            <tbody>
            {assetTypes.map(({ key, label }) => {
              const isSelected = selectedAssets[key];
              const isDisabled = selectedAssetCount === 1 && isSelected;

              return (
                <tr key={key}
                    className={`border-b border-gray-100 transition-all ${!isSelected ? 'opacity-50 grayscale' : ''}`}>
                  <td className={`py-2 px-1 text-left transition-colors ${isSelected ? 'bg-blue-50' : 'bg-white'}`}>
                    <label
                      className={`flex items-center pr-1 ${isDisabled ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'}`}>
                      <input
                        type="checkbox"
                        checked={isSelected || false}
                        onChange={() => onAssetToggle(key)}
                        disabled={isDisabled}
                        className="w-4 h-4 text-blue-600 border-gray-300 rounded focus:ring-blue-500"
                      />
                      <span className="ml-3 text-sm font-medium whitespace-nowrap">{label}</span>
                    </label>
                  </td>
                  {regionColumns.map(region => (
                    <td key={region.key}
                        className={`py-2 px-1 text-center font-medium transition-colors ${getScoreStyle(region.scores[key])}`}>
                      {formatScore(region.scores[key])}
                    </td>
                  ))}
                  {selectionScores && (
                    <td
                      className={`py-2 px-1 text-center font-medium transition-colors ${getScoreStyle(selectionScores[key])}`}>
                      {formatScore(selectionScores[key])}
                    </td>
                  )}
                </tr>
              );
            })}
            </tbody>
          </table>
        </div>

        <div className="mt-4 pt-3 border-t border-gray-200 text-xs text-gray-600">
          {selectedRegions.length === 0 && (
            <p className="mb-3">Select neighbourhoods on the map to compare their scores.</p>
          )}
          <p className="mb-3">These scores measure service levels weighted by population. A score of 0 represents the Waterloo Region average. <a href="https://onemillionneighbours.ca/the-map/" target="_blank" rel="noopener noreferrer">How scores are calculated ↗︎</a></p>
          <div className="font-semibold text-gray-700 mb-2">Access Tiers</div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
            <div className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-full bg-[#00B88A] inline-block"></span>
              <span>More access</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-full bg-[#FFC800] inline-block"></span>
              <span>Average access</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-full bg-[#DB162F] inline-block"></span>
              <span>Less access</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
