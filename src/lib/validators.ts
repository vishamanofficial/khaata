import { z } from 'zod';

const decimalString = z
  .union([z.string(), z.number()])
  .transform((v) => String(v).trim())
  .refine((v) => /^-?\d+(\.\d{1,8})?$/.test(v), 'Must be a valid decimal number');

const positiveDecimalString = decimalString.refine(
  (v) => Number(v) > 0,
  'Amount must be greater than zero'
);

const currencyCode = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z]{3}$/, 'Currency must be a 3-letter ISO code');

const objectId = z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid identifier');

export const registerSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(100),
  email: z.string().trim().toLowerCase().email('Enter a valid email address').max(180),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .max(128, 'Password is too long')
    .regex(/[A-Za-z]/, 'Password must contain a letter')
    .regex(/[0-9]/, 'Password must contain a number'),
});

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email('Enter a valid email address'),
  password: z.string().min(1, 'Password is required'),
});

export const forgotPasswordSchema = z.object({
  email: z.string().trim().toLowerCase().email('Enter a valid email address'),
});

export const resetPasswordSchema = z.object({
  token: z.string().min(16, 'Invalid reset token'),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .max(128)
    .regex(/[A-Za-z]/, 'Password must contain a letter')
    .regex(/[0-9]/, 'Password must contain a number'),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required'),
  newPassword: z
    .string()
    .min(8, 'New password must be at least 8 characters')
    .max(128)
    .regex(/[A-Za-z]/, 'Password must contain a letter')
    .regex(/[0-9]/, 'Password must contain a number'),
});

export const updateProfileSchema = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  baseCurrency: currencyCode.optional(),
  timezone: z.string().trim().min(2).max(80).optional(),
  dateFormat: z.enum(['DD/MM/YYYY', 'MM/DD/YYYY', 'YYYY-MM-DD']).optional(),
});

export const onboardingSchema = z.object({
  name: z.string().trim().min(2).max(100),
  baseCurrency: currencyCode,
  timezone: z.string().trim().min(2).max(80),
  dateFormat: z.enum(['DD/MM/YYYY', 'MM/DD/YYYY', 'YYYY-MM-DD']),
  initialAccount: z
    .object({
      name: z.string().trim().min(1).max(80),
      type: z.enum(['cash', 'bank', 'savings', 'credit_card', 'wallet', 'other']),
      currency: currencyCode.optional(),
      openingBalance: decimalString.optional(),
      color: z.string().max(20).optional(),
    })
    .optional()
    .nullable(),
});

export const createAccountSchema = z.object({
  name: z.string().trim().min(1, 'Account name is required').max(80),
  type: z.enum(['cash', 'bank', 'savings', 'credit_card', 'wallet', 'other']),
  currency: currencyCode,
  openingBalance: decimalString.default('0'),
  icon: z.string().trim().max(40).default('landmark'),
  color: z.string().trim().max(20).default('#0F172A'),
  statementDay: z.number().int().min(1).max(31).optional().nullable(),
  dueDay: z.number().int().min(1).max(31).optional().nullable(),
});

export const updateAccountSchema = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  type: z.enum(['cash', 'bank', 'savings', 'credit_card', 'wallet', 'other']).optional(),
  icon: z.string().trim().max(40).optional(),
  color: z.string().trim().max(20).optional(),
  statementDay: z.number().int().min(1).max(31).optional().nullable(),
  dueDay: z.number().int().min(1).max(31).optional().nullable(),
  isArchived: z.boolean().optional(),
});

export const createCategorySchema = z.object({
  name: z.string().trim().min(1, 'Category name is required').max(60),
  type: z.enum(['expense', 'income']),
  icon: z.string().trim().max(40).default('tag'),
  color: z.string().trim().max(20).default('#3E8E7E'),
  sortOrder: z.number().int().min(0).max(999).default(100),
});

export const updateCategorySchema = z.object({
  name: z.string().trim().min(1).max(60).optional(),
  icon: z.string().trim().max(40).optional(),
  color: z.string().trim().max(20).optional(),
  sortOrder: z.number().int().min(0).max(999).optional(),
  isArchived: z.boolean().optional(),
});

export const createTransactionSchema = z
  .object({
    type: z.enum(['expense', 'income', 'transfer']),
    accountId: objectId,
    toAccountId: objectId.optional().nullable(),
    categoryId: objectId.optional().nullable(),
    amount: positiveDecimalString,
    currency: currencyCode.optional(),
    manualExchangeRate: positiveDecimalString.optional().nullable(),
    date: z.string().refine((v) => !Number.isNaN(Date.parse(v)), 'Invalid date'),
    description: z.string().trim().max(200).default(''),
    notes: z.string().trim().max(1000).default(''),
    tags: z.array(z.string().trim().min(1).max(32)).max(15).default([]),
    receiptUrl: z.string().trim().max(300000).default(''),
    idempotencyKey: z.string().trim().max(120).optional(),
    source: z.enum(['web', 'quick_add', 'offline_sync', 'api']).default('web'),
  })
  .superRefine((data, ctx) => {
    if (data.type === 'transfer') {
      if (!data.toAccountId) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['toAccountId'],
          message: 'Destination account is required for transfers',
        });
      } else if (data.toAccountId === data.accountId) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['toAccountId'],
          message: 'Source and destination accounts must be different',
        });
      }
    }
  });

export const updateTransactionSchema = z.object({
  type: z.enum(['expense', 'income', 'transfer']).optional(),
  accountId: objectId.optional(),
  toAccountId: objectId.optional().nullable(),
  categoryId: objectId.optional().nullable(),
  amount: positiveDecimalString.optional(),
  currency: currencyCode.optional(),
  manualExchangeRate: positiveDecimalString.optional().nullable(),
  date: z
    .string()
    .refine((v) => !Number.isNaN(Date.parse(v)), 'Invalid date')
    .optional(),
  description: z.string().trim().max(200).optional(),
  notes: z.string().trim().max(1000).optional(),
  tags: z.array(z.string().trim().min(1).max(32)).max(15).optional(),
  receiptUrl: z.string().trim().max(300000).optional(),
});

export const createBudgetSchema = z.object({
  name: z.string().trim().min(1, 'Budget name is required').max(80),
  scope: z.enum(['overall', 'category']),
  categoryId: objectId.optional().nullable(),
  period: z.enum(['weekly', 'monthly', 'custom']),
  amount: positiveDecimalString,
  currency: currencyCode.optional(),
  startDate: z.string().optional().nullable(),
  endDate: z.string().optional().nullable(),
});

export const updateBudgetSchema = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  amount: positiveDecimalString.optional(),
  period: z.enum(['weekly', 'monthly', 'custom']).optional(),
  startDate: z.string().optional().nullable(),
  endDate: z.string().optional().nullable(),
  isArchived: z.boolean().optional(),
});
