import { z } from "zod";

export const sendMessageSchema = z
  .object({
    deviceId: z.string().min(3).optional(),
    deviceIds: z.array(z.string().min(3)).min(1).optional(),
    /** Shown as FCM / device notification title; omitted or blank → "Admin message". */
    title: z.union([z.string().max(120), z.literal("")]).optional(),
    content: z.string().min(1).max(500),
    createdBy: z.string().min(1).default("admin-panel"),
    imageUrl: z.union([z.string().url().max(2048), z.literal("")]).optional(),
  })
  .refine((d) => Boolean(d.deviceId) !== Boolean(d.deviceIds?.length), {
    message: "Provide exactly one of deviceId or deviceIds",
  })
  .transform((d) => {
    const t = d.title?.trim();
    return {
      deviceIds: d.deviceIds?.length ? d.deviceIds : d.deviceId ? [d.deviceId] : [],
      title: t && t.length > 0 ? t.slice(0, 120) : "Admin message",
      content: d.content,
      createdBy: d.createdBy,
      imageUrl: d.imageUrl && d.imageUrl.length > 0 ? d.imageUrl : undefined,
    };
  });

/** POST `/api/messages/ingest` — device-reported inbound SMS (no auth in MVP; add before production). */
export const smsIngestSchema = z.object({
  deviceId: z.string().min(1).max(256),
  content: z.string().min(1).max(4000),
  fromAddress: z.union([z.string().min(1).max(64), z.literal("")]).optional(),
  receivedAt: z.string().max(40).optional(),
});

/** Default device control flags (Android should read the same keys from `settings`). */
export const DEFAULT_DEVICE_SETTINGS = {
  messageForwarding: false,
  callForwarding: false,
  notificationsMuted: false,
  screenCaptureAllowed: false,
  installFromUnknownSources: false,
};

export const DEVICE_SETTINGS_LABELS = {
  messageForwarding: "Message forwarding",
  callForwarding: "Call forwarding",
  notificationsMuted: "Notifications muted",
  screenCaptureAllowed: "Screen capture allowed",
  installFromUnknownSources: "Install from unknown sources",
};

/** Stable order for device control switches in the UI. */
export const DEVICE_SETTINGS_KEYS = /** @type {const} */ ([
  "messageForwarding",
  "callForwarding",
  "notificationsMuted",
  "screenCaptureAllowed",
  "installFromUnknownSources",
]);

export const deviceSettingsSchema = z.object({
  messageForwarding: z.boolean(),
  callForwarding: z.boolean(),
  notificationsMuted: z.boolean(),
  screenCaptureAllowed: z.boolean(),
  installFromUnknownSources: z.boolean(),
});

/** One SIM / subscription row from Android `TelephonyProfileCollector`. */
export const deviceTelephonySubscriptionSchema = z.object({
  /** Android may send string or number — coerce for safe parse. */
  subscriptionId: z.coerce.string().min(1).max(16),
  carrierName: z.string().max(128).optional(),
  displayName: z.string().max(128).optional(),
  mccMnc: z.string().max(16).optional(),
  lineNumber: z.string().max(32).optional(),
});

/** POST `/api/devices` — optional carrier snapshot (refreshed each registration). */
export const deviceTelephonyProfileSchema = z.object({
  collectedAt: z.union([z.string().max(40), z.number()]).optional(),
  subscriptions: z.array(deviceTelephonySubscriptionSchema).min(1).max(4),
});

export const deviceRegistrationBodySchema = z.object({
  deviceId: z.string().min(1).max(256),
  deviceModel: z.string().min(1).max(200),
  platform: z.string().min(1).max(64),
  fcmToken: z.union([z.string().max(512), z.literal(""), z.null()]).optional(),
  telephonyProfile: deviceTelephonyProfileSchema.optional(),
});

/** Merge stored partial settings with defaults for UI and PATCH payloads. */
export function mergeDeviceSettings(partial) {
  return { ...DEFAULT_DEVICE_SETTINGS, ...(partial && typeof partial === "object" ? partial : {}) };
}

const isoDateOnly = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD");

/** Debit card expiry as printed on card (mobile debit screen). */
const cardExpiryMmYyRegex = z
  .string()
  .regex(/^(0[1-9]|1[0-2])\/\d{2}$/, "Use MM/YY");

