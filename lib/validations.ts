import { z } from "zod";

// Passwords everyone guesses first; refused even when they meet the length rule.
const COMMON_PASSWORDS = new Set([
  "password1", "password12", "password123", "password1234", "passw0rd123", "1234567890", "12345678910",
  "qwerty1234", "qwertyuiop1", "1q2w3e4r5t", "abc1234567", "abcd123456", "iloveyou123", "welcome123",
  "admin12345", "letmein123", "explore123", "explore1234", "cambodia123", "travel1234", "123456789a",
  "a123456789", "1qaz2wsx3edc", "zaq12wsxcde", "football123", "sunshine123", "princess123", "monkey12345",
]);

/**
 * The password rule for every account (customers and staff): 10–72 characters with
 * letters and numbers. 72 is bcrypt's limit: anything longer would be silently cut off.
 */
export const passwordSchema = z
  .string()
  .min(10, "Use at least 10 characters for your password")
  .max(72, "Use 72 characters or fewer for your password")
  .refine((value) => /[A-Za-z]/.test(value) && /\d/.test(value), "Use both letters and numbers in your password")
  .refine((value) => new Set(value).size >= 5 && !COMMON_PASSWORDS.has(value.toLowerCase()), "This password is too easy to guess");

export const registerSchema = z.object({
  name: z.string().trim().min(2, "Enter your full name").max(80),
  email: z.string().trim().email("Enter a valid email").max(254),
  password: passwordSchema,
});
export type RegisterInput = z.infer<typeof registerSchema>;

export const loginSchema = z.object({
  email: z.string().trim().email("Enter a valid email").max(254),
  password: z.string().min(1, "Enter your password").max(200),
});
export type LoginInput = z.infer<typeof loginSchema>;

export const contactMessageSchema = z.object({
  name: z.string().min(2, "Enter your name").max(80),
  email: z.string().email("Enter a valid email"),
  subject: z.string().min(3, "Add a subject").max(120),
  message: z.string().min(10, "Tell us a bit more about the issue").max(2000),
});
export type ContactMessageInput = z.infer<typeof contactMessageSchema>;

export const travelerSchema = z.object({
  fullName: z.string().min(2, "Full name is required"),
  email: z.string().email().optional().or(z.literal("")),
  phone: z.string().optional(),
  nationality: z.string().min(2, "Nationality is required"),
});

export const createBookingSchema = z.object({
  tourId: z.string().uuid(),
  tourDateId: z.string().uuid(),
  travelers: z.coerce.number().int().min(1, "At least 1 traveler required").max(20),
  contactEmail: z.string().email(),
  contactPhone: z.string().min(5, "Enter a valid phone number"),
  notes: z.string().max(1000).optional(),
  travelerDetails: z.array(travelerSchema).min(1),
});
export type CreateBookingInput = z.infer<typeof createBookingSchema>;

export const updateBookingStatusSchema = z.object({
  bookingId: z.string().uuid(),
  status: z.enum(["PENDING", "CONFIRMED", "CANCELLED", "COMPLETED"]).optional(),
  paymentStatus: z.enum(["UNPAID", "PAID", "REFUNDED"]).optional(),
});

export const countrySchema = z.object({
  name: z.string().min(2),
  slug: z.string().min(2),
  description: z.string().min(10),
  heroImage: z.string().url(),
  continent: z.string().optional(),
  regionId: z.string().uuid().nullable().optional(),
  badge: z.enum(["Popular", "New", "Top Seller"]).nullable().optional(),
  displayOrder: z.coerce.number().int().min(0).default(0),
  currency: z.string().optional(),
  language: z.string().optional(),
  bestTimeToVisit: z.string().optional(),
  isActive: z.coerce.boolean().default(true),
});
export type CountryInput = z.infer<typeof countrySchema>;

export const destinationSchema = z.object({
  name: z.string().min(2),
  slug: z.string().min(2),
  description: z.string().min(10),
  heroImage: z.string().url(),
  countryId: z.string().uuid(),
  attractions: z.array(z.string()).default([]),
  isActive: z.coerce.boolean().default(true),
});
export type DestinationInput = z.infer<typeof destinationSchema>;

export const itineraryItemSchema = z.object({
  dayNumber: z.coerce.number().int().min(1),
  title: z.string().min(2),
  description: z.string().min(2),
});

