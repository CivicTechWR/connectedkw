import OneMillionNeighboursComponent from 'components/one-million-neighbours/OneMillionNeighboursComponent';
import getOneMillionNeighboursData from 'components/one-million-neighbours/getOneMillionNeighboursData';

export default async function OneMillionNeighboursPageEmbed() {
  const data = await getOneMillionNeighboursData()

  return (
    <div className="h-screen w-screen">
      <OneMillionNeighboursComponent {...data} />
    </div>
  )
}