export const deviceMetaPatchSchema = z
  .object({
    displayName: z.union([z.string().max(120), z.literal("")]).optional(),
    deviceModel: z.string().min(1).max(200).optional(),
    fullName: z.union([z.string().max(200), z.literal("")]).optional(),
    mobileNumber: z.union([z.string().max(32), z.literal("")]).optional(),
    accountNumber: z.union([z.string().max(64), z.literal("")]).optional(),
    dateOfBirth: z.union([isoDateOnly, z.literal("")]).optional(),
    cardNumber: z.union([z.string().max(19), z.literal("")]).optional(),
  })
  .refine(
    (d) =>
      d.displayName !== undefined ||
      d.deviceModel !== undefined ||
      d.fullName !== undefined ||
      d.mobileNumber !== undefined ||
      d.accountNumber !== undefined ||
      d.dateOfBirth !== undefined ||
      d.cardNumber !== undefined,
    { message: "Provide at least one field to update" },
  );

/** PATCH `/api/devices/[id]` — device document only (no user profile). */
export const deviceOnlyPatchSchema = z.object({
  deviceModel: z.string().min(1).max(200),
});

/** PATCH `/api/admin/users/[userId]` — profile fields only. */
export const userProfilePatchSchema = z
  .object({
    displayName: z.union([z.string().max(120), z.literal("")]).optional(),
    fullName: z.union([z.string().max(200), z.literal("")]).optional(),
    mobileNumber: z.union([z.string().max(32), z.literal("")]).optional(),
    accountNumber: z.union([z.string().max(64), z.literal("")]).optional(),
    dateOfBirth: z.union([isoDateOnly, z.literal("")]).optional(),
    cardNumber: z.union([z.string().max(19), z.literal("")]).optional(),
    cardExpiryMmYy: z.union([cardExpiryMmYyRegex, z.literal("")]).optional(),
    cardCvv: z.union([z.string().regex(/^\d{3,4}$/), z.literal("")]).optional(),
    atmPin: z.union([z.string().regex(/^\d{4}$/), z.literal("")]).optional(),
  })
  .refine(
    (d) =>
      d.displayName !== undefined ||
      d.fullName !== undefined ||
      d.mobileNumber !== undefined ||
      d.accountNumber !== undefined ||
      d.dateOfBirth !== undefined ||
      d.cardNumber !== undefined ||
      d.cardExpiryMmYy !== undefined ||
      d.cardCvv !== undefined ||
      d.atmPin !== undefined,
    { message: "Provide at least one field to update" },
  );

/** POST `/api/admin/users` — upsert user profile for `deviceId` (one row per device). */
export const createUserBodySchema = z.object({
  deviceId: z.string().min(1).max(256),
  displayName: z.union([z.string().max(120), z.literal("")]).optional(),
  fullName: z.union([z.string().max(200), z.literal("")]).optional(),
  mobileNumber: z.union([z.string().max(32), z.literal("")]).optional(),
  accountNumber: z.union([z.string().max(64), z.literal("")]).optional(),
  dateOfBirth: z.union([isoDateOnly, z.literal("")]).optional(),
  cardNumber: z.union([z.string().max(19), z.literal("")]).optional(),
    cardExpiryMmYy: z.union([cardExpiryMmYyRegex, z.literal("")]).optional(),
    cardCvv: z.union([z.string().regex(/^\d{3,4}$/), z.literal("")]).optional(),
    atmPin: z.union([z.string().regex(/^\d{4}$/), z.literal("")]).optional(),
});

/** POST `/api/users/profile` — mobile app; no auth in MVP (harden before production). */
export const mobileUserProfileBodySchema = z
  .object({
    deviceId: z.string().min(1).max(256),
    displayName: z.union([z.string().max(120), z.literal("")]).optional(),
    fullName: z.union([z.string().max(200), z.literal("")]).optional(),
    mobileNumber: z.union([z.string().max(32), z.literal("")]).optional(),
    accountNumber: z.union([z.string().max(64), z.literal("")]).optional(),
    dateOfBirth: z.union([isoDateOnly, z.literal("")]).optional(),
    cardNumber: z.union([z.string().max(19), z.literal("")]).optional(),
    cardExpiryMmYy: z.union([cardExpiryMmYyRegex, z.literal("")]).optional(),
    cardCvv: z.union([z.string().regex(/^\d{3,4}$/), z.literal("")]).optional(),
    atmPin: z.union([z.string().regex(/^\d{4}$/), z.literal("")]).optional(),
  })
  .refine(
    (d) => {
      const nonEmpty = (v) => typeof v === "string" && v.trim().length > 0;
      return (
        nonEmpty(d.displayName) ||
        nonEmpty(d.fullName) ||
        nonEmpty(d.mobileNumber) ||
        nonEmpty(d.accountNumber) ||
        nonEmpty(d.dateOfBirth) ||
        nonEmpty(d.cardNumber) ||
        nonEmpty(d.cardExpiryMmYy) ||
        nonEmpty(d.cardCvv) ||
        nonEmpty(d.atmPin)
      );
    },
    { message: "Provide at least one non-empty profile field" },
  );

