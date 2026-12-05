import { redirect } from 'next/navigation';

// A korábbi TikTok oldal: most a Videók oldalon van (TikTok, YouTube, heti és tutorial videók).
export default function Page() {
  redirect('/admin/videok');
}
