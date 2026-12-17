const { z } = require('zod');
const { normalizeIndianMobile, PHONE_ERROR } = require('./phone');

const passwordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(128)
  .regex(/[A-Za-z]/, 'Password must contain a letter')
  .regex(/\d/, 'Password must contain a number');

const objectId = z.string().regex(/^[a-f\d]{24}$/i, 'Invalid id');
const dateKey = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD');
const monthKey = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Month must be YYYY-MM');
const hhmm = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Time must be HH:mm')
  .nullable()
  .optional()
  .or(z.literal('').transform(() => null));

/** Indian mobile number, normalised to +91XXXXXXXXXX */
const phoneSchema = z.string({ required_error: 'Mobile number is required' }).transform((v, ctx) => {
  const n = normalizeIndianMobile(v);
  if (!n) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: PHONE_ERROR });
    return z.NEVER;
  }
  return n;
});

module.exports = { passwordSchema, objectId, dateKey, monthKey, hhmm, phoneSchema };
