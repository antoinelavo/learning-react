import MarketplaceBrowser from './MarketplaceBrowser.client';

const PAGE_URL = 'https://www.ibmaster.net/marketplace';

export const metadata = {
  title: 'IB 자료 마켓 | IA·EE·TOK 자료와 학습 가이드',
  description: '인증된 선생님이 직접 만든 IB IA, EE, TOK 자료와 학습 가이드, 노트, 문제집을 만나보세요.',
  alternates: { canonical: PAGE_URL },
  robots: { index: true, follow: true },
  openGraph: {
    title: 'IB 자료 마켓 | IA·EE·TOK 자료와 학습 가이드',
    description: '인증된 선생님이 직접 만든 IB IA, EE, TOK 자료와 학습 가이드, 노트, 문제집을 만나보세요.',
    url: PAGE_URL,
  },
};

export default function MarketplacePage() {
  return (
    <main className="max-w-3xl mx-auto px-4 py-4">
      <h1 className="text-2xl font-bold mb-1">IB 자료 마켓</h1>
      <p className="text-gray-600 mb-4">인증된 선생님이 직접 만든 IB 자료입니다.</p>
      <MarketplaceBrowser />
    </main>
  );
}
