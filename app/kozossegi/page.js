import CommunityPage from '../../components/CommunityPage';

export const metadata = {
  title: { absolute: 'Napititkos.hu - Közösségi titkosírások' },
  description: 'A játékosok által beküldött titkosírások: fejtsd meg, értékeld, és küldj be te is!',
  alternates: { canonical: '/kozossegi' },
  openGraph: { title: 'Napititkos.hu - Közösségi titkosírások', description: 'A játékosok által beküldött titkosírások: fejtsd meg, értékeld, és küldj be te is!', url: 'https://napititkos.hu/kozossegi', siteName: 'napititkos.hu', locale: 'hu_HU', type: 'website' },
};

export default function Page() {
  return <CommunityPage />;
}
