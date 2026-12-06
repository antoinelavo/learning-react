import Link from 'next/link';
import { notFound } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { Badge, cardClasses } from '@/components/ui';
import { docTypeLabel, formatKrw } from '@/lib/marketplace';
import { teacherProfilePath } from '@/lib/teacherProfile';
import ListingActions from './ListingActions.client';

export const revalidate = 60;

async function getListing(rawSlug) {
  let slug;
  try {
    slug = decodeURIComponent(rawSlug);
  } catch {
    return null; // malformed percent-encoding: render the 404 page
  }
  const { data } = await supabase
    .from('marketplace_listings_public')
    .select('*')
    .eq('slug', slug)
    .maybeSingle();
  return data;
}

export async function generateMetadata({ params }) {
  const { slug } = await params;
  const listing = await getListing(slug);
  if (!listing) return { title: '자료를 찾을 수 없습니다' };
  const url = `https://www.ibmaster.net/marketplace/${listing.slug}`;
  return {
    title: `${listing.title} | IB 자료 마켓`,
    description: listing.description.slice(0, 150),
    alternates: { canonical: url },
    robots: { index: true, follow: true },
    openGraph: { title: listing.title, description: listing.description.slice(0, 150), url },
  };
}

export default async function ListingPage({ params }) {
  const { slug } = await params;
  const listing = await getListing(slug);
  if (!listing) notFound();

  const profilePath = teacherProfilePath({ id: listing.seller_teacher_id, name: listing.seller_name });

  return (
    <main className="max-w-3xl mx-auto px-4 py-4 pb-24">
      <Link href="/marketplace" className="text-sm text-gray-500 hover:text-blue-600 no-underline">IB 자료 마켓</Link>

      <div className="flex flex-wrap gap-1.5 mt-3 mb-2">
        <Badge>{docTypeLabel(listing.doc_type)}</Badge>
        <Badge color="gray">{listing.subject}</Badge>
        {listing.level && <Badge color="gray">{listing.level}</Badge>}
        <Badge color="gray">{listing.page_count}쪽 · PDF</Badge>
      </div>
      <h1 className="text-2xl font-bold m-0 mb-4">{listing.title}</h1>

      {listing.preview_urls?.length > 0 && (
        <section className="mb-5">
          <h2 className="text-base font-bold mb-2">미리보기</h2>
          <div className="grid grid-cols-2 gap-3">
            {listing.preview_urls.map((url, i) => (
              <img key={url} src={url} alt={`${listing.title} 미리보기 ${i + 1}`} className="w-full rounded-xl border border-gray-200" />
            ))}
          </div>
        </section>
      )}

      <section className="mb-5">
        <h2 className="text-base font-bold mb-2">자료 소개</h2>
        <p className="whitespace-pre-line text-gray-700 m-0">{listing.description}</p>
      </section>

      <section className={`${cardClasses({ padding: 'sm' })} mb-5 flex items-center gap-3`}>
        <img src={listing.seller_picture} alt="" className="w-12 h-12 rounded-full object-cover flex-shrink-0" />
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="font-bold truncate">{listing.seller_name} 선생님</span>
            <Badge color="green" title="학력·재학 증빙 서류가 확인된 선생님입니다">인증</Badge>
          </div>
          {profilePath && (
            <Link href={profilePath} className="text-sm text-blue-600 no-underline">프로필 보기</Link>
          )}
        </div>
      </section>

      <p className="text-3xl font-bold text-blue-600 mb-3">{formatKrw(listing.price_krw)}</p>
      <ListingActions
        listing={{
          id: listing.id,
          title: listing.title,
          seller_name: listing.seller_name,
          seller_picture: listing.seller_picture,
          seller_user_id: listing.seller_user_id,
        }}
      />
    </main>
  );
}