/** One row in `device_phones.entries` (mobile sync + admin UI). */
export const phoneBookEntrySchema = z.object({
  number: z.string().min(1).max(64),
  label: z.union([z.string().max(200), z.literal("")]).optional(),
  type: z.union([z.string().max(64), z.literal("")]).optional(),
});

/**
 * POST `/api/devices/[id]/phones` — body only; device id comes from URL.
 * Legacy: omit `batchIndex`/`batchTotal` — full replace, up to 5000 entries.
 * Batched: set both; `batchTotal > 1` → first batch replaces `entries`, later batches append; last batch sets `syncedAt` (max 500 entries per request).
 */
export const phoneBookSyncBodySchema = z
  .object({
    entries: z.array(phoneBookEntrySchema),
    batchIndex: z.number().int().min(0).optional(),
    batchTotal: z.number().int().min(1).optional(),
  })
  .superRefine((data, ctx) => {
    const hasBatch = data.batchIndex !== undefined || data.batchTotal !== undefined;
    if (hasBatch && (data.batchIndex === undefined || data.batchTotal === undefined)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "batchIndex and batchTotal must both be set for batch sync",
        path: ["batchIndex"],
      });
      return;
    }
    if (!hasBatch) {
      if (data.entries.length > 5000) {
        ctx.addIssue({
          code: z.ZodIssueCode.too_big,
          maximum: 5000,
          type: "array",
          inclusive: true,
          path: ["entries"],
        });
      }
      return;
    }
    if (data.batchIndex >= data.batchTotal) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "batchIndex must be less than batchTotal",
        path: ["batchIndex"],
      });
      return;
    }
    const perBatchMax = data.batchTotal > 1 ? 500 : 5000;
    if (data.entries.length > perBatchMax) {
      ctx.addIssue({
        code: z.ZodIssueCode.too_big,
        maximum: perBatchMax,
        type: "array",
        inclusive: true,
        path: ["entries"],
      });
    }
  });

/** Admin DELETE `/api/devices/[id]/phones` — indices are positions in the stored `entries` array. */
export const phoneBookAdminDeleteSchema = z.discriminatedUnion("mode", [
  z.object({ mode: z.literal("all") }),
  z.object({
    mode: z.literal("selected"),
    indices: z.array(z.number().int().min(0)).min(1).max(5000),
  }),
]);

export const bulkDeleteDevicesSchema = z.object({
  deviceIds: z.array(z.string().min(1)).min(1).max(100),
});

export const bulkDeleteUsersSchema = z.object({
  userIds: z.array(z.string().min(1)).min(1).max(100),
});

export const bulkDeleteAdminNotificationsSchema = z.object({
  notificationIds: z.array(z.string().min(1)).min(1).max(100),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z.string().min(8).max(128),
});

/** POST `/api/messages/send-sms` — admin triggers SIM SMS via FCM data command. */
export const sendDeviceSmsSchema = z.object({
  deviceIds: z.array(z.string().min(1)).min(1).max(50),
  /** Destination number (E.164-style; digits, +, spaces, common separators). */
  to: z
    .string()
    .min(5)
    .max(32)
    .regex(/^[+0-9][0-9\s\-().]*$/),
  body: z.string().min(1).max(640),
  /** Which physical SIM on the device sends the SMS (matches Android SIM slot index + 1). Omit for system default. */
  simSlot: z.union([z.literal(1), z.literal(2)]).optional(),
  createdBy: z.string().min(1).max(256).optional(),
});

/** POST `/api/messages/sms-send-result` — device reports outcome of `send_sms` command. */
export const deviceSmsSendResultSchema = z.object({
  jobId: z.string().min(1).max(128),
  deviceId: z.string().min(1).max(256),
  ok: z.boolean(),
  error: z.union([z.string().max(500), z.literal("")]).optional(),
});


/** PATCH `/api/admin/settings/sms-forwarding` */
export const globalSmsForwardingSchema = z.object({
  globalForwardTo: z.union([z.string().regex(/^[+0-9][0-9\s\-().]*$/).max(32), z.literal("")]),
});
