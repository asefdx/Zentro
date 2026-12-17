import { z } from "zod";

export const DIVISIONS = ["Barishal", "Chattogram", "Dhaka", "Khulna", "Mymensingh", "Rajshahi", "Rangpur", "Sylhet"] as const;

// Same rules as the backend (it validates again; this is only for quick feedback).
export const BD_PHONE = /^(?:\+?88)?01[3-9]\d{8}$/;

export const addressSchema = z.object({
  recipientName: z.string().trim().min(2, "Enter the recipient's name").max(100),
  phone: z.string().trim().regex(BD_PHONE, "Enter a valid mobile number, e.g. 01712345678"),
  division: z.enum(DIVISIONS, { message: "Choose a division" }),
  district: z.string().trim().min(2, "Enter your district").max(60),
  area: z.string().trim().min(2, "Enter your area or thana").max(100),
  streetAddress: z.string().trim().min(5, "Enter house, road and other details").max(300),
});
export type AddressValues = z.infer<typeof addressSchema>;
