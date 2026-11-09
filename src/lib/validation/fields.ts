import { z } from "zod";

export const idSchema = z.string().trim().min(1).max(120);
export const nameSchema = z.string().trim().min(1).max(120);
export const notesSchema = z.string().trim().max(1000).nullish();

function decimalString(integerDigits: number, decimalDigits: number, positive = false) {
  const pattern = new RegExp(
    `^(?:0|[1-9]\\d{0,${integerDigits - 1}})(?:\\.\\d{1,${decimalDigits}})?$`,
  );

  return z
    .string()
    .regex(pattern, `Use a decimal string with up to ${decimalDigits} decimal places`)
    .refine((value) => !positive || /[1-9]/.test(value), "Must be greater than zero");
}

export const quantitySchema = decimalString(7, 3, true); // DECIMAL(10,3)
export const nutrientSchema = decimalString(8, 2); // DECIMAL(10,2)
export const distanceSchema = decimalString(7, 3, true); // DECIMAL(10,3)
export const weightSchema = decimalString(4, 2, true); // DECIMAL(6,2)
