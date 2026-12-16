import OneMillionNeighboursComponent from 'components/one-million-neighbours/OneMillionNeighboursComponent';
import getOneMillionNeighboursData from 'components/one-million-neighbours/getOneMillionNeighboursData';

const defaultGeoJSON = {
  "type": "FeatureCollection",
  "crs": {
    "type": "name",
    "properties": {
      "name": "urn:ogc:def:crs:OGC:1.3:CRS84"
    }
  },
  "name": "fsa_2021_reprojected",
  "features": []
}

export default async function OneMillionNeighboursPage() {
  const data = await getOneMillionNeighboursData()

  return (
    <div className="container mx-auto px-4 pb-16">
      <div className="mb-6">
        <img className="w-100 max-w-full mx-auto mb-4" src="/one-million-neighbours.svg" />

        <h1 className="text-3xl font-bold mb-2 text-center">Who Has Access?</h1>
        <p className="text-xl font-bold mb-4 text-center">Mapping neighbourhood services in Waterloo Region</p>
        <p>As Waterloo Region grows to a population of one million in the coming decades, how can we ensure the benefits of growth are shared equitably? This map shows which neighbourhoods might need more investment, and which ones have enough services to more comfortably welcome new neighbours.</p>
        <p>This map is one way we are measuring progress towards the <a href="https://onemillionneighbours.ca/" target="_blank" rel="noopener noreferrer">One Million Neighbours vision</a>, created by non-profits and grassroots groups across Waterloo Region.</p>
      </div>
      <OneMillionNeighboursComponent {...data} />
      <p className="mt-6 text-sm text-center">This map was developed by <a href="https://civictechwr.org" target="_blank" rel="noopener noreferrer">CivicTech WR</a> in collaboration with <a href="https://onemillionneighbours.ca" target="_blank" rel="noopener noreferrer">One Million Neighbours</a>.</p>
    </div>
  )
}