export const tourSchema = z.object({
  title: z.string().min(3),
  slug: z.string().min(3),
  summary: z.string().min(10).max(240),
  description: z.string().min(20),
  countryId: z.string().uuid(),
  destinationId: z.string().uuid(),
  durationDays: z.coerce.number().int().min(1).max(30),
  price: z.coerce.number().int().min(1), // cents
  maxTravelers: z.coerce.number().int().min(1),
  tourType: z.enum([
    "ADVENTURE",
    "CULTURAL",
    "BEACH",
    "WILDLIFE",
    "CITY",
    "CRUISE",
    "FOOD",
    "LUXURY",
    "FAMILY",
    "TREKKING",
  ]),
  status: z.enum(["DRAFT", "PUBLISHED", "ARCHIVED"]).default("DRAFT"),
  meetingPoint: z.string().min(4),
  included: z.array(z.string()).default([]),
  excluded: z.array(z.string()).default([]),
  isFeatured: z.coerce.boolean().default(false),
  images: z.array(z.object({ url: z.string().url(), alt: z.string().optional(), isMain: z.boolean().optional() })).default([]),
  itinerary: z.array(itineraryItemSchema).default([]),
});
export type TourInput = z.infer<typeof tourSchema>;

const slugSchema = z.string().trim().min(2).max(100).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Use lowercase letters, numbers, and hyphens");
const imageUrlSchema = z.string().trim().url("Enter a valid image URL");
/** A photo uploaded through the site and stored in the database (lib/storage.ts). */
const storedImagePath = /^\/api\/images\/[0-9a-f-]{36}$/;
const guideProfileImageSchema = z.string().trim().refine(
  (value) =>
    /^\/images\/uploads\/guides\/[0-9a-f-]+\.(?:jpg|png|webp)$/i.test(value) ||
    storedImagePath.test(value) ||
    imageUrlSchema.safeParse(value).success,
  "Enter a valid image URL or upload an image",
);

export const travelCategorySchema = z.object({
  name: z.string().trim().min(2).max(80),
  slug: slugSchema,
  description: z.string().trim().min(10).max(500),
  imageUrl: imageUrlSchema,
  isActive: z.coerce.boolean().default(true),
});
export type TravelCategoryInput = z.infer<typeof travelCategorySchema>;

export const travelArticleSchema = z.object({
  title: z.string().trim().min(5).max(160),
  slug: slugSchema,
  summary: z.string().trim().min(20).max(400),
  content: z.string().trim().min(50).max(30000),
  coverImage: imageUrlSchema,
  readingMinutes: z.coerce.number().int().min(1).max(60),
  categoryId: z.string().uuid(),
  status: z.enum(["DRAFT", "PUBLISHED", "ARCHIVED"]).default("DRAFT"),
  isFeatured: z.coerce.boolean().default(false),
});
export type TravelArticleInput = z.infer<typeof travelArticleSchema>;

export const tourGuideSchema = z.object({
  name: z.string().trim().min(2).max(100),
  slug: slugSchema,
  profileImage: guideProfileImageSchema,
  guideType: z.enum(["LOCAL", "INTERNATIONAL"]),
  nationality: z.string().trim().min(2).max(80),
  countryId: z.string().uuid(),
  city: z.string().trim().min(2).max(100),
  languages: z.array(z.string().trim().min(2).max(40)).min(1).max(12),
  yearsExperience: z.coerce.number().int().min(0).max(70),
  specialization: z.string().trim().min(2).max(160),
  biography: z.string().trim().max(5000).default(""),
  email: z.string().trim().email().max(254).optional().or(z.literal("")),
  phone: z.string().trim().max(40).optional().or(z.literal("")),
  status: z.enum(["PENDING_VERIFICATION", "ACTIVE", "INACTIVE"]).default("PENDING_VERIFICATION"),
  isVerified: z.coerce.boolean().default(false),
});
export type TourGuideInput = z.infer<typeof tourGuideSchema>;

export const newsletterSubscriptionSchema = z.object({
  email: z.string().trim().email("Enter a valid email address").max(254).transform((email) => email.toLowerCase()),
});
export type NewsletterSubscriptionInput = z.infer<typeof newsletterSubscriptionSchema>;

