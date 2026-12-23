import type { PaymentKind } from '@wedding/shared';

export const PAYMENT_KIND: Record<PaymentKind, string> = { advance: 'Advance', balance: 'Balance', refund: 'Refund', commission: 'Commission' };
