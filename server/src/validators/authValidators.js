const { z } = require('zod');
const email = z.string().trim().toLowerCase().email('Enter a valid email address');
const password = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(128)
  .regex(/[a-z]/, 'Password must contain a lowercase letter')
  .regex(/[A-Z]/, 'Password must contain an uppercase letter')
  .regex(/[0-9]/, 'Password must contain a number');
const empty = z.object({}).strict().optional();
const registerSchema = z.object({
  body: z
    .object({
      name: z.string().trim().min(2).max(80),
      email,
      password,
      phone: z
        .string()
        .trim()
        .regex(/^[+0-9 ()-]{7,20}$/)
        .optional(),
    })
    .strict(),
  query: empty,
  params: empty,
});
const registerVerifySchema = z.object({
  body: z.object({ email, otp: z.string().regex(/^\d{6}$/, 'Enter the 6-digit code') }).strict(),
  query: empty,
  params: empty,
});
const loginSchema = z.object({
  body: z.object({ email, password: z.string().min(1).max(128) }).strict(),
  query: empty,
  params: empty,
});
const forgotPasswordSchema = z.object({
  body: z.object({ email }).strict(),
  query: empty,
  params: empty,
});
const resetPasswordSchema = z.object({
  body: z.object({ password }).strict(),
  query: empty,
  params: z.object({ token: z.string().regex(/^[a-f0-9]{64}$/) }).strict(),
});
const verifyEmailSchema = z.object({
  body: empty,
  query: empty,
  params: z.object({ token: z.string().regex(/^[a-f0-9]{64}$/) }).strict(),
});
const changePasswordSchema = z.object({
  body: z
    .object({ currentPassword: z.string().min(1).max(128), newPassword: password })
    .strict()
    .refine((v) => v.currentPassword !== v.newPassword, {
      message: 'New password must be different',
    }),
  query: empty,
  params: empty,
});
const updateProfileSchema = z.object({
  body: z
    .object({
      name: z.string().trim().min(2).max(80).optional(),
      phone: z
        .string()
        .trim()
        .regex(/^[+0-9 ()-]{7,20}$/)
        .nullable()
        .optional(),
    })
    .strict()
    .refine((v) => Object.keys(v).length > 0, { message: 'Provide at least one field to update' }),
  query: empty,
  params: empty,
});
module.exports = {
  registerSchema,
  registerVerifySchema,
  loginSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
  verifyEmailSchema,
  changePasswordSchema,
  updateProfileSchema,
};