export const tourGuideAssignmentSchema = z.object({
  tourDateId: z.string().uuid(),
  guideId: z.union([z.string().uuid(), z.literal("")]),
});

export const tourDateSchema = z.object({
  tourId: z.string().uuid(),
  startDate: z.coerce.date(),
  endDate: z.coerce.date(),
  availableSlots: z.coerce.number().int().min(1),
  specialPrice: z.coerce.number().int().optional(),
  /** When the discount stops. Required whenever there is a special price: discounts are never open-ended. */
  discountEndsAt: z.coerce.date().nullable().optional(),
  isDisabled: z.coerce.boolean().default(false),
}).refine((date) => !date.specialPrice || Boolean(date.discountEndsAt), {
  path: ["discountEndsAt"],
  message: "Set how many days the discount lasts.",
}).refine((date) => !date.discountEndsAt || date.discountEndsAt > new Date(), {
  path: ["discountEndsAt"],
  message: "The discount end date must be in the future.",
});
export type TourDateInput = z.infer<typeof tourDateSchema>;

export const tourDateRescheduleSchema = z.object({
  startDate: z.coerce.date(),
  endDate: z.coerce.date(),
  specialPrice: z.number().int().positive().nullable().optional(),
  discountEndsAt: z.coerce.date().nullable().optional(),
}).refine((date) => date.endDate >= date.startDate, {
  path: ["endDate"],
  message: "End date must be on or after the start date.",
}).refine((date) => !date.specialPrice || Boolean(date.discountEndsAt), {
  path: ["discountEndsAt"],
  message: "Set how many days the discount lasts.",
}).refine((date) => !date.discountEndsAt || date.discountEndsAt > new Date(), {
  path: ["discountEndsAt"],
  message: "The discount end date must be in the future.",
});

export const tourDatePricingSchema = z.object({
  discountPercent: z.coerce.number().int().min(1).max(99).nullable(),
});

export const tourFilterSchema = z.object({
  q: z.string().optional(),
  country: z.string().optional(),
  destination: z.string().optional(),
  minPrice: z.coerce.number().optional(),
  maxPrice: z.coerce.number().optional(),
  duration: z.string().optional(), // "1-3" | "4-7" | "8+"
  rating: z.coerce.number().optional(),
  tourType: z.string().optional(),
  sort: z.enum(["recommended", "price-asc", "price-desc", "rating", "newest"]).default("recommended"),
  page: z.coerce.number().default(1),
});

export const dealSettingsSchema = z
  .object({
    dealsEnabled: z.boolean(),
    dealsLimit: z.coerce.number().int().min(1, "Show at least 1 deal").max(24, "Show at most 24 deals"),
  });
export type DealSettingsInput = z.infer<typeof dealSettingsSchema>;

const optionalSocialUrl = z
  .string()
  .trim()
  .max(300)
  .transform((value) => value || null)
  .refine((value) => value === null || /^https:\/\/\S+$/i.test(value), "Social links must start with https://")
  .nullable()
  .optional();

export const teamMemberSchema = z.object({
  name: z.string().trim().min(2, "Enter a name").max(80),
  role: z.string().trim().min(2, "Enter a role, e.g. Founder or Mentor").max(80),
  group: z.enum(["MENTOR", "TEAM"]),
  photo: z
    .string()
    .trim()
    .refine(
      (value) =>
        /^\/images\/uploads\/team\/[0-9a-f-]+\.(?:jpg|png|webp)$/i.test(value) ||
        storedImagePath.test(value) ||
        /^https:\/\/\S+$/i.test(value),
      "Upload a photo or enter an https:// image URL"
    ),
  bio: z
    .string()
    .trim()
    .max(300, "Keep the bio under 300 characters")
    .transform((value) => value || null)
    .nullable()
    .optional(),
  facebookUrl: optionalSocialUrl,
  instagramUrl: optionalSocialUrl,
  linkedinUrl: optionalSocialUrl,
  telegramUrl: optionalSocialUrl,
  xUrl: optionalSocialUrl,
  websiteUrl: optionalSocialUrl,
  displayOrder: z.coerce.number().int().min(0).max(999).default(0),
  isActive: z.boolean().default(true),
});
export type TeamMemberInput = z.input<typeof teamMemberSchema>;
