import type { NativePaymentsChangeEventsInterface } from '../interface/native-payments-change-events.interface';
import type { NativePaymentsRetryInterface } from '../interface/native-payments-retry.interface';
import type { Spec } from '../NativePayments';

type NativePaymentsOptionalInterface = NativePaymentsChangeEventsInterface & NativePaymentsRetryInterface;

export type NativePaymentsType = NativePaymentsOptionalInterface & Omit<Spec, keyof NativePaymentsOptionalInterface>;
