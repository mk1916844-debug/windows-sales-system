import { ImmediatePaymentMethod, SaleRecord } from '../types';

export type TenderAmounts = Record<ImmediatePaymentMethod, number>;

export const getSaleTenderAmounts = (sale: SaleRecord): TenderAmounts => {
  if (sale.paymentBreakdown) {
    return {
      cash: Math.max(0, Number(sale.paymentBreakdown.cash) || 0),
      vodafone: Math.max(0, Number(sale.paymentBreakdown.vodafone) || 0),
      instapay: Math.max(0, Number(sale.paymentBreakdown.instapay) || 0),
    };
  }
  if (sale.paymentMethod === 'credit') {
    return {
      cash: sale.downPaymentMethod === 'cash' ? sale.paidNow : 0,
      vodafone: sale.downPaymentMethod === 'vodafone' ? sale.paidNow : 0,
      instapay: sale.downPaymentMethod === 'instapay' ? sale.paidNow : 0,
    };
  }
  return {
    cash: sale.paymentMethod === 'cash' ? sale.total : 0,
    vodafone: sale.paymentMethod === 'vodafone' ? sale.total : 0,
    instapay: sale.paymentMethod === 'instapay' ? sale.total : 0,
  };
};

export const dominantPaymentMethod = (
  amounts: Partial<TenderAmounts>
): ImmediatePaymentMethod => {
  const entries = (['cash', 'vodafone', 'instapay'] as const).map((method) => [method, amounts[method] || 0] as const);
  return entries.sort((a, b) => b[1] - a[1])[0]?.[0] || 'cash';
};

export const serviceModeLabel = (mode?: string): string => {
  if (mode === 'lounge') return 'صالة';
  if (mode === 'outdoor') return 'جلسة خارجية';
  if (mode === 'takeaway') return 'Takeaway';
  return '';
};
