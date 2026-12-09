import { z } from 'zod';
import { capturePhone } from './phoneValidation';

const mobilePhone=z.string().transform((value,ctx)=>{const normalized=capturePhone(value);if(!normalized){ctx.addIssue({code:'custom',message:'Enter a complete 11-digit Nigerian mobile number or +234 equivalent.'});return z.NEVER;}return normalized;});

// Farmer validation schema — all core identity, contact & location fields are compulsory;
// only fields a farmer may not have (email, whatsAppNumber, middleName, photoUrl) are optional.
export const farmerSchema = z.object({
  nin: z.string().min(1, 'NIN is required').transform((val, ctx) => {
    const cleaned = val.replace(/\D/g, '');
    if (cleaned.length !== 11) {
      ctx.addIssue({ code: 'custom', message: 'NIN must be exactly 11 digits' });
      return z.NEVER;
    }
    return cleaned;
  }),
  firstName: z.string().min(2, 'First name must be at least 2 characters'),
  middleName: z.string().optional().or(z.literal('')),
  lastName: z.string().min(2, 'Last name must be at least 2 characters'),
  dateOfBirth: z.string().min(1, 'Date of birth is required').transform((val, ctx) => {
    const date = new Date(val);
    if (isNaN(date.getTime())) {
      ctx.addIssue({ code: 'custom', message: 'Invalid date of birth format' });
      return z.NEVER;
    }
    return date.toISOString();
  }),
  gender: z.string().min(1, 'Gender is required').transform((val, ctx) => {
    const upper = val.trim().toUpperCase();
    if (upper === 'M' || upper === 'MALE') return 'Male';
    if (upper === 'F' || upper === 'FEMALE') return 'Female';
    ctx.addIssue({ code: 'custom', message: 'Invalid gender. Expected Male or Female' });
    return z.NEVER;
  }),
  phone: mobilePhone,
  email: z.string().optional().or(z.literal('')).transform(val => {
    if (!val || val === '') return undefined;
    // Validate email format
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(val)) {
      throw new Error('Invalid email address');
    }
    return val;
  }),
  whatsAppNumber: z.union([z.literal(''),mobilePhone]).optional().transform(val=>val===''?undefined:val),
  employmentStatus: z.string().min(1, 'Employment status is required'),
  maritalStatus: z.string().min(1, 'Marital status is required').transform((val, ctx) => {
    const normalized = val.trim().charAt(0).toUpperCase() + val.trim().slice(1).toLowerCase();
    const allowedValues = ['Single', 'Married', 'Divorced', 'Widowed'];
    if (!allowedValues.includes(normalized)) {
      ctx.addIssue({ code: 'custom', message: `Invalid marital status. Expected one of: ${allowedValues.join(', ')}` });
      return z.NEVER;
    }
    return normalized;
  }),
  address: z.string().min(3, 'Residential address is required'),
  state: z.string().min(1, 'State is required'),
  lga: z.string().min(1, 'Local Government (LGA) is required'),
  ward: z.string().min(1, 'Ward is required'),
  latitude: z.number().optional(),
  longitude: z.number().optional(),
  photoUrl: z.string().optional().or(z.literal('')).transform(val => val === '' ? undefined : val),
  pollingUnit: z.string().min(1, 'Polling Unit is required'),
  bankName: z.string().optional().or(z.literal('')).transform(val => val === '' ? undefined : val),
  accountName: z.string().optional().or(z.literal('')).transform(val => val === '' ? undefined : val),
  accountNumber: z.string().optional().or(z.literal('')).transform(val => {
    if (!val || val === '') return undefined;
    if (!/^\d{10}$/.test(val)) {
      throw new Error('Account number must be exactly 10 digits');
    }
    return val;
  }),
  bvn: z.string().optional().or(z.literal('')).transform(val => {
    if (!val || val === '') return undefined;
    if (!/^\d{11}$/.test(val)) {
      throw new Error('BVN must be exactly 11 digits');
    }
    return val;
  }),
  farmOwnership:z.string().optional(),
  farmingSeason:z.string().optional(),
  farmSize: z.number().positive('Farm size must be positive').optional(),
  primaryCrop: z.string().optional().or(z.literal('')).transform(val => val === '' ? undefined : val),
  secondaryCrop: z.string().optional().or(z.literal('')).transform(val => val === '' ? undefined : val),
  farmingExperience: z.number().nonnegative('Farming experience cannot be negative').optional(),
  farmLatitude: z.number().optional(),
  farmLongitude: z.number().optional(),
  farmPolygon: z.any().optional(),
  clusterId: z.string().min(1, 'Cluster assignment is required'),
  referees: z.array(z.lazy(() => refereeSchema)).optional(),
});

// Referee validation schema
export const refereeSchema = z.object({
  firstName: z.string().min(2, 'First name must be at least 2 characters'),
  lastName: z.string().min(2, 'Last name must be at least 2 characters'),
  phone: z.string().length(11, 'Phone number must be exactly 11 digits').regex(/^\d+$/, 'Phone must contain only digits'),
  relationship: z.string().min(2, 'Relationship must be specified'),
});

// User validation schema
export const userSchema = z.object({
  email: z.string().email('Invalid email address'),
  displayName: z.string().optional(),
  role: z.enum(['agent', 'admin']).default('agent'),
});
