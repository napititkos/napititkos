// A(z) /titkosiras oldal címe és leírása (böngészőfül, keresők találati szövege, megosztás). A
// megosztási képet az opengraph-image.js adja.
export const metadata = {
  title: { absolute: 'Titkosírás - napi kriptikus rejtvény | Napititkos.hu' },
  description: 'Titkosírás: minden nap új magyar kriptikus rejtvény. Fejtsd meg a napi Titkosírást ingyen, tippekkel és ranglistával a napititkos.hu-n!',
  alternates: { canonical: '/titkosiras' },
  openGraph: { title: 'Titkosírás - napi kriptikus rejtvény | Napititkos.hu', description: 'Titkosírás: minden nap új magyar kriptikus rejtvény. Fejtsd meg a napi Titkosírást ingyen, tippekkel és ranglistával a napititkos.hu-n!', url: 'https://napititkos.hu/titkosiras', siteName: 'napititkos.hu', locale: 'hu_HU', type: 'website' },
  twitter: { card: 'summary_large_image', title: 'Titkosírás - napi kriptikus rejtvény | Napititkos.hu', description: 'Titkosírás: minden nap új magyar kriptikus rejtvény. Fejtsd meg a napi Titkosírást ingyen, tippekkel és ranglistával a napititkos.hu-n!' },
};

// A leírás a szerveren renderelt HTML-ben is benne van (a keresők ezt olvassák elsőként), a
// képernyőn nem látszik.
export default function Layout({ children }) {
  return (
    <>
      <p className="sr-only">{metadata.description}</p>
      {children}
    </>
  );
}
