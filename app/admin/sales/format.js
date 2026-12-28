// Labels and formatting shared by the sales page. Times are shown in Korea time.
export const PRODUCT_LABELS = { plus: '플러스', premium: '프리미엄', marketplace: '자료 마켓' };
export const METHOD_LABELS = { card: '카드', transfer: '실시간 계좌이체', manual_bank: '무통장 입금' };
export const STEP_LABELS = {
  pricing_viewed: '요금 화면 열람',
  pay_clicked: '결제 버튼 클릭',
  order_created: '주문 생성',
  paid: '결제 확인',
  fulfilled: '혜택 적용',
};

export const won = (value) => `₩${Number(value || 0).toLocaleString('ko-KR')}`;

export const dateTime = (iso) =>
  new Date(iso).toLocaleString('ko-KR', {
    timeZone: 'Asia/Seoul',
    year: '2-digit',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
