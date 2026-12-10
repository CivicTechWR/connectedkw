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
    <div className="container mx-auto px-4 py-16">
      <div className="mb-6">
        <h1 className="text-4xl font-bold mb-6 text-center">Who Has Access?</h1>
        <p className="text-2xl font-bold mb-6 text-center">Mapping neighbourhood services in Waterloo Region</p>
        <p>As Waterloo Region grows to a population of one million in the coming decades, how can we ensure the benefits of growth are shared equitably? </p>
        <p>This map shows the level of access to services like green space, schools, libraries, healthcare, transit, community space, and childcare. Which neighbourhoods have abundant services relative to their population? Which ones need more investment?</p>
        <p>This map is one way we are measuring progress towards the <a href="https://onemillionneighbours.ca/" target="_blank" rel="noopener noreferrer">One Million Neighbours vision</a>, created by non-profits and community groups across Waterloo Region.</p>
      </div>
      <OneMillionNeighboursComponent {...data} />
    </div>
  )
}