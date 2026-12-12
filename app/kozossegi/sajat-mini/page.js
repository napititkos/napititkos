import { permanentRedirect } from 'next/navigation';

// A közösségi minik megszűntek: a régi link a közösségi titkosírásokra visz.
export default function Page() {
  permanentRedirect('/kozossegi');
}
