import { Prisma } from '../generated/prisma/client.js';

/** Business rule (change here only): inside Dhaka district 60 BDT, everywhere else 120 BDT. */
export const SHIPPING_FEE_DHAKA = new Prisma.Decimal(60);
export const SHIPPING_FEE_OUTSIDE_DHAKA = new Prisma.Decimal(120);

/** The eight administrative divisions of Bangladesh. */
export const DIVISIONS = [
  'Barishal',
  'Chattogram',
  'Dhaka',
  'Khulna',
  'Mymensingh',
  'Rajshahi',
  'Rangpur',
  'Sylhet',
] as const;

export function calculateShippingFee(district: string): Prisma.Decimal {
  return district.trim().toLowerCase() === 'dhaka'
    ? SHIPPING_FEE_DHAKA
    : SHIPPING_FEE_OUTSIDE_DHAKA;
}
