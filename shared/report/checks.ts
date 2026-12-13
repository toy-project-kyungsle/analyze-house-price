// PART3 투자 결론의 다섯 가지 질문. 문구는 가이드를 따른다.

import type { CheckKey, Ox } from './draft';
import { LIQUID_HOUSEHOLDS } from './grades';

export interface Check {
  key: CheckKey;
  title: string;
  question: string;
  guide: string;
}

export const CHECKS: Check[] = [
  {
    key: 'value',
    title: '가치/저평가',
    question: '가치판단, 비교평가',
    guide: '내가 선택한 단지가 가치가 어떠한지, 그리고 비교평가를 통해 저평가인지 아닌지 평가해 봐요.',
  },
  {
    key: 'liquidity',
    title: '환금성',
    question: '팔고 싶을 때 팔 수 있는가',
    guide: `${LIQUID_HOUSEHOLDS}세대 이상 아파트인지, 1~3층·탑층처럼 환금성이 낮은 층은 아닌지 확인해요.`,
  },
  {
    key: 'returns',
    title: '수익률',
    question: '투자금 대비 얼마나 돌아오는가',
    guide: '투자금 대비 목표 수익률을 달성할 수 있는지 과거 수익률로 예상해 봐요.',
  },
  {
    key: 'principal',
    title: '원금보존',
    question: '지역별 적정 전세가율',
    guide: '적정 전세가율 대비 높은지 낮은지 확인하고, 투자금(원금)을 지킬 수 있는지 판단해 봐요.',
  },
  {
    key: 'risk',
    title: '리스크 대비',
    question: '역전세 대비가 가능한가',
    guide: '지역의 적정 입주물량 대비 앞으로의 입주물량을 보고 역전세에 대비할 수 있는지 판단해 봐요.',
  },
];

/** 세대수로 환금성을 미리 짚어 준다. 층은 단지 정보로 알 수 없어 사용자가 판단한다 */
export function suggestLiquidity(households: number | null): Ox {
  if (households === null) return null;
  return households >= LIQUID_HOUSEHOLDS ? 'O' : 'X';
}
