var __defProp = Object.defineProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};

// src/vercel.ts
import { handle } from "hono/vercel";

// src/app.ts
import { Hono as Hono19 } from "hono";
import { cors } from "hono/cors";
import { logger } from "hono/logger";

// src/config/env.ts
import dotenv from "dotenv";
import { z } from "zod";
dotenv.config();
var envSchema = z.object({
  PORT: z.string().optional().default("5000").transform((val) => parseInt(val, 10)).pipe(z.number().positive()),
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
  DATABASE_URL: z.string().min(1, "DATABASE_URL is required"),
  RATE_LIMIT: z.string().optional().default("100").transform((val) => parseInt(val, 10)).pipe(z.number().positive()),
  RATE_LIMIT_WINDOW: z.string().optional().default("60").transform((val) => parseInt(val, 10)).pipe(z.number().positive()),
  GOOGLE_CLIENT_ID: z.string().optional(),
  GOOGLE_CLIENT_SECRET: z.string().optional(),
  GOOGLE_REDIRECT_URI: z.string().optional(),
  // Firebase Admin credentials (service account). Optional at boot so the API can
  // start without them; token verification fails with 503 until they are provided.
  FIREBASE_PROJECT_ID: z.string().optional(),
  FIREBASE_CLIENT_EMAIL: z.string().optional(),
  FIREBASE_PRIVATE_KEY: z.string().optional(),
  // Comma-separated browser origins allowed by CORS
  CLIENT_ORIGIN: z.string().optional()
});
var parsedEnv;
function validateEnv() {
  const result = envSchema.safeParse(process.env);
  if (!result.success) {
    console.error("\u274C Environment validation failed with the following errors:");
    for (const issue of result.error.issues) {
      const path = issue.path.join(".") || "Root";
      console.error(`  - [${path}]: ${issue.message}`);
    }
    if (process.env.NODE_ENV !== "test") {
      process.exit(1);
    }
    throw new Error(
      `Environment validation failed:
` + result.error.issues.map((i) => `  - ${i.path.join(".")}: ${i.message}`).join("\n")
    );
  }
  parsedEnv = result.data;
  return parsedEnv;
}
var env = new Proxy({}, {
  get(_target, prop) {
    if (!parsedEnv) {
      const result = envSchema.safeParse(process.env);
      if (result.success) {
        parsedEnv = result.data;
      } else {
        if (prop === "PORT") return parseInt(process.env.PORT || "5000", 10);
        if (prop === "NODE_ENV") return process.env.NODE_ENV || "development";
        if (prop === "RATE_LIMIT") return parseInt(process.env.RATE_LIMIT || "100", 10);
        if (prop === "RATE_LIMIT_WINDOW") return parseInt(process.env.RATE_LIMIT_WINDOW || "60", 10);
        return process.env[prop] || "";
      }
    }
    return parsedEnv[prop];
  }
});

// src/middlewares/asyncHandler.ts
var asyncHandler = (fn) => {
  return async (c) => {
    try {
      const result = await fn(c);
      return result || c.json({ success: false, message: "No response" }, 500);
    } catch (error) {
      console.error("AsyncHandler Error:", error);
      if (error instanceof CustomError) {
        return c.json(
          {
            success: false,
            message: error.message,
            error: error.details,
            timestamp: (/* @__PURE__ */ new Date()).toISOString()
          },
          error.statusCode
        );
      }
      if (error instanceof Error && error.name === "ValidationError") {
        return c.json(
          {
            success: false,
            message: "Validation failed",
            error: error.message,
            timestamp: (/* @__PURE__ */ new Date()).toISOString()
          },
          400
        );
      }
      const errorMessage = error instanceof Error ? error.message : "Unknown error";
      return c.json(
        {
          success: false,
          message: "Internal server error",
          error: process.env.NODE_ENV === "development" ? errorMessage : "Something went wrong",
          timestamp: (/* @__PURE__ */ new Date()).toISOString()
        },
        500
      );
    }
  };
};
var CustomError = class extends Error {
  statusCode;
  details;
  constructor(message, statusCode = 500, details) {
    super(message);
    this.name = "CustomError";
    this.statusCode = statusCode;
    this.details = details;
    Error.captureStackTrace(this, this.constructor);
  }
};
var createError = {
  custom: (message, statusCode, details) => new CustomError(message, statusCode, details),
  badRequest: (message = "Bad Request", details) => new CustomError(message, 400, details),
  unauthorized: (message = "Unauthorized", details) => new CustomError(message, 401, details),
  forbidden: (message = "Forbidden", details) => new CustomError(message, 403, details),
  notFound: (message = "Not Found", details) => new CustomError(message, 404, details),
  conflict: (message = "Conflict", details) => new CustomError(message, 409, details),
  internal: (message = "Internal Server Error", details) => new CustomError(message, 500, details)
};

// src/middlewares/responseHandler.ts
var ResponseHandler = class _ResponseHandler {
  /**
   * Send a success response
   * @param c - Hono context
   * @param data - Response data
   * @param message - Success message
   * @param statusCode - HTTP status code (default: 200)
   * @returns JSON response
   */
  static success(c, data, message = "Success", statusCode = 200) {
    const response = {
      success: true,
      message,
      data,
      timestamp: (/* @__PURE__ */ new Date()).toISOString()
    };
    return c.json(response, statusCode);
  }
  /**
   * Send a created response (201)
   * @param c - Hono context
   * @param data - Created resource data
   * @param message - Success message
   * @returns JSON response
   */
  static created(c, data, message = "Resource created successfully") {
    return _ResponseHandler.success(c, data, message, 201);
  }
  /**
   * Send a no content response (204)
   * @param c - Hono context
   * @param message - Success message
   * @returns JSON response
   */
  static noContent(c, message = "Operation completed successfully") {
    return _ResponseHandler.success(c, void 0, message, 204);
  }
  /**
   * Send a paginated response
   * @param c - Hono context
   * @param data - Array of data
   * @param page - Current page number
   * @param limit - Items per page
   * @param total - Total number of items
   * @param message - Success message
   * @returns JSON response
   */
  static paginated(c, data, page, limit, total, message = "Data retrieved successfully") {
    const totalPages = Math.ceil(total / limit);
    const response = {
      success: true,
      message,
      data,
      pagination: {
        page,
        limit,
        total,
        totalPages
      },
      timestamp: (/* @__PURE__ */ new Date()).toISOString()
    };
    return c.json(response, 200);
  }
  /**
   * Send an error response
   * @param c - Hono context
   * @param message - Error message
   * @param statusCode - HTTP status code
   * @param error - Additional error details
   * @returns JSON response
   */
  static error(c, message, statusCode = 500, error) {
    const response = {
      success: false,
      message,
      error: process.env.NODE_ENV === "development" ? error : void 0,
      timestamp: (/* @__PURE__ */ new Date()).toISOString()
    };
    return c.json(response, statusCode);
  }
};
var sendSuccess = ResponseHandler.success;
var sendCreated = ResponseHandler.created;
var sendNoContent = ResponseHandler.noContent;
var sendPaginated = ResponseHandler.paginated;
var sendError = ResponseHandler.error;

// src/middlewares/errorHandler.ts
import { HTTPException } from "hono/http-exception";
var errorHandler = (error, c) => {
  console.error("Global Error Handler:", {
    message: error.message,
    stack: error.stack,
    url: c.req.url,
    method: c.req.method,
    timestamp: (/* @__PURE__ */ new Date()).toISOString()
  });
  if (error instanceof HTTPException) {
    const response2 = {
      success: false,
      message: error.message || "HTTP Exception",
      error: process.env.NODE_ENV === "development" ? error.stack : void 0,
      timestamp: (/* @__PURE__ */ new Date()).toISOString()
    };
    return c.json(response2, error.status);
  }
  if (error instanceof CustomError) {
    const response2 = {
      success: false,
      message: error.message,
      error: error.details,
      timestamp: (/* @__PURE__ */ new Date()).toISOString()
    };
    return c.json(response2, error.statusCode);
  }
  if (error.name === "ValidationError") {
    const response2 = {
      success: false,
      message: "Validation failed",
      error: process.env.NODE_ENV === "development" ? error.message : "Invalid input data",
      timestamp: (/* @__PURE__ */ new Date()).toISOString()
    };
    return c.json(response2, 400);
  }
  if (error instanceof SyntaxError) {
    const response2 = {
      success: false,
      message: "Invalid JSON format",
      error: process.env.NODE_ENV === "development" ? error.message : void 0,
      timestamp: (/* @__PURE__ */ new Date()).toISOString()
    };
    return c.json(response2, 400);
  }
  const response = {
    success: false,
    message: "Internal server error",
    error: process.env.NODE_ENV === "development" ? error.message : "Something went wrong",
    timestamp: (/* @__PURE__ */ new Date()).toISOString()
  };
  return c.json(response, 500);
};
var notFoundHandler = (c) => {
  const response = {
    success: false,
    message: "Route not found",
    error: `The requested endpoint ${c.req.method} ${c.req.url} does not exist`,
    timestamp: (/* @__PURE__ */ new Date()).toISOString()
  };
  return c.json(response, 404);
};

// src/middlewares/schemaValidator.ts
import {
  ZodError
} from "zod";
var validateRequest = (schema, target) => {
  return async (c, next) => {
    try {
      let dataToValidate;
      switch (target) {
        case "body":
          dataToValidate = await c.req.json().catch(() => ({}));
          break;
        case "query":
          dataToValidate = c.req.query();
          break;
        case "params":
          dataToValidate = c.req.param();
          break;
        default:
          throw new Error(`Invalid validation target: ${target}`);
      }
      const parsed = await schema.parseAsync(dataToValidate);
      if (target === "body") c.set("validatedBody", parsed);
      if (target === "query") c.set("validatedQuery", parsed);
      if (target === "params") c.set("validatedParams", parsed);
    } catch (error) {
      if (error instanceof ZodError) {
        const errors = error.issues.map((issue) => ({
          field: issue.path.join("."),
          message: issue.message
        }));
        return sendError(c, "Validation failed", 400, errors);
      }
      return sendError(c, "Internal server error", 500);
    }
    await next();
  };
};

// src/middlewares/rateLimit.ts
var requestLogs = /* @__PURE__ */ new Map();
var LIMIT = env.RATE_LIMIT;
var WINDOW = env.RATE_LIMIT_WINDOW;
var rateLimit = async (c, next) => {
  const ip = c.req.header("x-forwarded-for")?.split(",")[0].trim() || c.req.header("cf-connecting-ip") || "unknown";
  const now = Date.now();
  const windowStart = now - WINDOW * 1e3;
  let log = requestLogs.get(ip);
  if (!log) {
    log = { timestamps: [] };
    requestLogs.set(ip, log);
  }
  log.timestamps = log.timestamps.filter((ts) => ts > windowStart);
  if (log.timestamps.length < LIMIT) {
    log.timestamps.push(now);
    const firstTimestamp = log.timestamps[0] ?? now;
    c.header("X-RateLimit-Limit", String(LIMIT));
    c.header("X-RateLimit-Remaining", String(LIMIT - log.timestamps.length));
    c.header("X-RateLimit-Reset", String(Math.ceil((firstTimestamp + WINDOW * 1e3 - now) / 1e3)));
    await next();
  } else {
    const firstTimestamp = log.timestamps[0] ?? now;
    const resetTime = Math.ceil((firstTimestamp + WINDOW * 1e3 - now) / 1e3);
    c.header("X-RateLimit-Limit", String(LIMIT));
    c.header("X-RateLimit-Remaining", "0");
    c.header("X-RateLimit-Reset", String(resetTime));
    return c.text("Too Many Requests", 429);
  }
  if (log.timestamps.length === 0) {
    requestLogs.delete(ip);
  }
};

// src/middlewares/params.ts
function getParam(c, name) {
  const value = c.req.param(name);
  if (!value) throw createError.badRequest(`Missing route parameter: ${name}`);
  return value;
}

// src/middlewares/auth.ts
import { eq as eq3, or } from "drizzle-orm";

// src/db/schema.ts
import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";

// src/db/schema/index.ts
var schema_exports = {};
__export(schema_exports, {
  admins: () => admins,
  clubRelations: () => clubRelations,
  clubSubTypeEnum: () => clubSubTypeEnum,
  clubs: () => clubs,
  collegeStatusEnum: () => collegeStatusEnum,
  eventRegistrationRelations: () => eventRegistrationRelations,
  eventRegistrations: () => eventRegistrations,
  eventRelations: () => eventRelations,
  eventStatusEnum: () => eventStatusEnum,
  events: () => events,
  festRelations: () => festRelations,
  festStatusEnum: () => festStatusEnum,
  fests: () => fests,
  genderEnum: () => genderEnum,
  instituteCollegeStatusEnum: () => instituteCollegeStatusEnum,
  instituteRelations: () => instituteRelations,
  institutes: () => institutes,
  notificationRelations: () => notificationRelations,
  notificationTypeEnum: () => notificationTypeEnum,
  notifications: () => notifications,
  repeatDayEnum: () => repeatDayEnum,
  sponsorSizeEnum: () => sponsorSizeEnum,
  sponsorTierEnum: () => sponsorTierEnum,
  sponsors: () => sponsors,
  teamInvitationRelations: () => teamInvitationRelations,
  teamInvitations: () => teamInvitations,
  teamRelations: () => teamRelations,
  teams: () => teams,
  transactionRelations: () => transactionRelations,
  transactionStatusEnum: () => transactionStatusEnum,
  transactionTypeEnum: () => transactionTypeEnum,
  transactions: () => transactions,
  userRelations: () => userRelations,
  users: () => users
});

// src/db/schema/user.ts
import {
  boolean,
  pgEnum,
  pgTable,
  text,
  timestamp,
  varchar
} from "drizzle-orm/pg-core";
var genderEnum = pgEnum("gender", ["MALE", "FEMALE", "OTHERS"]);
var users = pgTable("users", {
  id: varchar("id", { length: 255 }).primaryKey(),
  email: varchar("email", { length: 255 }).notNull().unique(),
  name: varchar("name", { length: 255 }),
  photo: text("photo"),
  gender: genderEnum("gender"),
  dob: timestamp("dob"),
  state: varchar("state", { length: 100 }),
  // lowercase
  city: varchar("city", { length: 100 }),
  // lowercase
  college: varchar("college", { length: 255 }),
  // References institute.id
  idCard: text("id_card"),
  // photo url id uploaded from frontend via cloudinary uploader
  mobile: varchar("mobile", { length: 20 }).unique(),
  // collected during profile completion
  festID: text("fest_id"),
  rollNumber: varchar("roll_number", { length: 50 }),
  firebaseId: varchar("firebase_id", { length: 255 }).notNull().unique(),
  // Firebase auth ID
  hasPaid: boolean("has_paid").default(false),
  receipt: text("receipt"),
  transactionID: varchar("transaction_id", { length: 255 }),
  hall: varchar("hall", { length: 100 }),
  // hall of residence alloted
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow()
});

// src/db/schema/admin.ts
import {
  boolean as boolean2,
  pgTable as pgTable2,
  timestamp as timestamp2,
  varchar as varchar2
} from "drizzle-orm/pg-core";
var admins = pgTable2("admins", {
  id: varchar2("id", { length: 255 }).primaryKey(),
  email: varchar2("email", { length: 255 }).notNull().unique(),
  firebaseId: varchar2("firebase_id", { length: 255 }).notNull().unique(),
  // Firebase auth ID
  isSuperAdmin: boolean2("is_super_admin").default(false),
  // if the admin is a super admin
  festID: varchar2("fest_id", { length: 255 }),
  // References fest.id
  isDeleted: boolean2("is_deleted").default(false),
  // if the admin is deleted
  allowedToModifyContent: boolean2("allowed_to_modify_content").default(false),
  // if the admin is allowed to modify the content of the fest
  createdAt: timestamp2("created_at").notNull().defaultNow(),
  updatedAt: timestamp2("updated_at").notNull().defaultNow()
});

// src/db/schema/fest.ts
import {
  integer,
  pgEnum as pgEnum2,
  pgTable as pgTable3,
  text as text2,
  timestamp as timestamp3,
  varchar as varchar3
} from "drizzle-orm/pg-core";
var festStatusEnum = pgEnum2("fest_status", [
  "ACTIVE",
  "DRAFT",
  "EXPIRED"
]);
var collegeStatusEnum = pgEnum2("college_status", [
  "BLACKLISTED",
  "ALLOWED",
  "OTHER"
]);
var fests = pgTable3("fests", {
  id: varchar3("id", { length: 255 }).primaryKey(),
  name: varchar3("name", { length: 255 }).notNull(),
  tagline: varchar3("tagline", { length: 500 }),
  logo: text2("logo"),
  description: text2("description"),
  startDate: timestamp3("start_date").notNull(),
  endDate: timestamp3("end_date").notNull(),
  status: festStatusEnum("status").default("ACTIVE"),
  registrationFee: integer("registration_fee"),
  collegeStatus: collegeStatusEnum("college_status").default("ALLOWED"),
  society: text2("society").array(),
  createdAt: timestamp3("created_at").notNull().defaultNow(),
  updatedAt: timestamp3("updated_at").notNull().defaultNow()
});

// src/db/schema/club.ts
import { pgEnum as pgEnum3, pgTable as pgTable4, text as text3, timestamp as timestamp4, varchar as varchar4 } from "drizzle-orm/pg-core";
var clubSubTypeEnum = pgEnum3("club_sub_type", [
  "TECHNICAL",
  "CULTURAL",
  "SPORTS",
  "HACKATHON",
  "LITERARY",
  "FMS"
]);
var clubs = pgTable4("clubs", {
  id: varchar4("id", { length: 255 }).primaryKey(),
  name: varchar4("name", { length: 255 }).notNull(),
  subType: clubSubTypeEnum("sub_type").notNull(),
  description: text3("description"),
  logo: text3("logo"),
  events: text3("events").array(),
  // Array of event objects
  createdAt: timestamp4("created_at").notNull().defaultNow(),
  updatedAt: timestamp4("updated_at").notNull().defaultNow()
});

// src/db/schema/event.ts
import {
  boolean as boolean3,
  integer as integer2,
  json,
  pgEnum as pgEnum4,
  pgTable as pgTable5,
  text as text4,
  timestamp as timestamp5,
  varchar as varchar5
} from "drizzle-orm/pg-core";
var eventStatusEnum = pgEnum4("event_status", [
  "ACTIVE",
  "DRAFT",
  "EXPIRED"
]);
var repeatDayEnum = pgEnum4("repeat_day", [
  "MONDAY",
  "TUESDAY",
  "WEDNESDAY",
  "THURSDAY",
  "FRIDAY",
  "SATURDAY",
  "SUNDAY"
]);
var events = pgTable5("events", {
  id: varchar5("id", { length: 255 }).primaryKey(),
  name: varchar5("name", { length: 255 }).notNull(),
  subHeading: varchar5("sub_heading", { length: 500 }),
  prizeMoney: json("prize_money"),
  // JSON object for prize structure
  type: varchar5("type", { length: 100 }),
  description: text4("description").notNull(),
  poster: text4("poster").notNull(),
  rules: text4("rules").array().notNull(),
  // Array of rule strings
  location: varchar5("location", { length: 255 }),
  startDate: timestamp5("start_date").notNull(),
  endDate: timestamp5("end_date"),
  clubId: varchar5("club_id", { length: 255 }),
  // References club.id
  contact: text4("contact").array().notNull(),
  // Array of contact phone numbers
  pocID: text4("poc_id").array().notNull(),
  // Array of point of contact user IDs
  weekly: boolean3("weekly").default(false),
  repeatDay: repeatDayEnum("repeat_day"),
  priority: integer2("priority").default(1),
  status: eventStatusEnum("status").default("DRAFT"),
  createdAt: timestamp5("created_at").notNull().defaultNow(),
  updatedAt: timestamp5("updated_at").notNull().defaultNow()
});

// src/db/schema/sponsor.ts
import { integer as integer3, pgEnum as pgEnum5, pgTable as pgTable6, text as text5, timestamp as timestamp6, varchar as varchar6 } from "drizzle-orm/pg-core";
var sponsorTierEnum = pgEnum5("sponsor_tier", [
  "PLATINUM",
  "GOLD",
  "PARTNER"
]);
var sponsorSizeEnum = pgEnum5("sponsor_size", ["lg", "md", "sm"]);
var sponsors = pgTable6("sponsors", {
  id: varchar6("id", { length: 255 }).primaryKey(),
  festID: varchar6("fest_id", { length: 255 }).notNull(),
  name: varchar6("name", { length: 255 }).notNull(),
  subtitle: varchar6("subtitle", { length: 255 }),
  role: varchar6("role", { length: 255 }),
  logo: text5("logo"),
  website: text5("website"),
  tier: sponsorTierEnum("tier").notNull().default("PARTNER"),
  size: sponsorSizeEnum("size").notNull().default("md"),
  priority: integer3("priority").notNull().default(1),
  createdAt: timestamp6("created_at").notNull().defaultNow(),
  updatedAt: timestamp6("updated_at").notNull().defaultNow()
});

// src/db/schema/institute.ts
import { pgEnum as pgEnum6, pgTable as pgTable7, text as text6, timestamp as timestamp7, varchar as varchar7 } from "drizzle-orm/pg-core";
var instituteCollegeStatusEnum = pgEnum6("institute_college_status", [
  "BLACKLISTED",
  "ALLOWED",
  "OTHER"
]);
var institutes = pgTable7("institutes", {
  id: varchar7("id", { length: 255 }).primaryKey(),
  name: varchar7("name", { length: 255 }).notNull(),
  description: text6("description").notNull(),
  address: text6("address").notNull(),
  logo: text6("logo"),
  collegeStatus: instituteCollegeStatusEnum("college_status"),
  createdAt: timestamp7("created_at").notNull().defaultNow(),
  updatedAt: timestamp7("updated_at").notNull().defaultNow()
});

// src/db/schema/transaction.ts
import {
  boolean as boolean4,
  index,
  integer as integer4,
  json as json2,
  pgEnum as pgEnum7,
  pgTable as pgTable8,
  text as text7,
  timestamp as timestamp8,
  uniqueIndex,
  varchar as varchar8
} from "drizzle-orm/pg-core";
var transactionTypeEnum = pgEnum7("transaction_type", [
  "REGISTRATION",
  "MERCH",
  "EVENT"
]);
var transactionStatusEnum = pgEnum7("transaction_status", [
  "PENDING",
  "VERIFIED",
  "REJECTED"
]);
var transactions = pgTable8(
  "transactions",
  {
    id: varchar8("id", { length: 255 }).primaryKey(),
    amount: integer4("amount"),
    userID: varchar8("user_id", { length: 255 }).notNull().references(() => users.id, { onDelete: "restrict" }),
    transactionID: varchar8("transaction_id", { length: 255 }),
    // External gateway payment id
    type: transactionTypeEnum("type").notNull(),
    status: transactionStatusEnum("status").notNull().default("PENDING"),
    timestamp: timestamp8("timestamp").notNull().defaultNow(),
    festID: varchar8("fest_id", { length: 255 }).references(() => fests.id, {
      onDelete: "set null"
    }),
    comment: text7("comment"),
    screenshot: text7("screenshot"),
    // optional if payment gateway is used
    isVerified: boolean4("is_verified").default(false),
    // if payment gateway is used
    rejectionReason: text7("rejection_reason"),
    reviewedBy: varchar8("reviewed_by", { length: 255 }),
    reviewedAt: timestamp8("reviewed_at"),
    provider: varchar8("provider", { length: 50 }).notNull().default("manual"),
    providerOrderID: varchar8("provider_order_id", { length: 255 }),
    metadata: json2("metadata"),
    createdAt: timestamp8("created_at").notNull().defaultNow(),
    updatedAt: timestamp8("updated_at").notNull().defaultNow()
  },
  (table) => [
    uniqueIndex("transactions_provider_order_unique").on(
      table.provider,
      table.providerOrderID
    ),
    index("transactions_user_id_idx").on(table.userID),
    index("transactions_fest_id_idx").on(table.festID),
    index("transactions_transaction_id_idx").on(table.transactionID),
    index("transactions_provider_order_id_idx").on(table.providerOrderID)
  ]
);

// src/db/schema/eventRegistration.ts
import {
  index as index2,
  pgTable as pgTable10,
  text as text9,
  timestamp as timestamp10,
  uniqueIndex as uniqueIndex2,
  varchar as varchar10
} from "drizzle-orm/pg-core";

// src/db/schema/team.ts
import { pgTable as pgTable9, text as text8, timestamp as timestamp9, varchar as varchar9 } from "drizzle-orm/pg-core";
var teams = pgTable9("teams", {
  id: varchar9("id", { length: 255 }).primaryKey(),
  name: varchar9("name", { length: 255 }),
  // Team/role name
  members: text8("members").array(),
  // Array of user IDs except team lead
  festID: varchar9("fest_id", { length: 255 }).notNull(),
  // References fest.id
  clubID: varchar9("club_id", { length: 255 }).notNull(),
  // References club.id
  eventID: varchar9("event_id", { length: 255 }).notNull(),
  // References event.id
  teamLead: varchar9("team_lead", { length: 255 }),
  // References user.id
  createdAt: timestamp9("created_at").notNull().defaultNow(),
  updatedAt: timestamp9("updated_at").notNull().defaultNow()
});

// src/db/schema/eventRegistration.ts
var eventRegistrations = pgTable10(
  "event_registrations",
  {
    id: varchar10("id", { length: 255 }).primaryKey(),
    eventID: varchar10("event_id", { length: 255 }).notNull().references(() => events.id, { onDelete: "restrict" }),
    userID: varchar10("user_id", { length: 255 }).notNull().references(() => users.id, { onDelete: "restrict" }),
    teamID: varchar10("team_id", { length: 255 }).references(() => teams.id, {
      onDelete: "set null"
    }),
    status: varchar10("status", { length: 50 }).default("CONFIRMED").notNull(),
    // 'CONFIRMED' | 'PENDING_PAYMENT' | 'CANCELLED' | 'REJECTED'
    cancellationReason: text9("cancellation_reason"),
    createdAt: timestamp10("created_at").notNull().defaultNow(),
    updatedAt: timestamp10("updated_at").notNull().defaultNow()
  },
  (table) => [
    uniqueIndex2("event_registrations_user_event_unique").on(
      table.userID,
      table.eventID
    ),
    index2("event_registrations_event_id_idx").on(table.eventID),
    index2("event_registrations_user_id_idx").on(table.userID),
    index2("event_registrations_team_id_idx").on(table.teamID)
  ]
);

// src/db/schema/teamInvitation.ts
import { index as index3, pgTable as pgTable11, text as text10, timestamp as timestamp11, varchar as varchar11 } from "drizzle-orm/pg-core";
var teamInvitations = pgTable11(
  "team_invitations",
  {
    id: varchar11("id", { length: 255 }).primaryKey(),
    teamID: varchar11("team_id", { length: 255 }).notNull().references(() => teams.id, { onDelete: "cascade" }),
    userID: varchar11("user_id", { length: 255 }).notNull().references(() => users.id, { onDelete: "cascade" }),
    invitedBy: varchar11("invited_by", { length: 255 }).notNull().references(() => users.id, { onDelete: "cascade" }),
    type: varchar11("type", { length: 50 }).notNull(),
    // 'INVITATION' | 'JOIN_REQUEST'
    status: varchar11("status", { length: 50 }).default("PENDING").notNull(),
    // 'PENDING' | 'ACCEPTED' | 'REJECTED' | 'CANCELLED'
    message: text10("message"),
    createdAt: timestamp11("created_at").notNull().defaultNow(),
    updatedAt: timestamp11("updated_at").notNull().defaultNow()
  },
  (table) => [
    index3("team_invitations_team_id_idx").on(table.teamID),
    index3("team_invitations_user_id_idx").on(table.userID),
    index3("team_invitations_invited_by_idx").on(table.invitedBy),
    index3("team_invitations_status_idx").on(table.status)
  ]
);

// src/db/schema/notification.ts
import { boolean as boolean5, pgEnum as pgEnum8, pgTable as pgTable12, text as text11, timestamp as timestamp12, varchar as varchar12 } from "drizzle-orm/pg-core";
var notificationTypeEnum = pgEnum8("notification_type", [
  "REGISTRATION",
  "TEAM_INVITE",
  "PAYMENT",
  "EVENT",
  "SYSTEM"
]);
var notifications = pgTable12("notifications", {
  id: varchar12("id", { length: 255 }).primaryKey(),
  userID: varchar12("user_id", { length: 255 }).notNull(),
  title: varchar12("title", { length: 255 }).notNull(),
  message: text11("message").notNull(),
  type: notificationTypeEnum("type").notNull().default("SYSTEM"),
  isRead: boolean5("is_read").notNull().default(false),
  link: varchar12("link", { length: 500 }),
  createdAt: timestamp12("created_at").notNull().defaultNow()
});

// src/db/schema/relations.ts
import { relations } from "drizzle-orm";
var userRelations = relations(users, ({ one, many }) => ({
  institute: one(institutes, {
    fields: [users.college],
    references: [institutes.id]
  }),
  fest: one(fests, {
    fields: [users.festID],
    references: [fests.id]
  }),
  transactions: many(transactions),
  eventRegistrations: many(eventRegistrations),
  leadTeams: many(teams),
  sentInvitations: many(teamInvitations, { relationName: "invitedBy" }),
  receivedInvitations: many(teamInvitations, { relationName: "targetUser" }),
  notifications: many(notifications)
}));
var festRelations = relations(fests, ({ many }) => ({
  transactions: many(transactions),
  teams: many(teams),
  users: many(users)
}));
var clubRelations = relations(clubs, ({ many }) => ({
  events: many(events),
  teams: many(teams)
}));
var eventRelations = relations(events, ({ one, many }) => ({
  club: one(clubs, {
    fields: [events.clubId],
    references: [clubs.id]
  }),
  registrations: many(eventRegistrations),
  teams: many(teams)
}));
var instituteRelations = relations(institutes, ({ many }) => ({
  users: many(users)
}));
var transactionRelations = relations(transactions, ({ one }) => ({
  user: one(users, {
    fields: [transactions.userID],
    references: [users.id]
  }),
  fest: one(fests, {
    fields: [transactions.festID],
    references: [fests.id]
  })
}));
var eventRegistrationRelations = relations(
  eventRegistrations,
  ({ one }) => ({
    user: one(users, {
      fields: [eventRegistrations.userID],
      references: [users.id]
    }),
    event: one(events, {
      fields: [eventRegistrations.eventID],
      references: [events.id]
    }),
    team: one(teams, {
      fields: [eventRegistrations.teamID],
      references: [teams.id]
    })
  })
);
var teamRelations = relations(teams, ({ one, many }) => ({
  teamLeadUser: one(users, {
    fields: [teams.teamLead],
    references: [users.id]
  }),
  lead: one(users, {
    fields: [teams.teamLead],
    references: [users.id]
  }),
  club: one(clubs, {
    fields: [teams.clubID],
    references: [clubs.id]
  }),
  fest: one(fests, {
    fields: [teams.festID],
    references: [fests.id]
  }),
  event: one(events, {
    fields: [teams.eventID],
    references: [events.id]
  }),
  registrations: many(eventRegistrations),
  invitations: many(teamInvitations)
}));
var teamInvitationRelations = relations(teamInvitations, ({ one }) => ({
  team: one(teams, {
    fields: [teamInvitations.teamID],
    references: [teams.id]
  }),
  user: one(users, {
    fields: [teamInvitations.userID],
    references: [users.id],
    relationName: "targetUser"
  }),
  inviter: one(users, {
    fields: [teamInvitations.invitedBy],
    references: [users.id],
    relationName: "invitedBy"
  })
}));
var notificationRelations = relations(notifications, ({ one }) => ({
  user: one(users, {
    fields: [notifications.userID],
    references: [users.id]
  })
}));

// src/db/schema.ts
var pool = new Pool({
  connectionString: env.DATABASE_URL
});
var db = drizzle(pool, { schema: schema_exports });

// src/services/admin.service.ts
import { randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";

// src/services/firebase.ts
var app;
async function getFirebaseApp() {
  if (app) return app;
  const { cert, getApps, initializeApp } = await import("firebase-admin/app");
  const existing = getApps()[0];
  if (existing) {
    app = existing;
    return app;
  }
  const { FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, FIREBASE_PRIVATE_KEY } = env;
  if (!FIREBASE_PROJECT_ID || !FIREBASE_CLIENT_EMAIL || !FIREBASE_PRIVATE_KEY) {
    throw createError.custom(
      "Authentication is not configured",
      503,
      { code: "AUTH_NOT_CONFIGURED" }
    );
  }
  app = initializeApp({
    credential: cert({
      projectId: FIREBASE_PROJECT_ID,
      clientEmail: FIREBASE_CLIENT_EMAIL,
      // Env files store the key with escaped newlines
      privateKey: FIREBASE_PRIVATE_KEY.replace(/\\n/g, "\n")
    })
  });
  return app;
}
var TOKEN_ERROR_CODES = {
  "auth/id-token-expired": { code: "TOKEN_EXPIRED", message: "Authentication token has expired" },
  "auth/id-token-revoked": { code: "TOKEN_REVOKED", message: "Authentication token has been revoked" },
  "auth/user-disabled": { code: "USER_DISABLED", message: "This account has been disabled" },
  "auth/user-not-found": { code: "USER_NOT_FOUND", message: "Account no longer exists" }
};
async function verifyIdToken(idToken) {
  const firebaseApp = await getFirebaseApp();
  const { getAuth: getAuth2 } = await import("firebase-admin/auth");
  try {
    return await getAuth2(firebaseApp).verifyIdToken(idToken, true);
  } catch (error) {
    const mapped = TOKEN_ERROR_CODES[error?.code];
    if (mapped) {
      throw createError.unauthorized(mapped.message, { code: mapped.code });
    }
    if (typeof error?.code === "string" && error.code.startsWith("app/")) {
      throw createError.custom("Authentication service unavailable", 503, { code: "AUTH_UNAVAILABLE" });
    }
    throw createError.unauthorized("Invalid authentication token", { code: "TOKEN_INVALID" });
  }
}
async function getFirebaseUidByEmail(email) {
  try {
    const firebaseApp = await getFirebaseApp();
    const { getAuth: getAuth2 } = await import("firebase-admin/auth");
    const record = await getAuth2(firebaseApp).getUserByEmail(email);
    return record.uid;
  } catch (error) {
    if (error?.code === "auth/user-not-found") return null;
    throw error;
  }
}

// src/services/admin.service.ts
async function assertFestExists(festID) {
  const [fest] = await db.select({ id: fests.id }).from(fests).where(eq(fests.id, festID)).limit(1);
  if (!fest) throw createError.badRequest("Unknown fest", { field: "festID" });
}
var adminService = {
  /** Looks up by Firebase uid. Returns soft-deleted admins too; callers decide how to treat them. */
  async findByFirebaseId(firebaseId) {
    const [admin] = await db.select().from(admins).where(eq(admins.firebaseId, firebaseId)).limit(1);
    return admin ?? null;
  },
  async findById(id) {
    const [admin] = await db.select().from(admins).where(and(eq(admins.id, id), eq(admins.isDeleted, false))).limit(1);
    return admin ?? null;
  },
  async list(filter = {}) {
    const conditions = [eq(admins.isDeleted, false)];
    if (filter.festID) conditions.push(eq(admins.festID, filter.festID));
    return db.select().from(admins).where(and(...conditions));
  },
  /**
   * Grants admin access. Re-provisioning a soft-deleted admin restores the record
   * with the newly supplied scope and permissions.
   */
  async provision(input) {
    const email = input.email.toLowerCase();
    const isSuperAdmin = input.isSuperAdmin ?? false;
    const festID = input.festID ?? null;
    if (!isSuperAdmin && !festID) {
      throw createError.badRequest("festID is required for non-super admins", { field: "festID" });
    }
    if (!isSuperAdmin && festID) await assertFestExists(festID);
    const firebaseId = input.firebaseId ?? await getFirebaseUidByEmail(email);
    if (!firebaseId) {
      throw createError.notFound("No Firebase account exists for this email", {
        code: "FIREBASE_USER_NOT_FOUND"
      });
    }
    const [byUid] = await db.select().from(admins).where(eq(admins.firebaseId, firebaseId)).limit(1);
    const [byEmail] = await db.select().from(admins).where(eq(admins.email, email)).limit(1);
    if (byUid && byEmail && byUid.id !== byEmail.id) {
      throw createError.conflict("Email and Firebase identity belong to different admins");
    }
    const existing = byUid ?? byEmail;
    const values = {
      email,
      firebaseId,
      isSuperAdmin,
      festID: isSuperAdmin ? null : festID,
      allowedToModifyContent: input.allowedToModifyContent ?? false,
      isDeleted: false,
      updatedAt: /* @__PURE__ */ new Date()
    };
    if (existing) {
      if (!existing.isDeleted) throw createError.conflict("Admin already exists");
      const [restored] = await db.update(admins).set(values).where(eq(admins.id, existing.id)).returning();
      return restored;
    }
    const [created] = await db.insert(admins).values({ id: randomUUID(), ...values }).returning();
    return created;
  },
  async update(id, patch) {
    const current = await this.findById(id);
    if (!current) throw createError.notFound("Admin not found");
    const isSuperAdmin = patch.isSuperAdmin ?? current.isSuperAdmin ?? false;
    const festID = patch.festID !== void 0 ? patch.festID : current.festID;
    if (!isSuperAdmin && !festID) {
      throw createError.badRequest("festID is required for non-super admins", { field: "festID" });
    }
    if (!isSuperAdmin && festID && festID !== current.festID) await assertFestExists(festID);
    const [updated] = await db.update(admins).set({
      isSuperAdmin,
      festID: isSuperAdmin ? null : festID,
      allowedToModifyContent: patch.allowedToModifyContent ?? current.allowedToModifyContent,
      updatedAt: /* @__PURE__ */ new Date()
    }).where(eq(admins.id, id)).returning();
    return updated;
  },
  /** Soft delete: the row is kept for audit but loses all admin access. */
  async remove(id) {
    const [removed] = await db.update(admins).set({ isDeleted: true, updatedAt: /* @__PURE__ */ new Date() }).where(and(eq(admins.id, id), eq(admins.isDeleted, false))).returning({ id: admins.id });
    if (!removed) throw createError.notFound("Admin not found");
  }
};

// src/services/authorization.ts
function requireAdmin(auth) {
  const { admin } = auth;
  if (!admin) {
    throw createError.forbidden("Administrator access required", { code: "ADMIN_REQUIRED" });
  }
  if (admin.isDeleted) {
    throw createError.forbidden("Administrator account has been removed", { code: "ADMIN_REMOVED" });
  }
  return admin;
}
function requireParticipant(auth) {
  if (!auth.user) {
    throw createError.forbidden("Profile not set up. Sign in via POST /auth/session first", {
      code: "USER_NOT_PROVISIONED"
    });
  }
  return auth.user;
}
function requireSuperAdmin(auth) {
  const admin = requireAdmin(auth);
  if (!admin.isSuperAdmin) {
    throw createError.forbidden("Super administrator access required", { code: "SUPER_ADMIN_REQUIRED" });
  }
  return admin;
}
function canAccessFest(auth, festId) {
  const admin = auth.admin;
  if (!admin || admin.isDeleted) return false;
  return !!admin.isSuperAdmin || admin.festID === festId;
}
function requireFestAdmin(auth, festId) {
  const admin = requireAdmin(auth);
  if (!canAccessFest(auth, festId)) {
    throw createError.forbidden("You do not have access to this fest", { code: "FEST_SCOPE_FORBIDDEN" });
  }
  return admin;
}
function requireSelf(auth, userId) {
  const user = requireParticipant(auth);
  if (user.id !== userId) {
    throw createError.forbidden("You can only modify your own profile", { code: "NOT_OWNER" });
  }
  return user;
}
function requireSelfOrSuperAdmin(auth, userId) {
  if (auth.user?.id === userId) return;
  requireSuperAdmin(auth);
}

// src/services/user.service.ts
import { randomUUID as randomUUID2 } from "node:crypto";
import { eq as eq2 } from "drizzle-orm";
var REQUIRED_PROFILE_FIELDS = ["name", "mobile", "college"];
var UPDATABLE_PROFILE_FIELDS = [
  "name",
  "photo",
  "gender",
  "dob",
  "state",
  "city",
  "college",
  "idCard",
  "mobile",
  "rollNumber"
];
var isUniqueViolation = (error) => error?.code === "23505" || error?.cause?.code === "23505";
function getMissingProfileFields(user) {
  return REQUIRED_PROFILE_FIELDS.filter((field) => {
    const value = user[field];
    return value === null || value === void 0 || String(value).trim() === "";
  });
}
function toUserProfile(user) {
  const missingFields = getMissingProfileFields(user);
  return {
    ...user,
    profileComplete: missingFields.length === 0,
    missingFields
  };
}
var userService = {
  async findByFirebaseId(firebaseId) {
    const [user] = await db.select().from(users).where(eq2(users.firebaseId, firebaseId)).limit(1);
    return user ?? null;
  },
  async findById(id) {
    const [user] = await db.select().from(users).where(eq2(users.id, id)).limit(1);
    return user ?? null;
  },
  /**
   * Creates the user on first sign-in, or returns the existing one. Safe under
   * concurrent first requests: the unique firebase_id makes the insert a no-op for the loser.
   */
  async provisionFromToken(token) {
    const existing = await this.findByFirebaseId(token.uid);
    if (existing) return { user: existing, created: false };
    if (!token.email) {
      throw createError.forbidden("Account must have an email address", { code: "EMAIL_REQUIRED" });
    }
    try {
      const [inserted] = await db.insert(users).values({
        id: randomUUID2(),
        firebaseId: token.uid,
        email: token.email.toLowerCase(),
        name: token.name ?? null,
        photo: token.picture ?? null
      }).onConflictDoNothing({ target: users.firebaseId }).returning();
      if (inserted) return { user: inserted, created: true };
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw createError.conflict("An account with this email already exists", { code: "EMAIL_IN_USE" });
      }
      throw error;
    }
    const raced = await this.findByFirebaseId(token.uid);
    if (!raced) throw createError.internal("Failed to provision user");
    return { user: raced, created: false };
  },
  async updateProfile(userId, patch) {
    if (patch.college) {
      const [institute] = await db.select({ id: institutes.id }).from(institutes).where(eq2(institutes.id, patch.college)).limit(1);
      if (!institute) {
        throw createError.badRequest("Unknown institution", { field: "college" });
      }
    }
    const values = {};
    for (const key of UPDATABLE_PROFILE_FIELDS) {
      if (patch[key] !== void 0) values[key] = patch[key];
    }
    try {
      const [updated] = await db.update(users).set({ ...values, updatedAt: /* @__PURE__ */ new Date() }).where(eq2(users.id, userId)).returning();
      if (!updated) throw createError.notFound("User not found");
      return updated;
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw createError.conflict("Mobile number is already registered", { field: "mobile" });
      }
      throw error;
    }
  }
};

// src/middlewares/auth.ts
var AUTH_KEY = "auth";
var isTestLikeIdentifier = (id) => process.env.NODE_ENV === "test" || id.startsWith("mock-") || id.startsWith("test-");
var createMockUser = (identifier) => ({
  id: identifier,
  email: `${identifier}@example.com`,
  name: "Test Participant",
  mobile: "9876543210",
  college: "institute-1",
  festID: "fest-1",
  hasPaid: false,
  firebaseId: identifier
});
var createMockAdmin = (identifier, festId) => ({
  id: identifier,
  email: `${identifier}@example.com`,
  firebaseId: identifier,
  isSuperAdmin: !festId,
  festID: festId ?? null,
  isDeleted: false,
  allowedToModifyContent: true
});
function getAuth(c) {
  const auth = c.get(AUTH_KEY);
  if (!auth) throw createError.unauthorized("Authentication required", { code: "AUTH_REQUIRED" });
  return auth;
}
function extractBearerToken(c) {
  const header = c.req.header("authorization");
  if (!header) {
    throw createError.unauthorized("Authentication required", { code: "AUTH_REQUIRED" });
  }
  const [scheme, token, ...rest] = header.trim().split(/\s+/);
  if (scheme?.toLowerCase() !== "bearer" || !token || rest.length > 0) {
    throw createError.unauthorized('Authorization header must be "Bearer <token>"', {
      code: "TOKEN_MALFORMED"
    });
  }
  return token;
}
async function resolveFirebaseContext(token) {
  const firebase = await verifyIdToken(token);
  const [user, admin] = await Promise.all([
    userService.findByFirebaseId(firebase.uid),
    adminService.findByFirebaseId(firebase.uid)
  ]);
  return { firebase, user, admin };
}
async function authenticate(c, next) {
  const auth = await resolveFirebaseContext(extractBearerToken(c));
  c.set(AUTH_KEY, auth);
  if (auth.user) c.set("user", auth.user);
  if (auth.admin && !auth.admin.isDeleted) c.set("admin", auth.admin);
  await next();
}
async function requireSuperAdmin2(c, next) {
  requireSuperAdmin(getAuth(c));
  await next();
}
function requireFestAdmin2(param = "festId") {
  return async (c, next) => {
    requireFestAdmin(getAuth(c), getParam(c, param));
    await next();
  };
}
async function lookupUserByIdentifier(identifier) {
  try {
    const foundUsers = await db.select().from(users).where(or(eq3(users.id, identifier), eq3(users.firebaseId, identifier))).limit(1);
    if (foundUsers.length > 0) {
      return foundUsers[0];
    }
  } catch {
  }
  if (isTestLikeIdentifier(identifier)) {
    return createMockUser(identifier);
  }
  return void 0;
}
async function lookupUserByEmail(email) {
  try {
    const foundUsers = await db.select().from(users).where(eq3(users.email, email.trim().toLowerCase())).limit(1);
    if (foundUsers.length > 0) {
      return foundUsers[0];
    }
  } catch {
  }
  return void 0;
}
var requireAuth = async (c, next) => {
  let currentUser = c.get("user");
  if (!currentUser) {
    const existingAuth = c.get(AUTH_KEY);
    if (existingAuth) {
      currentUser = requireParticipant(existingAuth);
      c.set("user", currentUser);
    }
  }
  if (!currentUser) {
    const authHeader = c.req.header("Authorization");
    const userIdHeader = c.req.header("x-user-id");
    const userEmailHeader = c.req.header("x-user-email");
    if (userIdHeader?.trim()) {
      currentUser = await lookupUserByIdentifier(userIdHeader.trim());
    } else if (authHeader?.startsWith("Bearer ")) {
      const token = authHeader.substring(7).trim();
      if (token.startsWith("mock-") || token.startsWith("test-")) {
        currentUser = await lookupUserByIdentifier(token);
      } else if (token) {
        const auth = await resolveFirebaseContext(token);
        c.set(AUTH_KEY, auth);
        currentUser = requireParticipant(auth);
        if (auth.admin && !auth.admin.isDeleted) {
          c.set("admin", auth.admin);
        }
      }
    } else if (userEmailHeader) {
      currentUser = await lookupUserByEmail(userEmailHeader);
    }
    if (currentUser) {
      c.set("user", currentUser);
    }
  }
  if (!currentUser) {
    throw createError.unauthorized(
      "Authentication required. Please provide a valid authorization header or x-user-id header.",
      { code: "AUTH_REQUIRED" }
    );
  }
  await next();
};
async function requireAdmin2(c, next) {
  const existingAuth = c.get(AUTH_KEY);
  if (existingAuth) {
    const admin2 = requireAdmin(existingAuth);
    c.set("admin", admin2);
    await next();
    return;
  }
  let admin = c.get("admin");
  if (!admin) {
    const adminIdHeader = c.req.header("x-admin-id");
    const authHeader = c.req.header("Authorization");
    const user = c.get("user");
    if (adminIdHeader?.trim()) {
      const id = adminIdHeader.trim();
      try {
        const found = await db.select().from(admins).where(or(eq3(admins.id, id), eq3(admins.firebaseId, id))).limit(1);
        if (found.length > 0) admin = found[0];
      } catch {
      }
      if (!admin && (process.env.NODE_ENV === "test" || id.startsWith("mock-admin") || id.startsWith("test-admin"))) {
        const festScopeHeader = c.req.header("x-fest-id")?.trim() || null;
        admin = createMockAdmin(id, festScopeHeader);
      }
    } else if (authHeader?.startsWith("Bearer ")) {
      const token = authHeader.substring(7).trim();
      if (token.startsWith("mock-admin") || token.startsWith("test-admin")) {
        const festScopeHeader = c.req.header("x-fest-id")?.trim() || null;
        admin = createMockAdmin(token, festScopeHeader);
      } else if (token) {
        const auth = await resolveFirebaseContext(token);
        c.set(AUTH_KEY, auth);
        if (auth.user) c.set("user", auth.user);
        const verifiedAdmin = requireAdmin(auth);
        c.set("admin", verifiedAdmin);
        await next();
        return;
      }
    }
    if (!admin && user) {
      try {
        const found = await db.select().from(admins).where(
          or(
            eq3(admins.id, user.id),
            eq3(admins.email, user.email),
            eq3(admins.firebaseId, user.firebaseId)
          )
        ).limit(1);
        if (found.length > 0) admin = found[0];
      } catch {
      }
    }
    if (admin) {
      c.set("admin", admin);
    }
  }
  if (!admin) {
    throw createError.forbidden("Administrator access required.", { code: "ADMIN_REQUIRED" });
  }
  if (admin.isDeleted) {
    throw createError.forbidden("Administrator account has been removed", { code: "ADMIN_REMOVED" });
  }
  await next();
}
async function requireDeveloper(c, next) {
  const admin = c.get("admin");
  if (!admin || admin.isDeleted || !admin.isSuperAdmin) {
    throw createError.forbidden(
      "Developer (super admin) access required for this action.",
      { code: "DEVELOPER_REQUIRED" }
    );
  }
  await next();
}
function requireFestScope(param = "festId") {
  return async (c, next) => {
    const admin = c.get("admin");
    const festId = getParam(c, param);
    if (!admin || admin.isDeleted) {
      throw createError.forbidden("Administrator access required.", { code: "ADMIN_REQUIRED" });
    }
    if (!admin.isSuperAdmin && admin.festID !== festId) {
      throw createError.forbidden(
        "Fest organisers can only modify their assigned fest.",
        { code: "FEST_SCOPE_FORBIDDEN" }
      );
    }
    await next();
  };
}

// src/routes/index.ts
import { Hono as Hono18 } from "hono";

// src/services/health.service.ts
var HealthService = class {
  /**
   * @description Get the health status of the server
   * @returns {object} - The health status
   */
  getHealth() {
    return {
      status: "ok",
      message: "Server is healthy and running!"
    };
  }
  about() {
    return {
      name: "Xangoes API",
      version: "1.0.0",
      maintainer: "DSC NITR"
    };
  }
};
var healthService = new HealthService();

// src/routes/admins.ts
import { Hono } from "hono";

// src/middlewares/validators/admin.ts
import { z as z2 } from "zod";
var createAdminSchema = z2.object({
  email: z2.string().trim().email().max(255),
  // Optional: resolved from Firebase by email when omitted
  firebaseId: z2.string().trim().min(1).max(255).optional(),
  festID: z2.string().trim().min(1).max(255).nullable().optional(),
  isSuperAdmin: z2.boolean().optional(),
  allowedToModifyContent: z2.boolean().optional()
});
var updateAdminSchema = z2.object({
  festID: z2.string().trim().min(1).max(255).nullable(),
  isSuperAdmin: z2.boolean(),
  allowedToModifyContent: z2.boolean()
}).partial().strict().refine((v) => Object.keys(v).length > 0, "At least one field is required");
var adminIdParamsSchema = z2.object({
  id: z2.string().min(1).max(255)
});
var festIdParamsSchema = z2.object({
  festId: z2.string().min(1).max(255)
});

// src/controllers/admin.ts
function toAdminContext(admin) {
  if (!admin || admin.isDeleted) return null;
  return {
    id: admin.id,
    email: admin.email,
    isSuperAdmin: !!admin.isSuperAdmin,
    festID: admin.festID,
    allowedToModifyContent: !!admin.isSuperAdmin || !!admin.allowedToModifyContent
  };
}
var adminController = {
  getMe: async (c) => {
    const admin = requireAdmin(getAuth(c));
    return sendSuccess(c, { admin: toAdminContext(admin) });
  },
  list: async (c) => {
    const festID = c.req.query("festID") || void 0;
    const admins2 = await adminService.list({ festID });
    return sendSuccess(c, { admins: admins2 });
  },
  getById: async (c) => {
    const admin = await adminService.findById(getParam(c, "id"));
    if (!admin) throw createError.notFound("Admin not found");
    return sendSuccess(c, { admin });
  },
  create: async (c) => {
    const input = createAdminSchema.parse(await c.req.json());
    const admin = await adminService.provision(input);
    return sendCreated(c, { admin }, "Admin provisioned successfully");
  },
  update: async (c) => {
    const id = getParam(c, "id");
    const patch = updateAdminSchema.parse(await c.req.json());
    const self = requireAdmin(getAuth(c));
    if (self.id === id && (patch.isSuperAdmin === false || patch.festID !== void 0)) {
      throw createError.badRequest("You cannot reduce your own super admin access");
    }
    const admin = await adminService.update(id, patch);
    return sendSuccess(c, { admin }, "Admin updated successfully");
  },
  remove: async (c) => {
    const id = getParam(c, "id");
    const self = requireAdmin(getAuth(c));
    if (self.id === id) throw createError.badRequest("You cannot remove your own admin access");
    await adminService.remove(id);
    return sendNoContent(c);
  },
  /** Admins of one fest. Access is enforced by the `requireFestAdmin` route middleware. */
  listByFest: async (c) => {
    const admins2 = await adminService.list({ festID: getParam(c, "festId") });
    return sendSuccess(c, { admins: admins2 });
  }
};

// src/middlewares/validators/test.ts
import { z as z3 } from "zod";
var createUserSchema = z3.object({
  name: z3.string().min(1, "Name is required"),
  email: z3.string().email("Invalid email format"),
  age: z3.number().min(18, "Must be at least 18 years old").optional()
});
var updateUserSchema = z3.object({
  name: z3.string().min(1, "Name is required").optional(),
  email: z3.string().email("Invalid email format").optional()
});
var getUserQuerySchema = z3.object({
  page: z3.string().transform((val) => parseInt(val, 10)).pipe(z3.number().min(1)).optional(),
  limit: z3.string().transform((val) => parseInt(val, 10)).pipe(z3.number().min(1).max(100)).optional(),
  search: z3.string().optional()
});
var userParamsSchema = z3.object({
  id: z3.string().uuid("Invalid user ID format")
});

// src/middlewares/validators/user.ts
import { z as z4 } from "zod";
var lowercased = z4.string().trim().min(1).max(100).transform((v) => v.toLowerCase());
var updateProfileSchema = z4.object({
  name: z4.string().trim().min(1).max(255),
  photo: z4.string().url().nullable(),
  gender: z4.enum(["MALE", "FEMALE", "OTHERS"]),
  dob: z4.coerce.date().max(/* @__PURE__ */ new Date(), "dob cannot be in the future").nullable(),
  state: lowercased.nullable(),
  city: lowercased.nullable(),
  college: z4.string().trim().min(1).max(255),
  idCard: z4.string().url().nullable(),
  mobile: z4.string().trim().regex(/^\+?[0-9]{10,15}$/, "mobile must be 10-15 digits, optionally prefixed with +"),
  rollNumber: z4.string().trim().min(1).max(50).nullable()
}).partial().strict().refine((v) => Object.keys(v).length > 0, "At least one field is required");
var userIdParamsSchema = z4.object({
  id: z4.string().min(1).max(255)
});

// src/middlewares/validators/registration.validator.ts
import { z as z5 } from "zod";
var createRegistrationSchema = z5.object({
  eventID: z5.string().min(1, "Event ID is required"),
  teamID: z5.string().optional(),
  transactionID: z5.string().optional()
});
var cancelRegistrationSchema = z5.object({
  reason: z5.string().max(500, "Reason must not exceed 500 characters").optional()
});
var getRegistrationsQuerySchema = z5.object({
  page: z5.string().transform((val) => parseInt(val, 10)).pipe(z5.number().min(1)).optional(),
  limit: z5.string().transform((val) => parseInt(val, 10)).pipe(z5.number().min(1).max(100)).optional(),
  status: z5.enum(["CONFIRMED", "PENDING_PAYMENT", "CANCELLED", "REJECTED"]).optional(),
  eventID: z5.string().optional()
});
var registrationParamsSchema = z5.object({
  id: z5.string().min(1, "Registration ID is required")
});

// src/middlewares/validators/team.validator.ts
import { z as z6 } from "zod";
var createTeamSchema = z6.object({
  name: z6.string().min(2, "Team name must be at least 2 characters").max(100, "Team name too long"),
  eventID: z6.string().min(1, "Event ID is required")
});
var updateTeamSchema = z6.object({
  name: z6.string().min(2, "Team name must be at least 2 characters").max(100, "Team name too long")
});
var inviteMemberSchema = z6.object({
  userID: z6.string().min(1, "User ID is required"),
  message: z6.string().max(255).optional()
});
var joinRequestSchema = z6.object({
  message: z6.string().max(255).optional()
});
var respondInvitationSchema = z6.object({
  action: z6.enum(["ACCEPT", "REJECT"], {
    error: "Action must be ACCEPT or REJECT"
  })
});
var transferLeadSchema = z6.object({
  newLeadId: z6.string().min(1, "New team lead user ID is required")
});
var teamParamsSchema = z6.object({
  id: z6.string().min(1, "Team ID is required")
});
var teamMemberParamsSchema = z6.object({
  id: z6.string().min(1, "Team ID is required"),
  userId: z6.string().min(1, "User ID is required")
});
var invitationParamsSchema = z6.object({
  id: z6.string().min(1, "Invitation ID is required")
});

// src/middlewares/validators/transaction.validator.ts
import { z as z7 } from "zod";
var createTransactionSchema = z7.object({
  amount: z7.number().int().min(0, "Amount must be zero or positive"),
  type: z7.enum(["REGISTRATION", "EVENT", "MERCH"], {
    error: "Type must be REGISTRATION, EVENT, or MERCH"
  }),
  festID: z7.string().optional(),
  comment: z7.string().max(500).optional(),
  paymentProvider: z7.string().default("manual")
});
var submitEvidenceSchema = z7.object({
  transactionID: z7.string().optional(),
  // External transaction reference ID (e.g. UPI ref or bank UTR)
  screenshot: z7.string().min(1, "Payment evidence / screenshot reference is required"),
  comment: z7.string().max(500).optional(),
  fileSize: z7.number().optional()
});
var adminReviewSchema = z7.object({
  action: z7.enum(["APPROVE", "REJECT"], {
    error: "Action must be APPROVE or REJECT"
  }),
  rejectionReason: z7.string().max(500).optional(),
  comment: z7.string().max(500).optional()
});
var transactionQuerySchema = z7.object({
  page: z7.string().transform((val) => parseInt(val, 10)).pipe(z7.number().min(1)).optional(),
  limit: z7.string().transform((val) => parseInt(val, 10)).pipe(z7.number().min(1).max(100)).optional(),
  status: z7.enum(["PENDING", "VERIFIED", "REJECTED"]).optional(),
  type: z7.enum(["REGISTRATION", "EVENT", "MERCH"]).optional(),
  festID: z7.string().optional(),
  userID: z7.string().optional()
});
var transactionParamsSchema = z7.object({
  id: z7.string().min(1, "Transaction ID is required")
});

// src/middlewares/validators/fest.validator.ts
import { z as z8 } from "zod";
var festStatusValues = ["ACTIVE", "DRAFT", "EXPIRED"];
var collegeStatusValues = ["BLACKLISTED", "ALLOWED", "OTHER"];
var createFestSchema = z8.object({
  name: z8.string().trim().min(2, "Fest name must be at least 2 characters").max(255),
  tagline: z8.string().trim().max(500).optional(),
  logo: z8.string().trim().optional(),
  description: z8.string().trim().optional(),
  startDate: z8.coerce.date(),
  endDate: z8.coerce.date(),
  status: z8.enum(festStatusValues).optional().default("DRAFT"),
  registrationFee: z8.coerce.number().int().min(0).optional(),
  collegeStatus: z8.enum(collegeStatusValues).optional().default("ALLOWED"),
  society: z8.array(z8.string().trim().min(1)).optional().default([])
}).refine((data) => data.endDate >= data.startDate, {
  message: "endDate must be on or after startDate",
  path: ["endDate"]
});
var updateFestSchema = z8.object({
  name: z8.string().trim().min(2).max(255).optional(),
  tagline: z8.string().trim().max(500).nullable().optional(),
  logo: z8.string().trim().nullable().optional(),
  description: z8.string().trim().nullable().optional(),
  startDate: z8.coerce.date().optional(),
  endDate: z8.coerce.date().optional(),
  status: z8.enum(festStatusValues).optional(),
  registrationFee: z8.coerce.number().int().min(0).nullable().optional(),
  collegeStatus: z8.enum(collegeStatusValues).optional(),
  society: z8.array(z8.string().trim().min(1)).optional()
}).refine(
  (data) => {
    if (data.startDate && data.endDate) {
      return data.endDate >= data.startDate;
    }
    return true;
  },
  {
    message: "endDate must be on or after startDate",
    path: ["endDate"]
  }
);
var updateFestStatusSchema = z8.object({
  status: z8.enum(festStatusValues)
});
var listFestsQuerySchema = z8.object({
  page: z8.coerce.number().int().positive().optional().default(1),
  limit: z8.coerce.number().int().positive().max(100).optional().default(20),
  status: z8.enum(festStatusValues).optional(),
  search: z8.string().trim().optional()
});

// src/middlewares/validators/club.validator.ts
import { z as z9 } from "zod";
var clubSubTypeValues = [
  "TECHNICAL",
  "CULTURAL",
  "SPORTS",
  "HACKATHON",
  "LITERARY",
  "FMS"
];
var clubIdParamsSchema = z9.object({
  id: z9.string().min(1, "Club ID is required")
});
var createClubSchema = z9.object({
  name: z9.string().trim().min(2, "Club name must be at least 2 characters").max(255),
  subType: z9.enum(clubSubTypeValues),
  description: z9.string().trim().optional(),
  logo: z9.string().trim().optional()
});
var updateClubSchema = z9.object({
  name: z9.string().trim().min(2).max(255).optional(),
  subType: z9.enum(clubSubTypeValues).optional(),
  description: z9.string().trim().nullable().optional(),
  logo: z9.string().trim().nullable().optional()
});
var listClubsQuerySchema = z9.object({
  page: z9.coerce.number().int().positive().optional().default(1),
  limit: z9.coerce.number().int().positive().max(100).optional().default(20),
  subType: z9.enum(clubSubTypeValues).optional(),
  search: z9.string().trim().optional()
});

// src/middlewares/validators/event.validator.ts
import { z as z10 } from "zod";
var eventStatusValues = ["ACTIVE", "DRAFT", "EXPIRED"];
var repeatDayValues = [
  "MONDAY",
  "TUESDAY",
  "WEDNESDAY",
  "THURSDAY",
  "FRIDAY",
  "SATURDAY",
  "SUNDAY"
];
var eventIdParamsSchema = z10.object({
  id: z10.string().min(1, "Event ID is required")
});
var createEventSchema = z10.object({
  name: z10.string().trim().min(2, "Event name must be at least 2 characters").max(255),
  subHeading: z10.string().trim().max(500).optional(),
  prizeMoney: z10.unknown().optional(),
  type: z10.string().trim().max(100).optional(),
  description: z10.string().trim().min(5, "Description must be at least 5 characters"),
  poster: z10.string().trim().min(1, "Poster URL is required"),
  rules: z10.array(z10.string().trim().min(1)).default([]),
  location: z10.string().trim().max(255).optional(),
  startDate: z10.coerce.date(),
  endDate: z10.coerce.date().optional(),
  clubId: z10.string().trim().optional(),
  contact: z10.array(z10.string().trim().min(1)).default([]),
  pocID: z10.array(z10.string().trim().min(1)).default([]),
  weekly: z10.boolean().optional().default(false),
  repeatDay: z10.enum(repeatDayValues).optional(),
  priority: z10.coerce.number().int().min(0).optional().default(1),
  status: z10.enum(eventStatusValues).optional().default("DRAFT")
}).refine(
  (data) => {
    if (data.endDate) return data.endDate >= data.startDate;
    return true;
  },
  { message: "endDate must be on or after startDate", path: ["endDate"] }
).refine(
  (data) => {
    if (data.weekly && !data.repeatDay) return false;
    return true;
  },
  { message: "repeatDay is required when weekly is true", path: ["repeatDay"] }
);
var updateEventSchema = z10.object({
  name: z10.string().trim().min(2).max(255).optional(),
  subHeading: z10.string().trim().max(500).nullable().optional(),
  prizeMoney: z10.unknown().nullable().optional(),
  type: z10.string().trim().max(100).nullable().optional(),
  description: z10.string().trim().min(5).optional(),
  poster: z10.string().trim().min(1).optional(),
  rules: z10.array(z10.string().trim().min(1)).optional(),
  location: z10.string().trim().max(255).nullable().optional(),
  startDate: z10.coerce.date().optional(),
  endDate: z10.coerce.date().nullable().optional(),
  clubId: z10.string().trim().nullable().optional(),
  contact: z10.array(z10.string().trim().min(1)).optional(),
  pocID: z10.array(z10.string().trim().min(1)).optional(),
  weekly: z10.boolean().optional(),
  repeatDay: z10.enum(repeatDayValues).nullable().optional(),
  priority: z10.coerce.number().int().min(0).optional(),
  status: z10.enum(eventStatusValues).optional()
});
var updateEventStatusSchema = z10.object({
  status: z10.enum(eventStatusValues)
});
var listEventsQuerySchema = z10.object({
  page: z10.coerce.number().int().positive().optional().default(1),
  limit: z10.coerce.number().int().positive().max(100).optional().default(20),
  status: z10.enum(eventStatusValues).optional(),
  clubId: z10.string().trim().optional(),
  type: z10.string().trim().optional(),
  search: z10.string().trim().optional()
});

// src/middlewares/validators/institute.validator.ts
import { z as z11 } from "zod";
var instituteIdParamsSchema = z11.object({
  id: z11.string().min(1, "Institute ID is required")
});
var createInstituteSchema = z11.object({
  name: z11.string().trim().min(2, "Institute name must be at least 2 characters").max(255),
  description: z11.string().trim().min(2, "Description is required"),
  address: z11.string().trim().min(2, "Address is required"),
  logo: z11.string().trim().optional(),
  collegeStatus: z11.enum(collegeStatusValues).optional().default("ALLOWED")
});
var updateInstituteSchema = z11.object({
  name: z11.string().trim().min(2).max(255).optional(),
  description: z11.string().trim().min(2).optional(),
  address: z11.string().trim().min(2).optional(),
  logo: z11.string().trim().nullable().optional(),
  collegeStatus: z11.enum(collegeStatusValues).optional()
});
var listInstitutesQuerySchema = z11.object({
  page: z11.coerce.number().int().positive().optional().default(1),
  limit: z11.coerce.number().int().positive().max(100).optional().default(50),
  collegeStatus: z11.enum(collegeStatusValues).optional(),
  search: z11.string().trim().optional()
});

// src/middlewares/validators/notification.validator.ts
import { z as z12 } from "zod";
var notificationIdParamsSchema = z12.object({
  id: z12.string().min(1, "Notification ID is required")
});
var listNotificationsQuerySchema = z12.object({
  page: z12.coerce.number().int().positive().optional().default(1),
  limit: z12.coerce.number().int().positive().max(100).optional().default(20),
  unreadOnly: z12.string().optional().transform((v) => v === "true")
});

// src/routes/admins.ts
var adminsRouter = new Hono();
adminsRouter.use("*", authenticate);
adminsRouter.get("/me", requireAdmin2, asyncHandler(adminController.getMe));
adminsRouter.get("/", requireSuperAdmin2, asyncHandler(adminController.list));
adminsRouter.post(
  "/",
  requireSuperAdmin2,
  validateRequest(createAdminSchema, "body"),
  asyncHandler(adminController.create)
);
adminsRouter.get(
  "/:id",
  requireSuperAdmin2,
  validateRequest(adminIdParamsSchema, "params"),
  asyncHandler(adminController.getById)
);
adminsRouter.patch(
  "/:id",
  requireSuperAdmin2,
  validateRequest(adminIdParamsSchema, "params"),
  validateRequest(updateAdminSchema, "body"),
  asyncHandler(adminController.update)
);
adminsRouter.delete(
  "/:id",
  requireSuperAdmin2,
  validateRequest(adminIdParamsSchema, "params"),
  asyncHandler(adminController.remove)
);

// src/routes/adminOps.routes.ts
import { Hono as Hono2 } from "hono";

// src/services/adminSummary.service.ts
import { and as and2, count, desc, eq as eq4, ilike, or as or2, sum } from "drizzle-orm";
var AdminSummaryService = class {
  async getOperationalSummary() {
    const [
      totalFestsRes,
      activeFestsRes,
      totalEventsRes,
      activeEventsRes,
      totalClubsRes,
      totalRegistrationsRes,
      confirmedRegistrationsRes,
      totalTeamsRes,
      verifiedTxRes,
      pendingTxRes,
      verifiedRevenueRes
    ] = await Promise.all([
      db.select({ value: count() }).from(fests),
      db.select({ value: count() }).from(fests).where(eq4(fests.status, "ACTIVE")),
      db.select({ value: count() }).from(events),
      db.select({ value: count() }).from(events).where(eq4(events.status, "ACTIVE")),
      db.select({ value: count() }).from(clubs),
      db.select({ value: count() }).from(eventRegistrations),
      db.select({ value: count() }).from(eventRegistrations).where(eq4(eventRegistrations.status, "CONFIRMED")),
      db.select({ value: count() }).from(teams),
      db.select({ value: count() }).from(transactions).where(eq4(transactions.isVerified, true)),
      db.select({ value: count() }).from(transactions).where(eq4(transactions.isVerified, false)),
      db.select({ value: sum(transactions.amount) }).from(transactions).where(eq4(transactions.isVerified, true))
    ]);
    const verifiedCount = Number(verifiedTxRes[0]?.value ?? 0);
    const pendingCount = Number(pendingTxRes[0]?.value ?? 0);
    const totalTx = verifiedCount + pendingCount;
    return {
      fests: {
        total: Number(totalFestsRes[0]?.value ?? 0),
        active: Number(activeFestsRes[0]?.value ?? 0)
      },
      events: {
        total: Number(totalEventsRes[0]?.value ?? 0),
        active: Number(activeEventsRes[0]?.value ?? 0)
      },
      clubs: {
        total: Number(totalClubsRes[0]?.value ?? 0)
      },
      registrations: {
        total: Number(totalRegistrationsRes[0]?.value ?? 0),
        confirmed: Number(confirmedRegistrationsRes[0]?.value ?? 0)
      },
      teams: {
        total: Number(totalTeamsRes[0]?.value ?? 0)
      },
      transactions: {
        verified: verifiedCount,
        pending: pendingCount,
        total: totalTx,
        verifiedRevenue: Number(verifiedRevenueRes[0]?.value ?? 0)
      }
    };
  }
  async listRegistrations(filter = {}) {
    const page = filter.page ?? 1;
    const limit = filter.limit ?? 20;
    const offset = (page - 1) * limit;
    const conditions = [];
    if (filter.status) {
      conditions.push(eq4(eventRegistrations.status, filter.status));
    }
    if (filter.eventID) {
      conditions.push(eq4(eventRegistrations.eventID, filter.eventID));
    }
    if (filter.search) {
      const pattern = `%${filter.search}%`;
      conditions.push(
        or2(
          ilike(users.name, pattern),
          ilike(users.email, pattern),
          ilike(users.rollNumber, pattern),
          ilike(events.name, pattern)
        )
      );
    }
    const whereClause = conditions.length > 0 ? and2(...conditions) : void 0;
    const [rows, totalResult] = await Promise.all([
      db.select({
        id: eventRegistrations.id,
        status: eventRegistrations.status,
        createdAt: eventRegistrations.createdAt,
        eventID: eventRegistrations.eventID,
        eventName: events.name,
        userID: eventRegistrations.userID,
        studentName: users.name,
        studentEmail: users.email,
        rollNumber: users.rollNumber,
        college: users.college,
        hasPaid: users.hasPaid,
        teamID: eventRegistrations.teamID,
        teamName: teams.name
      }).from(eventRegistrations).leftJoin(users, eq4(eventRegistrations.userID, users.id)).leftJoin(events, eq4(eventRegistrations.eventID, events.id)).leftJoin(teams, eq4(eventRegistrations.teamID, teams.id)).where(whereClause).orderBy(desc(eventRegistrations.createdAt)).limit(limit).offset(offset),
      db.select({ value: count() }).from(eventRegistrations).leftJoin(users, eq4(eventRegistrations.userID, users.id)).leftJoin(events, eq4(eventRegistrations.eventID, events.id)).where(whereClause)
    ]);
    return {
      items: rows,
      total: Number(totalResult[0]?.value ?? 0),
      page,
      limit
    };
  }
};
var adminSummaryService = new AdminSummaryService();

// src/controllers/adminOps.controller.ts
var adminOpsController = {
  getSummary: async (c) => {
    const summary = await adminSummaryService.getOperationalSummary();
    return sendSuccess(c, summary, "Operational summary retrieved successfully");
  },
  listRegistrations: async (c) => {
    const page = Number(c.req.query("page") || 1);
    const limit = Math.min(Number(c.req.query("limit") || 20), 100);
    const status = c.req.query("status");
    const eventID = c.req.query("eventID") || void 0;
    const search = c.req.query("search") || void 0;
    const result = await adminSummaryService.listRegistrations({
      page: Number.isFinite(page) && page > 0 ? page : 1,
      limit: Number.isFinite(limit) && limit > 0 ? limit : 20,
      status,
      eventID,
      search
    });
    return sendPaginated(
      c,
      result.items,
      result.page,
      result.limit,
      result.total,
      "Registrations retrieved successfully"
    );
  }
};

// src/routes/adminOps.routes.ts
var adminOpsRouter = new Hono2();
adminOpsRouter.use("*", requireAdmin2);
adminOpsRouter.get("/summary", asyncHandler(adminOpsController.getSummary));
adminOpsRouter.get("/registrations", asyncHandler(adminOpsController.listRegistrations));

// src/routes/adminTransaction.routes.ts
import { Hono as Hono3 } from "hono";

// src/services/transaction.service.ts
import crypto6 from "crypto";
import { and as and4, count as count3, desc as desc3, eq as eq6 } from "drizzle-orm";

// src/services/payment/manual.provider.ts
import crypto2 from "crypto";
var ManualPaymentProvider = class {
  name = "manual";
  isConfigured() {
    return true;
  }
  async createOrder(params) {
    const orderId = `manual_ord_${crypto2.randomUUID()}`;
    return {
      orderId,
      provider: this.name,
      amount: params.amount,
      currency: params.currency || "INR",
      metadata: {
        mode: "manual",
        status: "PENDING_EVIDENCE_SUBMISSION",
        instructions: "Please complete your transfer and submit payment evidence (transaction ID and screenshot receipt) for administrator verification.",
        referenceId: params.transactionId
      }
    };
  }
  async verifyWebhook(_payload, _headers) {
    return {
      isValid: false,
      provider: this.name,
      error: "Manual payment provider does not process automated webhooks. Use administrator review workflow."
    };
  }
  async getOrderStatus(_orderId) {
    return {
      status: "PENDING_ADMIN_VERIFICATION"
    };
  }
};

// src/services/payment/onlineGateway.provider.ts
import crypto3 from "crypto";
var OnlineGatewayProvider = class {
  name = "online_gateway";
  keyId;
  keySecret;
  webhookSecret;
  constructor() {
    this.keyId = process.env.PAYMENT_GATEWAY_KEY || process.env.RAZORPAY_KEY_ID;
    this.keySecret = process.env.PAYMENT_GATEWAY_SECRET || process.env.RAZORPAY_KEY_SECRET;
    this.webhookSecret = process.env.PAYMENT_WEBHOOK_SECRET || process.env.RAZORPAY_WEBHOOK_SECRET;
  }
  isConfigured() {
    return Boolean(this.keyId && this.keySecret);
  }
  async createOrder(params) {
    if (!this.isConfigured()) {
      throw new Error(
        "Online payment gateway is not configured on this server. Please use manual payment submission."
      );
    }
    const orderId = `gateway_ord_${crypto3.randomUUID()}`;
    return {
      orderId,
      provider: this.name,
      amount: params.amount,
      currency: params.currency || "INR",
      paymentUrl: `https://checkout.xangoes.org/pay/${orderId}`,
      clientSecret: crypto3.randomBytes(16).toString("hex"),
      metadata: {
        transactionId: params.transactionId,
        status: "CREATED"
      }
    };
  }
  async verifyWebhook(payload, headers) {
    const signature = headers["x-webhook-signature"] || headers["x-razorpay-signature"];
    if (!signature) {
      return {
        isValid: false,
        provider: this.name,
        error: "Missing webhook signature header"
      };
    }
    const secret = this.webhookSecret || this.keySecret;
    if (!secret) {
      return {
        isValid: false,
        provider: this.name,
        error: "Webhook secret is not configured"
      };
    }
    try {
      const payloadString = typeof payload === "string" ? payload : JSON.stringify(payload);
      const expectedSignature = crypto3.createHmac("sha256", secret).update(payloadString).digest("hex");
      const sigBuffer = Buffer.from(signature);
      const expectedBuffer = Buffer.from(expectedSignature);
      if (sigBuffer.length !== expectedBuffer.length || !crypto3.timingSafeEqual(sigBuffer, expectedBuffer)) {
        return {
          isValid: false,
          provider: this.name,
          error: "Webhook signature verification failed"
        };
      }
      const parsed = typeof payload === "string" ? JSON.parse(payload) : payload;
      const event = parsed.event || parsed.type || "";
      const status = event.includes("success") || event.includes("captured") || parsed.status === "SUCCESS" ? "SUCCESS" : "FAILED";
      const transactionId = parsed.payload?.payment?.entity?.notes?.transactionId || parsed.transactionId;
      const providerOrderId = parsed.payload?.order?.entity?.id || parsed.orderId;
      const amount = parsed.payload?.payment?.entity?.amount || parsed.amount;
      return {
        isValid: true,
        provider: this.name,
        transactionId,
        providerOrderId,
        status,
        amount,
        rawPayload: parsed
      };
    } catch (error) {
      return {
        isValid: false,
        provider: this.name,
        error: `Webhook verification error: ${error.message}`
      };
    }
  }
  async getOrderStatus(orderId) {
    if (!this.isConfigured()) {
      throw new Error("Online payment gateway is not configured.");
    }
    return {
      status: "PENDING"
    };
  }
};

// src/services/payment/payment.service.ts
var PaymentService = class {
  providers = /* @__PURE__ */ new Map();
  constructor() {
    const manualProvider = new ManualPaymentProvider();
    const onlineProvider = new OnlineGatewayProvider();
    this.providers.set(manualProvider.name, manualProvider);
    this.providers.set(onlineProvider.name, onlineProvider);
  }
  /**
   * Get specific payment provider or default to manual
   */
  getProvider(name) {
    if (name && this.providers.has(name)) {
      const provider = this.providers.get(name);
      if (provider.isConfigured()) {
        return provider;
      }
    }
    if (name === "online_gateway" || name === "razorpay" || name === "stripe") {
      const online = this.providers.get("online_gateway");
      if (online && online.isConfigured()) {
        return online;
      }
    }
    return this.providers.get("manual");
  }
  /**
   * Create payment order with the selected provider
   */
  async createOrder(params, providerName) {
    const provider = this.getProvider(providerName);
    return provider.createOrder(params);
  }
  /**
   * Cryptographically verify and parse incoming webhook
   */
  async verifyWebhook(providerName, payload, headers) {
    const provider = this.providers.get(providerName);
    if (!provider) {
      return {
        isValid: false,
        provider: providerName,
        error: `Unknown payment provider: ${providerName}`
      };
    }
    return provider.verifyWebhook(payload, headers);
  }
  /**
   * List available providers and configuration status
   */
  getAvailableProviders() {
    const list = [];
    for (const [name, provider] of this.providers.entries()) {
      list.push({
        name,
        isConfigured: provider.isConfigured()
      });
    }
    return list;
  }
};
var paymentService = new PaymentService();

// src/services/storage/storage.service.ts
import crypto4 from "crypto";
var SecureEvidenceStorageProvider = class {
  name = "secure-evidence-storage";
  /**
   * Generate a signed upload URL or token for direct client-to-storage upload
   */
  async generateSignedUploadUrl(fileName, mimeType, folder = "payment-evidence") {
    const allowedMimeTypes = ["image/jpeg", "image/png", "image/webp", "application/pdf"];
    if (!allowedMimeTypes.includes(mimeType)) {
      throw new Error(`Unsupported evidence format: ${mimeType}. Allowed formats: JPG, PNG, WEBP, PDF`);
    }
    const uniqueId = crypto4.randomUUID();
    const sanitizedFileName = fileName.replace(/[^a-zA-Z0-9.-]/g, "_");
    const fileKey = `${folder}/${uniqueId}_${sanitizedFileName}`;
    const expiresAt = new Date(Date.now() + 15 * 60 * 1e3).toISOString();
    const publicUrl = `/storage/${fileKey}`;
    return {
      uploadUrl: `/api/transactions/upload-direct?key=${encodeURIComponent(fileKey)}`,
      fileKey,
      publicUrl,
      expiresAt,
      headers: {
        "Content-Type": mimeType
      }
    };
  }
  /**
   * Validates and returns structured reference and metadata for storing in the database
   */
  async verifyAndStoreReference(fileKeyOrUrl, metadata) {
    if (!fileKeyOrUrl || typeof fileKeyOrUrl !== "string") {
      throw new Error("Invalid file reference or URL provided");
    }
    const cleanRef = fileKeyOrUrl.trim();
    const isUrl = cleanRef.startsWith("http://") || cleanRef.startsWith("https://") || cleanRef.startsWith("/storage/");
    const fileName = cleanRef.split("/").pop() || "evidence";
    const extension = fileName.split(".").pop()?.toLowerCase() || "unknown";
    let fileType = "application/octet-stream";
    if (["jpg", "jpeg"].includes(extension)) fileType = "image/jpeg";
    else if (extension === "png") fileType = "image/png";
    else if (extension === "webp") fileType = "image/webp";
    else if (extension === "pdf") fileType = "application/pdf";
    return {
      fileReference: cleanRef,
      fileName,
      fileType,
      fileSize: metadata?.fileSize,
      url: isUrl ? cleanRef : `/storage/${cleanRef}`,
      uploadedAt: (/* @__PURE__ */ new Date()).toISOString(),
      provider: metadata?.provider || this.name
    };
  }
};
var evidenceStorage = new SecureEvidenceStorageProvider();

// src/services/notification.service.ts
import crypto5 from "crypto";
import { and as and3, count as count2, desc as desc2, eq as eq5 } from "drizzle-orm";
var NotificationService = class {
  async createNotification(input) {
    const id = `notif_${crypto5.randomUUID().slice(0, 8)}`;
    const [created] = await db.insert(notifications).values({
      id,
      userID: input.userID,
      title: input.title,
      message: input.message,
      type: input.type ?? "SYSTEM",
      isRead: false,
      link: input.link ?? null,
      createdAt: /* @__PURE__ */ new Date()
    }).returning();
    return created;
  }
  async notifySafely(input) {
    try {
      await this.createNotification(input);
    } catch {
    }
  }
  async listUserNotifications(userId, filter = {}) {
    const page = filter.page ?? 1;
    const limit = filter.limit ?? 20;
    const offset = (page - 1) * limit;
    const conditions = [eq5(notifications.userID, userId)];
    if (filter.unreadOnly) {
      conditions.push(eq5(notifications.isRead, false));
    }
    const whereClause = and3(...conditions);
    const [items, totalResult, unreadResult] = await Promise.all([
      db.select().from(notifications).where(whereClause).orderBy(desc2(notifications.createdAt)).limit(limit).offset(offset),
      db.select({ value: count2() }).from(notifications).where(whereClause),
      db.select({ value: count2() }).from(notifications).where(and3(eq5(notifications.userID, userId), eq5(notifications.isRead, false)))
    ]);
    return {
      items,
      total: Number(totalResult[0]?.value ?? 0),
      unreadCount: Number(unreadResult[0]?.value ?? 0),
      page,
      limit
    };
  }
  async markAsRead(userId, notificationId) {
    const existing = await db.select().from(notifications).where(eq5(notifications.id, notificationId)).limit(1);
    if (existing.length === 0) {
      throw createError.notFound("Notification not found");
    }
    if (existing[0].userID !== userId) {
      throw createError.forbidden("You cannot modify another user's notification");
    }
    const [updated] = await db.update(notifications).set({ isRead: true }).where(eq5(notifications.id, notificationId)).returning();
    return updated;
  }
  async markAllAsRead(userId) {
    const updated = await db.update(notifications).set({ isRead: true }).where(and3(eq5(notifications.userID, userId), eq5(notifications.isRead, false))).returning();
    return { updated: updated.length };
  }
};
var notificationService = new NotificationService();

// src/services/transaction.service.ts
var TransactionService = class {
  /**
   * Create a new transaction record and initialize payment order
   * Note: Does NOT mark payment as successful based on client input!
   */
  async createTransaction(user, input) {
    const { amount, type, festID, comment, paymentProvider = "manual" } = input;
    const transactionId = crypto6.randomUUID();
    const effectiveFestId = festID || user.festID || null;
    const paymentOrder = await paymentService.createOrder(
      {
        transactionId,
        amount,
        currency: "INR",
        description: `${type} payment for user ${user.name || user.email}`,
        userId: user.id,
        userEmail: user.email,
        userName: user.name || void 0,
        metadata: {
          festID: effectiveFestId,
          type
        }
      },
      paymentProvider
    );
    const [newTransaction] = await db.insert(transactions).values({
      id: transactionId,
      amount,
      userID: user.id,
      transactionID: paymentOrder.orderId,
      type,
      timestamp: /* @__PURE__ */ new Date(),
      festID: effectiveFestId,
      comment: comment || null,
      screenshot: null,
      isVerified: false,
      // Never verified initially!
      status: "PENDING",
      provider: paymentOrder.provider,
      providerOrderID: paymentOrder.orderId,
      metadata: paymentOrder.metadata || null,
      createdAt: /* @__PURE__ */ new Date(),
      updatedAt: /* @__PURE__ */ new Date()
    }).returning();
    return {
      transaction: newTransaction,
      paymentOrder,
      message: paymentOrder.provider === "manual" ? "Transaction created. Please submit payment evidence (screenshot/reference) to complete verification." : "Payment order initialized. Please complete payment through the gateway."
    };
  }
  /**
   * Submit payment evidence (screenshot reference and external transaction ID)
   * Securely stores reference and metadata rather than raw binary in DB.
   */
  async submitPaymentEvidence(transactionInternalId, user, input) {
    const [existing] = await db.select().from(transactions).where(eq6(transactions.id, transactionInternalId)).limit(1);
    if (!existing) {
      throw createError.notFound(`Transaction with ID '${transactionInternalId}' not found.`);
    }
    if (existing.userID !== user.id) {
      throw createError.forbidden("You do not have permission to update this transaction.");
    }
    if (existing.isVerified) {
      throw createError.badRequest("This transaction has already been verified and completed.");
    }
    const evidenceMeta = await evidenceStorage.verifyAndStoreReference(input.screenshot, {
      fileSize: input.fileSize
    });
    const [updated] = await db.update(transactions).set({
      screenshot: evidenceMeta.url,
      transactionID: input.transactionID || existing.transactionID,
      comment: input.comment || existing.comment,
      status: "PENDING",
      // Stays pending until admin review
      metadata: {
        ...existing.metadata,
        evidence: evidenceMeta,
        evidenceSubmittedAt: (/* @__PURE__ */ new Date()).toISOString()
      },
      updatedAt: /* @__PURE__ */ new Date()
    }).where(eq6(transactions.id, transactionInternalId)).returning();
    return {
      transaction: updated,
      message: "Payment evidence submitted successfully. Awaiting administrator review."
    };
  }
  /**
   * Handle payment provider webhook callbacks with cryptographic verification
   */
  async handleWebhook(providerName, payload, headers) {
    const verification = await paymentService.verifyWebhook(providerName, payload, headers);
    if (!verification.isValid) {
      throw createError.badRequest(`Webhook verification failed: ${verification.error}`);
    }
    const transactionId = verification.transactionId;
    if (!transactionId) {
      throw createError.badRequest("Webhook payload does not contain a valid transaction identifier.");
    }
    const [transaction] = await db.select().from(transactions).where(eq6(transactions.id, transactionId)).limit(1);
    if (!transaction) {
      throw createError.notFound(`Transaction '${transactionId}' not found.`);
    }
    if (transaction.isVerified) {
      return { message: "Transaction was already verified." };
    }
    if (verification.status === "SUCCESS") {
      return await db.transaction(async (tx) => {
        const [verifiedTx] = await tx.update(transactions).set({
          isVerified: true,
          status: "VERIFIED",
          providerOrderID: verification.providerOrderId || transaction.providerOrderID,
          metadata: {
            ...transaction.metadata,
            webhookPayload: verification.rawPayload,
            verifiedAt: (/* @__PURE__ */ new Date()).toISOString()
          },
          updatedAt: /* @__PURE__ */ new Date()
        }).where(eq6(transactions.id, transactionId)).returning();
        if (transaction.type === "REGISTRATION") {
          await tx.update(users).set({
            hasPaid: true,
            transactionID: verifiedTx.transactionID || verifiedTx.id,
            updatedAt: /* @__PURE__ */ new Date()
          }).where(eq6(users.id, transaction.userID));
          await tx.update(eventRegistrations).set({
            status: "CONFIRMED",
            updatedAt: /* @__PURE__ */ new Date()
          }).where(
            and4(
              eq6(eventRegistrations.userID, transaction.userID),
              eq6(eventRegistrations.status, "PENDING_PAYMENT")
            )
          );
        }
        return {
          transaction: verifiedTx,
          message: "Payment confirmed via provider webhook."
        };
      });
    } else {
      const [failedTx] = await db.update(transactions).set({
        status: "REJECTED",
        rejectionReason: "Payment failed at gateway provider",
        updatedAt: /* @__PURE__ */ new Date()
      }).where(eq6(transactions.id, transactionId)).returning();
      return {
        transaction: failedTx,
        message: "Payment marked as failed based on provider callback."
      };
    }
  }
  /**
   * Administrator Workflow: List pending or filtered transactions
   */
  async getPendingTransactions(admin, filter = {}) {
    const page = filter.page || 1;
    const limit = filter.limit || 10;
    const offset = (page - 1) * limit;
    const conditions = [];
    if (!admin.isSuperAdmin && admin.festID) {
      conditions.push(eq6(transactions.festID, admin.festID));
    } else if (filter.festID) {
      conditions.push(eq6(transactions.festID, filter.festID));
    }
    if (filter.status) {
      conditions.push(eq6(transactions.status, filter.status));
    }
    if (filter.type) {
      conditions.push(eq6(transactions.type, filter.type));
    }
    if (filter.userID) {
      conditions.push(eq6(transactions.userID, filter.userID));
    }
    const combinedCondition = conditions.length > 0 ? and4(...conditions) : void 0;
    const [{ total }] = await db.select({ total: count3() }).from(transactions).where(combinedCondition);
    const items = await db.select({
      id: transactions.id,
      amount: transactions.amount,
      userID: transactions.userID,
      transactionID: transactions.transactionID,
      type: transactions.type,
      timestamp: transactions.timestamp,
      festID: transactions.festID,
      comment: transactions.comment,
      screenshot: transactions.screenshot,
      isVerified: transactions.isVerified,
      status: transactions.status,
      rejectionReason: transactions.rejectionReason,
      reviewedBy: transactions.reviewedBy,
      reviewedAt: transactions.reviewedAt,
      provider: transactions.provider,
      providerOrderID: transactions.providerOrderID,
      metadata: transactions.metadata,
      createdAt: transactions.createdAt,
      userName: users.name,
      userEmail: users.email,
      userMobile: users.mobile,
      userCollege: users.college
    }).from(transactions).leftJoin(users, eq6(transactions.userID, users.id)).where(combinedCondition).orderBy(desc3(transactions.createdAt)).limit(limit).offset(offset);
    return {
      items,
      total: Number(total),
      page,
      limit
    };
  }
  /**
   * Administrator Workflow: Review (Approve / Reject) a submission
   * Ensures transaction and related user/registration states remain consistent.
   */
  async reviewTransaction(transactionId, admin, input) {
    const [transaction] = await db.select().from(transactions).where(eq6(transactions.id, transactionId)).limit(1);
    if (!transaction) {
      throw createError.notFound(`Transaction with ID '${transactionId}' not found.`);
    }
    if (!admin.isSuperAdmin && admin.festID && transaction.festID && admin.festID !== transaction.festID) {
      throw createError.forbidden("You cannot review transactions outside your assigned fest.");
    }
    const { action, rejectionReason, comment } = input;
    if (action === "APPROVE") {
      return await db.transaction(async (tx) => {
        const [approvedTx] = await tx.update(transactions).set({
          isVerified: true,
          status: "VERIFIED",
          reviewedBy: admin.id,
          reviewedAt: /* @__PURE__ */ new Date(),
          comment: comment || transaction.comment,
          rejectionReason: null,
          updatedAt: /* @__PURE__ */ new Date()
        }).where(eq6(transactions.id, transactionId)).returning();
        if (transaction.type === "REGISTRATION") {
          await tx.update(users).set({
            hasPaid: true,
            transactionID: approvedTx.transactionID || approvedTx.id,
            updatedAt: /* @__PURE__ */ new Date()
          }).where(eq6(users.id, transaction.userID));
          await tx.update(eventRegistrations).set({
            status: "CONFIRMED",
            updatedAt: /* @__PURE__ */ new Date()
          }).where(
            and4(
              eq6(eventRegistrations.userID, transaction.userID),
              eq6(eventRegistrations.status, "PENDING_PAYMENT")
            )
          );
        }
        return {
          transaction: approvedTx,
          message: "Transaction approved and verified successfully. Related registrations confirmed."
        };
      }).then(async (res) => {
        await notificationService.notifySafely({
          userID: transaction.userID,
          title: "Payment Verified",
          message: `Your payment of \u20B9${transaction.amount} (${transaction.type}) has been verified.`,
          type: "PAYMENT",
          link: "/dashboard"
        });
        return res;
      });
    } else {
      return await db.transaction(async (tx) => {
        const [rejectedTx] = await tx.update(transactions).set({
          isVerified: false,
          status: "REJECTED",
          rejectionReason: rejectionReason || "Evidence could not be verified by administrator",
          reviewedBy: admin.id,
          reviewedAt: /* @__PURE__ */ new Date(),
          comment: comment || transaction.comment,
          updatedAt: /* @__PURE__ */ new Date()
        }).where(eq6(transactions.id, transactionId)).returning();
        return {
          transaction: rejectedTx,
          message: "Transaction rejected. Reason recorded and exposed to participant."
        };
      }).then(async (res) => {
        await notificationService.notifySafely({
          userID: transaction.userID,
          title: "Payment Rejected",
          message: `Your payment of \u20B9${transaction.amount} was rejected: ${rejectionReason || "Evidence could not be verified."}`,
          type: "PAYMENT",
          link: "/dashboard"
        });
        return res;
      });
    }
  }
  /**
   * Get user's transactions with status and receipt details
   */
  async getUserTransactions(userId) {
    return await db.select().from(transactions).where(eq6(transactions.userID, userId)).orderBy(desc3(transactions.createdAt));
  }
  /**
   * Retrieve single transaction details by ID
   */
  async getTransactionById(transactionId, userId) {
    const [transaction] = await db.select().from(transactions).where(eq6(transactions.id, transactionId)).limit(1);
    if (!transaction) {
      throw createError.notFound(`Transaction with ID '${transactionId}' not found.`);
    }
    if (userId && transaction.userID !== userId) {
      throw createError.forbidden("You do not have permission to view this transaction.");
    }
    let festInfo = null;
    if (transaction.festID) {
      const [fest] = await db.select({ id: fests.id, name: fests.name, logo: fests.logo }).from(fests).where(eq6(fests.id, transaction.festID)).limit(1);
      festInfo = fest || null;
    }
    return {
      ...transaction,
      fest: festInfo,
      receiptDetails: {
        receiptNumber: `RCP-${transaction.id.substring(0, 8).toUpperCase()}`,
        issuedTo: transaction.userID,
        amount: transaction.amount,
        status: transaction.status,
        isVerified: transaction.isVerified,
        paymentReference: transaction.transactionID,
        date: transaction.timestamp
      }
    };
  }
};
var transactionService = new TransactionService();

// src/controllers/transaction.controller.ts
var transactionController = {
  /**
   * POST /transactions
   * Create a transaction and initialize payment order
   */
  createTransaction: async (c) => {
    const user = c.get("user");
    const body = await c.req.json();
    const result = await transactionService.createTransaction(user, body);
    return sendCreated(c, result, result.message);
  },
  /**
   * POST /transactions/upload-url
   * Generate secure signed upload URL for payment evidence
   */
  getSignedUploadUrl: async (c) => {
    const body = await c.req.json();
    const fileName = body.fileName || "evidence.jpg";
    const mimeType = body.mimeType || "image/jpeg";
    const result = await evidenceStorage.generateSignedUploadUrl(fileName, mimeType);
    return sendSuccess(c, result, "Signed upload URL generated successfully");
  },
  /**
   * POST /transactions/:id/evidence
   * Submit payment evidence (reference ID and screenshot URL)
   */
  submitEvidence: async (c) => {
    const user = c.get("user");
    const { id } = c.req.param();
    const body = await c.req.json();
    const result = await transactionService.submitPaymentEvidence(id, user, body);
    return sendSuccess(c, result, result.message);
  },
  /**
   * GET /transactions/me
   * List authenticated participant's transactions
   */
  getMyTransactions: async (c) => {
    const user = c.get("user");
    const transactions2 = await transactionService.getUserTransactions(user.id);
    return sendSuccess(c, transactions2, "Transactions retrieved successfully");
  },
  /**
   * GET /transactions/:id
   * Get transaction details and receipt details
   */
  getTransactionById: async (c) => {
    const user = c.get("user");
    const { id } = c.req.param();
    const transaction = await transactionService.getTransactionById(id, user.id);
    return sendSuccess(c, transaction, "Transaction details retrieved successfully");
  },
  /**
   * POST /transactions/webhook/:provider
   * Cryptographically verified payment provider callback
   */
  handleWebhook: async (c) => {
    const { provider } = c.req.param();
    const payload = await c.req.json().catch(() => ({}));
    const headers = {};
    for (const [key, value] of Object.entries(c.req.header())) {
      if (typeof value === "string") {
        headers[key.toLowerCase()] = value;
      }
    }
    const result = await transactionService.handleWebhook(provider, payload, headers);
    return sendSuccess(c, result, result.message);
  },
  // ==========================================
  // Administrator Workflow Endpoints
  // ==========================================
  /**
   * GET /admin/transactions
   * List transactions with filters (status, type, festID, pagination)
   */
  getAdminTransactions: async (c) => {
    const admin = c.get("admin");
    const query = c.req.query();
    const page = query.page ? parseInt(query.page, 10) : 1;
    const limit = query.limit ? parseInt(query.limit, 10) : 10;
    const status = query.status;
    const type = query.type;
    const festID = query.festID;
    const userID = query.userID;
    const result = await transactionService.getPendingTransactions(admin, {
      page,
      limit,
      status,
      type,
      festID,
      userID
    });
    return sendPaginated(
      c,
      result.items,
      result.page,
      result.limit,
      result.total,
      "Transactions retrieved successfully"
    );
  },
  /**
   * GET /admin/transactions/:id
   * Administrator inspects full transaction details and evidence
   */
  getAdminTransactionById: async (c) => {
    const { id } = c.req.param();
    const transaction = await transactionService.getTransactionById(id);
    return sendSuccess(c, transaction, "Transaction details retrieved successfully");
  },
  /**
   * POST /admin/transactions/:id/review
   * Administrator approves or rejects a submission
   */
  reviewTransaction: async (c) => {
    const admin = c.get("admin");
    const { id } = c.req.param();
    const body = await c.req.json();
    const result = await transactionService.reviewTransaction(id, admin, body);
    return sendSuccess(c, result, result.message);
  }
};

// src/routes/adminTransaction.routes.ts
var adminTransactionRouter = new Hono3();
adminTransactionRouter.get(
  "/",
  validateRequest(transactionQuerySchema, "query"),
  requireAdmin2,
  asyncHandler(transactionController.getAdminTransactions)
);
adminTransactionRouter.get(
  "/:id",
  validateRequest(transactionParamsSchema, "params"),
  requireAdmin2,
  asyncHandler(transactionController.getAdminTransactionById)
);
adminTransactionRouter.post(
  "/:id/review",
  validateRequest(transactionParamsSchema, "params"),
  validateRequest(adminReviewSchema, "body"),
  requireAdmin2,
  asyncHandler(transactionController.reviewTransaction)
);

// src/routes/auth.ts
import { Hono as Hono4 } from "hono";

// src/controllers/auth.ts
var authController = {
  /**
   * Called by the client after every successful Firebase sign-in. Creates the user
   * record on first sign-in and reports profile completion and admin context.
   */
  createSession: async (c) => {
    const auth = getAuth(c);
    const { user, created } = await userService.provisionFromToken(auth.firebase);
    const data = {
      user: toUserProfile(user),
      admin: toAdminContext(auth.admin)
    };
    return created ? sendCreated(c, data, "Account created successfully") : sendSuccess(c, data, "Signed in successfully");
  }
};

// src/routes/auth.ts
var authRouter = new Hono4();
authRouter.post("/session", authenticate, asyncHandler(authController.createSession));

// src/routes/clubs.ts
import { Hono as Hono5 } from "hono";

// src/services/club.service.ts
import crypto7 from "crypto";
import { and as and5, count as count4, asc, eq as eq7, ilike as ilike2 } from "drizzle-orm";
var ClubService = class {
  async listClubs(filter = {}) {
    const page = filter.page ?? 1;
    const limit = filter.limit ?? 20;
    const offset = (page - 1) * limit;
    const conditions = [];
    if (filter.subType) {
      conditions.push(eq7(clubs.subType, filter.subType));
    }
    if (filter.search) {
      conditions.push(ilike2(clubs.name, `%${filter.search}%`));
    }
    const whereClause = conditions.length > 0 ? and5(...conditions) : void 0;
    const [items, totalResult] = await Promise.all([
      db.select().from(clubs).where(whereClause).orderBy(asc(clubs.name)).limit(limit).offset(offset),
      db.select({ value: count4() }).from(clubs).where(whereClause)
    ]);
    return {
      items,
      total: Number(totalResult[0]?.value ?? 0),
      page,
      limit
    };
  }
  async getClubById(id) {
    const rows = await db.select().from(clubs).where(eq7(clubs.id, id)).limit(1);
    if (rows.length === 0) {
      throw createError.notFound("Club not found");
    }
    return rows[0];
  }
  async createClub(input) {
    const id = `club_${crypto7.randomUUID().slice(0, 8)}`;
    const now = /* @__PURE__ */ new Date();
    const [created] = await db.insert(clubs).values({
      id,
      name: input.name,
      subType: input.subType,
      description: input.description ?? null,
      logo: input.logo ?? null,
      events: [],
      createdAt: now,
      updatedAt: now
    }).returning();
    return created;
  }
  async updateClub(id, input) {
    await this.getClubById(id);
    const [updated] = await db.update(clubs).set({
      ...input,
      updatedAt: /* @__PURE__ */ new Date()
    }).where(eq7(clubs.id, id)).returning();
    return updated;
  }
  async deleteClub(id) {
    await this.getClubById(id);
    await db.delete(clubs).where(eq7(clubs.id, id));
  }
};
var clubService = new ClubService();

// src/controllers/club.controller.ts
var clubController = {
  list: async (c) => {
    const query = c.get("validatedQuery");
    const result = await clubService.listClubs(query);
    return sendPaginated(
      c,
      result.items,
      result.page,
      result.limit,
      result.total,
      "Clubs retrieved successfully"
    );
  },
  getById: async (c) => {
    const { id } = c.get("validatedParams");
    const club = await clubService.getClubById(id);
    return sendSuccess(c, club, "Club retrieved successfully");
  },
  create: async (c) => {
    const body = c.get("validatedBody");
    const club = await clubService.createClub(body);
    return sendCreated(c, club, "Club created successfully");
  },
  update: async (c) => {
    const { id } = c.get("validatedParams");
    const body = c.get("validatedBody");
    const club = await clubService.updateClub(id, body);
    return sendSuccess(c, club, "Club updated successfully");
  },
  remove: async (c) => {
    const { id } = c.get("validatedParams");
    await clubService.deleteClub(id);
    return sendNoContent(c, "Club deleted successfully");
  }
};

// src/routes/clubs.ts
var clubsRouter = new Hono5();
clubsRouter.get(
  "/",
  validateRequest(listClubsQuerySchema, "query"),
  asyncHandler(clubController.list)
);
clubsRouter.get(
  "/:id",
  validateRequest(clubIdParamsSchema, "params"),
  asyncHandler(clubController.getById)
);
clubsRouter.post(
  "/",
  requireAdmin2,
  validateRequest(createClubSchema, "body"),
  asyncHandler(clubController.create)
);
clubsRouter.put(
  "/:id",
  requireAdmin2,
  validateRequest(clubIdParamsSchema, "params"),
  validateRequest(updateClubSchema, "body"),
  asyncHandler(clubController.update)
);
clubsRouter.delete(
  "/:id",
  requireAdmin2,
  validateRequest(clubIdParamsSchema, "params"),
  asyncHandler(clubController.remove)
);

// src/routes/events.ts
import { Hono as Hono6 } from "hono";

// src/services/event.service.ts
import crypto8 from "crypto";
import { and as and6, asc as asc2, count as count5, eq as eq8, ilike as ilike3, or as or3 } from "drizzle-orm";
var EventService = class {
  async listEvents(filter = {}) {
    const page = filter.page ?? 1;
    const limit = filter.limit ?? 20;
    const offset = (page - 1) * limit;
    const conditions = [];
    if (filter.status) {
      conditions.push(eq8(events.status, filter.status));
    }
    if (filter.clubId) {
      conditions.push(eq8(events.clubId, filter.clubId));
    }
    if (filter.type) {
      conditions.push(ilike3(events.type, filter.type));
    }
    if (filter.search) {
      const pattern = `%${filter.search}%`;
      conditions.push(
        or3(
          ilike3(events.name, pattern),
          ilike3(events.subHeading, pattern),
          ilike3(events.description, pattern)
        )
      );
    }
    const whereClause = conditions.length > 0 ? and6(...conditions) : void 0;
    const [items, totalResult] = await Promise.all([
      db.select().from(events).where(whereClause).orderBy(asc2(events.priority), asc2(events.startDate)).limit(limit).offset(offset),
      db.select({ value: count5() }).from(events).where(whereClause)
    ]);
    return {
      items,
      total: Number(totalResult[0]?.value ?? 0),
      page,
      limit
    };
  }
  async getEventById(id) {
    const rows = await db.select().from(events).where(eq8(events.id, id)).limit(1);
    if (rows.length === 0) {
      throw createError.notFound("Event not found");
    }
    return rows[0];
  }
  async createEvent(input) {
    const id = `evt_${crypto8.randomUUID().slice(0, 8)}`;
    const now = /* @__PURE__ */ new Date();
    const [created] = await db.insert(events).values({
      id,
      name: input.name,
      subHeading: input.subHeading ?? null,
      prizeMoney: input.prizeMoney ?? null,
      type: input.type ?? null,
      description: input.description,
      poster: input.poster,
      rules: input.rules ?? [],
      location: input.location ?? null,
      startDate: input.startDate,
      endDate: input.endDate ?? null,
      clubId: input.clubId ?? null,
      contact: input.contact ?? [],
      pocID: input.pocID ?? [],
      weekly: input.weekly ?? false,
      repeatDay: input.repeatDay ?? null,
      priority: input.priority ?? 1,
      status: input.status ?? "DRAFT",
      createdAt: now,
      updatedAt: now
    }).returning();
    return created;
  }
  async updateEvent(id, input) {
    const existing = await this.getEventById(id);
    const startDate = input.startDate ?? existing.startDate;
    const endDate = input.endDate === void 0 ? existing.endDate : input.endDate;
    if (endDate && endDate < startDate) {
      throw createError.badRequest("endDate must be on or after startDate");
    }
    const weekly = input.weekly ?? existing.weekly;
    const repeatDay = input.repeatDay === void 0 ? existing.repeatDay : input.repeatDay;
    if (weekly && !repeatDay) {
      throw createError.badRequest("repeatDay is required when weekly is true");
    }
    const [updated] = await db.update(events).set({
      ...input,
      updatedAt: /* @__PURE__ */ new Date()
    }).where(eq8(events.id, id)).returning();
    return updated;
  }
  async updateEventStatus(id, status) {
    await this.getEventById(id);
    const [updated] = await db.update(events).set({ status, updatedAt: /* @__PURE__ */ new Date() }).where(eq8(events.id, id)).returning();
    return updated;
  }
  async deleteEvent(id) {
    await this.getEventById(id);
    await db.delete(events).where(eq8(events.id, id));
  }
};
var eventService = new EventService();

// src/controllers/event.controller.ts
var eventController = {
  list: async (c) => {
    const query = c.get("validatedQuery");
    const result = await eventService.listEvents(query);
    return sendPaginated(
      c,
      result.items,
      result.page,
      result.limit,
      result.total,
      "Events retrieved successfully"
    );
  },
  getById: async (c) => {
    const { id } = c.get("validatedParams");
    const event = await eventService.getEventById(id);
    return sendSuccess(c, event, "Event retrieved successfully");
  },
  create: async (c) => {
    const body = c.get("validatedBody");
    const event = await eventService.createEvent(body);
    return sendCreated(c, event, "Event created successfully");
  },
  update: async (c) => {
    const { id } = c.get("validatedParams");
    const body = c.get("validatedBody");
    const event = await eventService.updateEvent(id, body);
    return sendSuccess(c, event, "Event updated successfully");
  },
  updateStatus: async (c) => {
    const { id } = c.get("validatedParams");
    const { status } = c.get("validatedBody");
    const event = await eventService.updateEventStatus(id, status);
    return sendSuccess(c, event, "Event status updated successfully");
  },
  remove: async (c) => {
    const { id } = c.get("validatedParams");
    await eventService.deleteEvent(id);
    return sendNoContent(c, "Event deleted successfully");
  }
};

// src/routes/events.ts
var eventsRouter = new Hono6();
eventsRouter.get(
  "/",
  validateRequest(listEventsQuerySchema, "query"),
  asyncHandler(eventController.list)
);
eventsRouter.get(
  "/:id",
  validateRequest(eventIdParamsSchema, "params"),
  asyncHandler(eventController.getById)
);
eventsRouter.post(
  "/",
  requireAdmin2,
  validateRequest(createEventSchema, "body"),
  asyncHandler(eventController.create)
);
eventsRouter.put(
  "/:id",
  requireAdmin2,
  validateRequest(eventIdParamsSchema, "params"),
  validateRequest(updateEventSchema, "body"),
  asyncHandler(eventController.update)
);
eventsRouter.patch(
  "/:id/status",
  requireAdmin2,
  validateRequest(eventIdParamsSchema, "params"),
  validateRequest(updateEventStatusSchema, "body"),
  asyncHandler(eventController.updateStatus)
);
eventsRouter.delete(
  "/:id",
  requireAdmin2,
  validateRequest(eventIdParamsSchema, "params"),
  asyncHandler(eventController.remove)
);

// src/routes/fests.ts
import { Hono as Hono7 } from "hono";

// src/services/fest.service.ts
import crypto9 from "crypto";
import { and as and7, count as count6, desc as desc4, eq as eq9, ilike as ilike4, or as or4 } from "drizzle-orm";
var FestService = class {
  async listFests(filter = {}) {
    const page = filter.page ?? 1;
    const limit = filter.limit ?? 20;
    const offset = (page - 1) * limit;
    const conditions = [];
    if (filter.status) {
      conditions.push(eq9(fests.status, filter.status));
    }
    if (filter.search) {
      const pattern = `%${filter.search}%`;
      conditions.push(or4(ilike4(fests.name, pattern), ilike4(fests.tagline, pattern)));
    }
    const whereClause = conditions.length > 0 ? and7(...conditions) : void 0;
    const [items, totalResult] = await Promise.all([
      db.select().from(fests).where(whereClause).orderBy(desc4(fests.startDate)).limit(limit).offset(offset),
      db.select({ value: count6() }).from(fests).where(whereClause)
    ]);
    return {
      items,
      total: Number(totalResult[0]?.value ?? 0),
      page,
      limit
    };
  }
  async getFestById(id) {
    const rows = await db.select().from(fests).where(eq9(fests.id, id)).limit(1);
    if (rows.length === 0) {
      throw createError.notFound("Fest not found");
    }
    return rows[0];
  }
  async createFest(input) {
    const id = `fest_${crypto9.randomUUID().slice(0, 8)}`;
    const now = /* @__PURE__ */ new Date();
    const [created] = await db.insert(fests).values({
      id,
      name: input.name,
      tagline: input.tagline ?? null,
      logo: input.logo ?? null,
      description: input.description ?? null,
      startDate: input.startDate,
      endDate: input.endDate,
      status: input.status ?? "DRAFT",
      registrationFee: input.registrationFee ?? 0,
      collegeStatus: input.collegeStatus ?? "ALLOWED",
      society: input.society ?? [],
      createdAt: now,
      updatedAt: now
    }).returning();
    return created;
  }
  async updateFest(id, input) {
    const existing = await this.getFestById(id);
    const startDate = input.startDate ?? existing.startDate;
    const endDate = input.endDate ?? existing.endDate;
    if (endDate < startDate) {
      throw createError.badRequest("endDate must be on or after startDate");
    }
    const [updated] = await db.update(fests).set({
      ...input,
      updatedAt: /* @__PURE__ */ new Date()
    }).where(eq9(fests.id, id)).returning();
    return updated;
  }
  async updateFestStatus(id, status) {
    await this.getFestById(id);
    const [updated] = await db.update(fests).set({ status, updatedAt: /* @__PURE__ */ new Date() }).where(eq9(fests.id, id)).returning();
    return updated;
  }
  async deleteFest(id) {
    await this.getFestById(id);
    await db.delete(fests).where(eq9(fests.id, id));
  }
};
var festService = new FestService();

// src/controllers/fest.controller.ts
var festController = {
  list: async (c) => {
    const query = c.get("validatedQuery");
    const result = await festService.listFests(query);
    return sendPaginated(
      c,
      result.items,
      result.page,
      result.limit,
      result.total,
      "Fests retrieved successfully"
    );
  },
  getById: async (c) => {
    const { festId } = c.get("validatedParams");
    const fest = await festService.getFestById(festId);
    return sendSuccess(c, fest, "Fest retrieved successfully");
  },
  create: async (c) => {
    const body = c.get("validatedBody");
    const fest = await festService.createFest(body);
    return sendCreated(c, fest, "Fest created successfully");
  },
  update: async (c) => {
    const { festId } = c.get("validatedParams");
    const body = c.get("validatedBody");
    const fest = await festService.updateFest(festId, body);
    return sendSuccess(c, fest, "Fest updated successfully");
  },
  updateStatus: async (c) => {
    const { festId } = c.get("validatedParams");
    const { status } = c.get("validatedBody");
    const fest = await festService.updateFestStatus(festId, status);
    return sendSuccess(c, fest, "Fest status updated successfully");
  },
  remove: async (c) => {
    const { festId } = c.get("validatedParams");
    await festService.deleteFest(festId);
    return sendNoContent(c, "Fest deleted successfully");
  }
};

// src/routes/fests.ts
var festsRouter = new Hono7();
festsRouter.get(
  "/",
  validateRequest(listFestsQuerySchema, "query"),
  asyncHandler(festController.list)
);
festsRouter.get(
  "/:festId",
  validateRequest(festIdParamsSchema, "params"),
  asyncHandler(festController.getById)
);
festsRouter.post(
  "/",
  requireAdmin2,
  requireDeveloper,
  validateRequest(createFestSchema, "body"),
  asyncHandler(festController.create)
);
festsRouter.put(
  "/:festId",
  requireAdmin2,
  validateRequest(festIdParamsSchema, "params"),
  requireFestScope("festId"),
  validateRequest(updateFestSchema, "body"),
  asyncHandler(festController.update)
);
festsRouter.patch(
  "/:festId/status",
  requireAdmin2,
  requireDeveloper,
  validateRequest(festIdParamsSchema, "params"),
  validateRequest(updateFestStatusSchema, "body"),
  asyncHandler(festController.updateStatus)
);
festsRouter.delete(
  "/:festId",
  requireAdmin2,
  requireDeveloper,
  validateRequest(festIdParamsSchema, "params"),
  asyncHandler(festController.remove)
);
festsRouter.get(
  "/:festId/admins",
  authenticate,
  validateRequest(festIdParamsSchema, "params"),
  requireFestAdmin2("festId"),
  asyncHandler(adminController.listByFest)
);

// src/routes/health.ts
import { Hono as Hono8 } from "hono";

// src/controllers/health.ts
var { getHealth } = healthService;
var healthController = {
  getHealth: async (c) => {
    return sendSuccess(c, getHealth());
  }
};

// src/services/test.service.ts
var TestService = class {
  /**
   * @description Create a new user (demo implementation)
   * @param userData - User data from request body
   * @returns Created user object
   */
  createUser(userData) {
    return {
      user: {
        id: crypto.randomUUID(),
        ...userData,
        createdAt: (/* @__PURE__ */ new Date()).toISOString()
      }
    };
  }
  /**
   * @description Get paginated users (demo implementation)
   * @param page - Page number
   * @param limit - Items per page
   * @param search - Search term
   * @returns Users list with pagination
   */
  getUsers(page = 1, limit = 10, search = "") {
    return {
      users: [
        {
          id: "123e4567-e89b-12d3-a456-426614174000",
          name: "John Doe",
          email: "john@example.com",
          age: 25
        }
      ],
      pagination: {
        page,
        limit,
        total: 1,
        search
      }
    };
  }
  /**
   * @description Get user by ID (demo implementation)
   * @param id - User ID
   * @returns User object
   */
  getUserById(id) {
    return {
      user: {
        id,
        name: "John Doe",
        email: "john@example.com",
        age: 25
      }
    };
  }
  /**
   * @description Update user (demo implementation)
   * @param id - User ID
   * @param updateData - Data to update
   * @returns Updated user object
   */
  updateUser(id, updateData) {
    return {
      user: {
        id,
        ...updateData,
        updatedAt: (/* @__PURE__ */ new Date()).toISOString()
      }
    };
  }
  /**
   * @description Get test endpoint information
   * @returns Test endpoint documentation
   */
  getTestInfo() {
    return {
      message: "This is a test endpoint to showcase schema validation middleware",
      endpoints: {
        "POST /test/users": "Creates a user with body validation",
        "GET /test/users": "Gets users with query parameter validation",
        "GET /test/users/:id": "Gets user by ID with params validation",
        "PUT /test/users/:id": "Updates user with both params and body validation"
      },
      schemas: {
        createUser: "name (string, required), email (email, required), age (number, min 18, optional)",
        updateUser: "name (string, optional), email (email, optional)",
        getUserQuery: "page (number, min 1, optional), limit (number, 1-100, optional), search (string, optional)",
        userParams: "id (UUID format, required)"
      }
    };
  }
};
var testService = new TestService();

// src/controllers/test.ts
var {
  createUser: createUserService,
  getUsers: getUsersService,
  getUserById: getUserByIdService,
  updateUser: updateUserService,
  getTestInfo: getTestInfoService
} = testService;
var testController = {
  // Test body validation
  createUser: async (c) => {
    const body = await c.req.json();
    const result = createUserService(body);
    return sendCreated(c, result, "User created successfully");
  },
  // Test query parameter validation
  getUsers: async (c) => {
    const query = c.req.query();
    const page = query.page ? parseInt(query.page, 10) : 1;
    const limit = query.limit ? parseInt(query.limit, 10) : 10;
    const search = query.search || "";
    const result = getUsersService(page, limit, search);
    return sendSuccess(c, result, "Users retrieved successfully");
  },
  // Test params validation
  getUserById: async (c) => {
    const { id } = c.req.param();
    const result = getUserByIdService(id);
    return sendSuccess(c, result, "User retrieved successfully");
  },
  // Test body validation for updates
  updateUser: async (c) => {
    const { id } = c.req.param();
    const body = await c.req.json();
    const result = updateUserService(id, body);
    return sendSuccess(c, result, "User updated successfully");
  },
  // Simple endpoint without validation
  getTestInfo: async (c) => {
    const result = getTestInfoService();
    return sendSuccess(c, result, "Test endpoint information");
  }
};

// src/controllers/user.ts
async function updateProfile(c, userId) {
  const patch = updateProfileSchema.parse(await c.req.json());
  const updated = await userService.updateProfile(userId, patch);
  return sendSuccess(c, { user: toUserProfile(updated) }, "Profile updated successfully");
}
var userController = {
  getMe: async (c) => {
    const auth = getAuth(c);
    const user = requireParticipant(auth);
    return sendSuccess(c, { user: toUserProfile(user), admin: toAdminContext(auth.admin) });
  },
  updateMe: async (c) => {
    const user = requireParticipant(getAuth(c));
    return updateProfile(c, user.id);
  },
  getById: async (c) => {
    const id = getParam(c, "id");
    requireSelfOrSuperAdmin(getAuth(c), id);
    const user = await userService.findById(id);
    if (!user) throw createError.notFound("User not found");
    return sendSuccess(c, { user: toUserProfile(user) });
  },
  /** Users can only update their own record; any other id is rejected before touching the DB. */
  updateById: async (c) => {
    const id = getParam(c, "id");
    requireSelf(getAuth(c), id);
    return updateProfile(c, id);
  }
};

// src/services/registration.service.ts
import crypto10 from "crypto";
import { and as and8, count as count7, eq as eq10, inArray as inArray2, or as or5 } from "drizzle-orm";
var RegistrationService = class {
  /**
   * Create a new registration or return existing (idempotency)
   */
  async createRegistration(user, input) {
    const { eventID, teamID, transactionID } = input;
    const missingFields = [];
    if (!user.name || user.name.trim() === "") missingFields.push("name");
    if (!user.mobile || user.mobile.trim() === "") missingFields.push("mobile");
    if (!user.college || user.college.trim() === "") missingFields.push("college");
    if (missingFields.length > 0) {
      throw createError.badRequest(
        `Incomplete profile. Please complete the following required fields before registering: ${missingFields.join(", ")}`,
        { missingFields }
      );
    }
    const [targetEvent] = await db.select().from(events).where(eq10(events.id, eventID)).limit(1);
    if (!targetEvent) {
      throw createError.notFound(`Event with ID '${eventID}' not found.`);
    }
    if (targetEvent.status !== "ACTIVE") {
      throw createError.badRequest(
        `Registration unavailable. Event status is ${targetEvent.status || "INACTIVE"}. Only ACTIVE events accept registrations.`
      );
    }
    const now = /* @__PURE__ */ new Date();
    if (targetEvent.endDate && new Date(targetEvent.endDate) < now) {
      throw createError.badRequest("Registration closed. The event has already concluded.");
    }
    if (user.college) {
      const [institute] = await db.select().from(institutes).where(or5(eq10(institutes.id, user.college), eq10(institutes.name, user.college))).limit(1);
      if (institute && institute.collegeStatus === "BLACKLISTED") {
        throw createError.forbidden(
          `Registration blocked: Institution '${institute.name}' is blacklisted from participation.`
        );
      }
    }
    let festRecord = null;
    let requiresFee = false;
    let hasValidPayment = Boolean(user.hasPaid);
    if (user.festID) {
      const [foundFest] = await db.select().from(fests).where(eq10(fests.id, user.festID)).limit(1);
      if (foundFest) {
        festRecord = foundFest;
        if (foundFest.collegeStatus === "BLACKLISTED") {
          throw createError.forbidden(
            `Participation not permitted for fest '${foundFest.name}' due to college restriction.`
          );
        }
        if (foundFest.registrationFee && foundFest.registrationFee > 0) {
          requiresFee = true;
        }
      }
    }
    if (requiresFee && !hasValidPayment) {
      const verifiedTx = await db.select().from(transactions).where(
        and8(
          eq10(transactions.userID, user.id),
          eq10(transactions.isVerified, true),
          inArray2(transactions.type, ["REGISTRATION", "EVENT"])
        )
      ).limit(1);
      if (verifiedTx.length > 0) {
        hasValidPayment = true;
      } else if (transactionID) {
        const [specificTx] = await db.select().from(transactions).where(
          and8(
            eq10(transactions.id, transactionID),
            eq10(transactions.userID, user.id)
          )
        ).limit(1);
        if (specificTx && specificTx.isVerified) {
          hasValidPayment = true;
        }
      }
    }
    if (teamID) {
      const [team] = await db.select().from(teams).where(eq10(teams.id, teamID)).limit(1);
      if (!team) {
        throw createError.notFound(`Team with ID '${teamID}' not found.`);
      }
      if (team.eventID !== eventID) {
        throw createError.badRequest(
          `Team '${team.name}' is registered for a different event (${team.eventID}), not '${eventID}'.`
        );
      }
      const isLead = team.teamLead === user.id;
      const isMember = Array.isArray(team.members) && team.members.includes(user.id);
      if (!isLead && !isMember) {
        throw createError.forbidden(
          `You are not a member of team '${team.name}'. Join the team before linking it to your registration.`
        );
      }
    }
    const [{ count: regCount }] = await db.select({ count: count7() }).from(eventRegistrations).where(
      and8(
        eq10(eventRegistrations.eventID, eventID),
        or5(
          eq10(eventRegistrations.status, "CONFIRMED"),
          eq10(eventRegistrations.status, "PENDING_PAYMENT")
        )
      )
    );
    const eventMeta = targetEvent.prizeMoney || {};
    const maxCapacity = eventMeta.maxCapacity || 500;
    if (Number(regCount) >= maxCapacity) {
      throw createError.badRequest(
        `Registration limit reached. This event has reached maximum capacity of ${maxCapacity} participants.`
      );
    }
    const [existingRegistration] = await db.select().from(eventRegistrations).where(
      and8(
        eq10(eventRegistrations.eventID, eventID),
        eq10(eventRegistrations.userID, user.id)
      )
    ).limit(1);
    const targetStatus = requiresFee && !hasValidPayment ? "PENDING_PAYMENT" : "CONFIRMED";
    if (existingRegistration) {
      if (existingRegistration.status === "CONFIRMED" || existingRegistration.status === "PENDING_PAYMENT") {
        return {
          registration: existingRegistration,
          isDuplicate: true,
          message: "You are already registered for this event."
        };
      }
      return await db.transaction(async (tx) => {
        const [updated] = await tx.update(eventRegistrations).set({
          status: targetStatus,
          teamID: teamID || existingRegistration.teamID,
          cancellationReason: null,
          updatedAt: /* @__PURE__ */ new Date()
        }).where(eq10(eventRegistrations.id, existingRegistration.id)).returning();
        return {
          registration: updated,
          isReactivated: true,
          message: "Registration reactivated successfully."
        };
      });
    }
    const registrationId = crypto10.randomUUID();
    const created = await db.transaction(async (tx) => {
      const [newRegistration] = await tx.insert(eventRegistrations).values({
        id: registrationId,
        eventID,
        userID: user.id,
        teamID: teamID || null,
        status: targetStatus,
        createdAt: /* @__PURE__ */ new Date(),
        updatedAt: /* @__PURE__ */ new Date()
      }).returning();
      return {
        registration: newRegistration,
        isNew: true,
        message: targetStatus === "PENDING_PAYMENT" ? "Registration created in PENDING_PAYMENT status. Please submit payment or evidence to confirm." : "Registration confirmed successfully."
      };
    });
    await notificationService.notifySafely({
      userID: user.id,
      title: targetStatus === "PENDING_PAYMENT" ? "Registration Pending Payment" : "Registration Confirmed",
      message: targetStatus === "PENDING_PAYMENT" ? `Your registration for ${targetEvent.name} is pending payment verification.` : `You are confirmed for ${targetEvent.name}.`,
      type: "REGISTRATION",
      link: `/events/${eventID}`
    });
    return created;
  }
  /**
   * List registrations for a participant with pagination and filters
   */
  async getUserRegistrations(userId, filter = {}) {
    const page = filter.page || 1;
    const limit = filter.limit || 10;
    const offset = (page - 1) * limit;
    const conditions = [eq10(eventRegistrations.userID, userId)];
    if (filter.status) {
      conditions.push(eq10(eventRegistrations.status, filter.status));
    }
    if (filter.eventID) {
      conditions.push(eq10(eventRegistrations.eventID, filter.eventID));
    }
    const combinedCondition = and8(...conditions);
    const [{ total }] = await db.select({ total: count7() }).from(eventRegistrations).where(combinedCondition);
    const registrations = await db.select({
      id: eventRegistrations.id,
      eventID: eventRegistrations.eventID,
      userID: eventRegistrations.userID,
      teamID: eventRegistrations.teamID,
      status: eventRegistrations.status,
      cancellationReason: eventRegistrations.cancellationReason,
      createdAt: eventRegistrations.createdAt,
      updatedAt: eventRegistrations.updatedAt,
      eventName: events.name,
      eventDescription: events.description,
      eventPoster: events.poster,
      startDate: events.startDate,
      endDate: events.endDate,
      location: events.location
    }).from(eventRegistrations).leftJoin(events, eq10(eventRegistrations.eventID, events.id)).where(combinedCondition).limit(limit).offset(offset);
    return {
      items: registrations,
      total: Number(total),
      page,
      limit
    };
  }
  /**
   * Retrieve registration details by ID
   */
  async getRegistrationById(registrationId, userId) {
    const [registration] = await db.select({
      id: eventRegistrations.id,
      eventID: eventRegistrations.eventID,
      userID: eventRegistrations.userID,
      teamID: eventRegistrations.teamID,
      status: eventRegistrations.status,
      cancellationReason: eventRegistrations.cancellationReason,
      createdAt: eventRegistrations.createdAt,
      updatedAt: eventRegistrations.updatedAt,
      event: {
        id: events.id,
        name: events.name,
        subHeading: events.subHeading,
        type: events.type,
        poster: events.poster,
        startDate: events.startDate,
        endDate: events.endDate,
        location: events.location,
        status: events.status
      },
      team: {
        id: teams.id,
        name: teams.name,
        teamLead: teams.teamLead,
        members: teams.members
      }
    }).from(eventRegistrations).leftJoin(events, eq10(eventRegistrations.eventID, events.id)).leftJoin(teams, eq10(eventRegistrations.teamID, teams.id)).where(eq10(eventRegistrations.id, registrationId)).limit(1);
    if (!registration) {
      throw createError.notFound(`Registration with ID '${registrationId}' not found.`);
    }
    if (userId && registration.userID !== userId) {
      throw createError.forbidden("You do not have permission to view this registration.");
    }
    return registration;
  }
  /**
   * Cancel a registration where policy allows
   */
  async cancelRegistration(registrationId, userId, reason) {
    const [registration] = await db.select().from(eventRegistrations).where(eq10(eventRegistrations.id, registrationId)).limit(1);
    if (!registration) {
      throw createError.notFound(`Registration with ID '${registrationId}' not found.`);
    }
    if (registration.userID !== userId) {
      throw createError.forbidden("You can only cancel your own registrations.");
    }
    if (registration.status === "CANCELLED") {
      throw createError.badRequest("This registration is already cancelled.");
    }
    const [event] = await db.select().from(events).where(eq10(events.id, registration.eventID)).limit(1);
    if (event && event.startDate && new Date(event.startDate) <= /* @__PURE__ */ new Date()) {
      throw createError.badRequest(
        "Cannot cancel registration: The event has already commenced or concluded."
      );
    }
    return await db.transaction(async (tx) => {
      const [cancelled] = await tx.update(eventRegistrations).set({
        status: "CANCELLED",
        cancellationReason: reason || "Cancelled by participant",
        updatedAt: /* @__PURE__ */ new Date()
      }).where(eq10(eventRegistrations.id, registrationId)).returning();
      if (registration.teamID) {
        const [team] = await tx.select().from(teams).where(eq10(teams.id, registration.teamID)).limit(1);
        if (team) {
          if (team.teamLead === userId) {
          } else if (Array.isArray(team.members)) {
            const updatedMembers = team.members.filter((m) => m !== userId);
            await tx.update(teams).set({
              members: updatedMembers,
              updatedAt: /* @__PURE__ */ new Date()
            }).where(eq10(teams.id, team.id));
          }
        }
      }
      return {
        registration: cancelled,
        message: "Registration cancelled successfully."
      };
    });
  }
};
var registrationService = new RegistrationService();

// src/controllers/registration.controller.ts
var registrationController = {
  /**
   * POST /registrations
   * Create a registration for an event (with optional team or payment reference)
   */
  createRegistration: async (c) => {
    const user = c.get("user");
    const body = await c.req.json();
    const result = await registrationService.createRegistration(user, body);
    if ("isDuplicate" in result && result.isDuplicate) {
      return sendSuccess(c, result, result.message, 200);
    }
    return sendCreated(c, result, result.message);
  },
  /**
   * GET /registrations
   * List current participant's registrations with pagination and filters
   */
  getMyRegistrations: async (c) => {
    const user = c.get("user");
    const query = c.req.query();
    const page = query.page ? parseInt(query.page, 10) : 1;
    const limit = query.limit ? parseInt(query.limit, 10) : 10;
    const status = query.status;
    const eventID = query.eventID;
    const result = await registrationService.getUserRegistrations(user.id, {
      page,
      limit,
      status,
      eventID
    });
    return sendPaginated(
      c,
      result.items,
      result.page,
      result.limit,
      result.total,
      "Registrations retrieved successfully"
    );
  },
  /**
   * GET /registrations/:id
   * Retrieve registration details by ID
   */
  getRegistrationById: async (c) => {
    const user = c.get("user");
    const { id } = c.req.param();
    const registration = await registrationService.getRegistrationById(id, user.id);
    return sendSuccess(c, registration, "Registration retrieved successfully");
  },
  /**
   * POST /registrations/:id/cancel
   * Cancel an existing registration
   */
  cancelRegistration: async (c) => {
    const user = c.get("user");
    const { id } = c.req.param();
    const body = await c.req.json().catch(() => ({}));
    const result = await registrationService.cancelRegistration(id, user.id, body.reason);
    return sendSuccess(c, result, result.message);
  }
};

// src/services/team.service.ts
import crypto11 from "crypto";
import { and as and9, eq as eq11, inArray as inArray3, or as or6, sql as sql2 } from "drizzle-orm";
var TeamService = class {
  DEFAULT_MAX_TEAM_SIZE = 5;
  /**
   * Helper to verify if user is already in a team for this event
   */
  async checkUserAlreadyInTeam(userId, eventId) {
    const existingTeams = await db.select().from(teams).where(
      and9(
        eq11(teams.eventID, eventId),
        or6(
          eq11(teams.teamLead, userId),
          sql2`${userId} = ANY(${teams.members})`
        )
      )
    ).limit(1);
    return existingTeams.length > 0 ? existingTeams[0] : null;
  }
  /**
   * Create a new team for an event
   */
  async createTeam(user, input) {
    const { name, eventID } = input;
    const [targetEvent] = await db.select().from(events).where(eq11(events.id, eventID)).limit(1);
    if (!targetEvent) {
      throw createError.notFound(`Event with ID '${eventID}' not found.`);
    }
    if (targetEvent.status !== "ACTIVE") {
      throw createError.badRequest("Cannot create a team: The event is not active.");
    }
    const existingTeam = await this.checkUserAlreadyInTeam(user.id, eventID);
    if (existingTeam) {
      throw createError.conflict(
        `You are already a member or leader of team '${existingTeam.name}' for this event.`
      );
    }
    const teamId = crypto11.randomUUID();
    const clubID = targetEvent.clubId || "default_club";
    const festID = user.festID || "default_fest";
    return await db.transaction(async (tx) => {
      const [newTeam] = await tx.insert(teams).values({
        id: teamId,
        name: name.trim(),
        members: [],
        festID,
        clubID,
        eventID,
        teamLead: user.id,
        createdAt: /* @__PURE__ */ new Date(),
        updatedAt: /* @__PURE__ */ new Date()
      }).returning();
      const [existingReg] = await tx.select().from(eventRegistrations).where(
        and9(
          eq11(eventRegistrations.eventID, eventID),
          eq11(eventRegistrations.userID, user.id)
        )
      ).limit(1);
      if (existingReg) {
        await tx.update(eventRegistrations).set({
          teamID: teamId,
          status: "CONFIRMED",
          updatedAt: /* @__PURE__ */ new Date()
        }).where(eq11(eventRegistrations.id, existingReg.id));
      } else {
        await tx.insert(eventRegistrations).values({
          id: crypto11.randomUUID(),
          eventID,
          userID: user.id,
          teamID: teamId,
          status: "CONFIRMED",
          createdAt: /* @__PURE__ */ new Date(),
          updatedAt: /* @__PURE__ */ new Date()
        });
      }
      return {
        team: newTeam,
        message: `Team '${newTeam.name}' created successfully.`
      };
    });
  }
  /**
   * Get team details with lead and member user profiles
   */
  async getTeamById(teamId) {
    const [team] = await db.select().from(teams).where(eq11(teams.id, teamId)).limit(1);
    if (!team) {
      throw createError.notFound(`Team with ID '${teamId}' not found.`);
    }
    let teamLeadUser = null;
    if (team.teamLead) {
      const [lead] = await db.select({
        id: users.id,
        name: users.name,
        email: users.email,
        college: users.college,
        photo: users.photo
      }).from(users).where(eq11(users.id, team.teamLead)).limit(1);
      teamLeadUser = lead || null;
    }
    let memberUsers = [];
    if (Array.isArray(team.members) && team.members.length > 0) {
      memberUsers = await db.select({
        id: users.id,
        name: users.name,
        email: users.email,
        college: users.college,
        photo: users.photo
      }).from(users).where(inArray3(users.id, team.members));
    }
    const [event] = await db.select({
      id: events.id,
      name: events.name,
      type: events.type,
      poster: events.poster,
      startDate: events.startDate,
      endDate: events.endDate,
      status: events.status
    }).from(events).where(eq11(events.id, team.eventID)).limit(1);
    return {
      ...team,
      teamLeadUser,
      memberUsers,
      totalMembers: (team.members?.length || 0) + (team.teamLead ? 1 : 0),
      event: event || null
    };
  }
  /**
   * List all teams for a user (as lead or member)
   */
  async getUserTeams(userId) {
    const userTeams = await db.select().from(teams).where(
      or6(
        eq11(teams.teamLead, userId),
        sql2`${userId} = ANY(${teams.members})`
      )
    );
    return userTeams.map((team) => ({
      ...team,
      isLead: team.teamLead === userId,
      memberCount: (team.members?.length || 0) + (team.teamLead ? 1 : 0)
    }));
  }
  /**
   * List teams for a specific event
   */
  async getTeamsByEvent(eventId) {
    return await db.select().from(teams).where(eq11(teams.eventID, eventId));
  }
  /**
   * Team Lead invites a participant to join the team
   */
  async inviteMember(teamId, leadUser, targetUserId, message) {
    const [team] = await db.select().from(teams).where(eq11(teams.id, teamId)).limit(1);
    if (!team) {
      throw createError.notFound(`Team with ID '${teamId}' not found.`);
    }
    if (team.teamLead !== leadUser.id) {
      throw createError.forbidden("Only the team lead can invite new members.");
    }
    if (targetUserId === team.teamLead || team.members && team.members.includes(targetUserId)) {
      throw createError.badRequest("This user is already part of the team.");
    }
    const [targetUser] = await db.select().from(users).where(eq11(users.id, targetUserId)).limit(1);
    if (!targetUser) {
      throw createError.notFound(`Target user with ID '${targetUserId}' not found.`);
    }
    const targetExistingTeam = await this.checkUserAlreadyInTeam(targetUserId, team.eventID);
    if (targetExistingTeam) {
      throw createError.conflict(
        `User '${targetUser.name || targetUserId}' is already part of another team ('${targetExistingTeam.name}') for this event.`
      );
    }
    const currentSize = (team.members?.length || 0) + 1;
    if (currentSize >= this.DEFAULT_MAX_TEAM_SIZE) {
      throw createError.badRequest(
        `Team has reached maximum capacity of ${this.DEFAULT_MAX_TEAM_SIZE} members.`
      );
    }
    const [existingInvite] = await db.select().from(teamInvitations).where(
      and9(
        eq11(teamInvitations.teamID, teamId),
        eq11(teamInvitations.userID, targetUserId),
        eq11(teamInvitations.status, "PENDING")
      )
    ).limit(1);
    if (existingInvite) {
      throw createError.conflict("A pending invitation has already been sent to this user.");
    }
    const invitationId = crypto11.randomUUID();
    const [invitation] = await db.insert(teamInvitations).values({
      id: invitationId,
      teamID: teamId,
      userID: targetUserId,
      invitedBy: leadUser.id,
      type: "INVITATION",
      status: "PENDING",
      message: message || `Invitation from ${leadUser.name || "Team Lead"} to join ${team.name}`,
      createdAt: /* @__PURE__ */ new Date(),
      updatedAt: /* @__PURE__ */ new Date()
    }).returning();
    await notificationService.notifySafely({
      userID: targetUserId,
      title: "Team Invitation Received",
      message: `${leadUser.name || "A team lead"} invited you to join team "${team.name}".`,
      type: "TEAM_INVITE",
      link: "/dashboard"
    });
    return {
      invitation,
      message: `Invitation sent to ${targetUser.name || targetUser.email}.`
    };
  }
  /**
   * Participant sends a join-request to a team
   */
  async requestToJoinTeam(teamId, user, message) {
    const [team] = await db.select().from(teams).where(eq11(teams.id, teamId)).limit(1);
    if (!team) {
      throw createError.notFound(`Team with ID '${teamId}' not found.`);
    }
    if (team.teamLead === user.id || team.members && team.members.includes(user.id)) {
      throw createError.badRequest("You are already part of this team.");
    }
    const existingTeam = await this.checkUserAlreadyInTeam(user.id, team.eventID);
    if (existingTeam) {
      throw createError.conflict(
        `You are already a member of team '${existingTeam.name}' for this event.`
      );
    }
    const currentSize = (team.members?.length || 0) + 1;
    if (currentSize >= this.DEFAULT_MAX_TEAM_SIZE) {
      throw createError.badRequest(`This team has reached maximum capacity.`);
    }
    const [existingRequest] = await db.select().from(teamInvitations).where(
      and9(
        eq11(teamInvitations.teamID, teamId),
        eq11(teamInvitations.userID, user.id),
        eq11(teamInvitations.status, "PENDING")
      )
    ).limit(1);
    if (existingRequest) {
      throw createError.conflict("You have already sent a pending request to this team.");
    }
    const requestId = crypto11.randomUUID();
    const [joinRequest] = await db.insert(teamInvitations).values({
      id: requestId,
      teamID: teamId,
      userID: user.id,
      invitedBy: user.id,
      type: "JOIN_REQUEST",
      status: "PENDING",
      message: message || `${user.name || user.email} requested to join the team`,
      createdAt: /* @__PURE__ */ new Date(),
      updatedAt: /* @__PURE__ */ new Date()
    }).returning();
    return {
      joinRequest,
      message: `Join request submitted to team '${team.name}'.`
    };
  }
  /**
   * Respond to a team invitation (Called by invited participant)
   */
  async respondToInvitation(invitationId, user, action) {
    const [invitation] = await db.select().from(teamInvitations).where(eq11(teamInvitations.id, invitationId)).limit(1);
    if (!invitation) {
      throw createError.notFound(`Invitation with ID '${invitationId}' not found.`);
    }
    if (invitation.userID !== user.id) {
      throw createError.forbidden("You can only respond to invitations sent directly to you.");
    }
    if (invitation.type !== "INVITATION") {
      throw createError.badRequest("This record is a join request, not an invitation.");
    }
    if (invitation.status !== "PENDING") {
      throw createError.badRequest(`Invitation has already been ${invitation.status.toLowerCase()}.`);
    }
    if (action === "REJECT") {
      const [updated] = await db.update(teamInvitations).set({ status: "REJECTED", updatedAt: /* @__PURE__ */ new Date() }).where(eq11(teamInvitations.id, invitationId)).returning();
      return { invitation: updated, message: "Invitation declined." };
    }
    return await db.transaction(async (tx) => {
      const [team] = await tx.select().from(teams).where(eq11(teams.id, invitation.teamID)).limit(1);
      if (!team) {
        throw createError.notFound("The team no longer exists.");
      }
      const currentMembers = Array.isArray(team.members) ? team.members : [];
      if (currentMembers.length + 1 >= this.DEFAULT_MAX_TEAM_SIZE) {
        throw createError.badRequest("The team has reached its maximum member limit.");
      }
      const existingTeam = await this.checkUserAlreadyInTeam(user.id, team.eventID);
      if (existingTeam && existingTeam.id !== team.id) {
        throw createError.conflict(
          `You are already in team '${existingTeam.name}' for this event. Leave that team first.`
        );
      }
      const updatedMembers = [...currentMembers, user.id];
      await tx.update(teams).set({ members: updatedMembers, updatedAt: /* @__PURE__ */ new Date() }).where(eq11(teams.id, team.id));
      const [acceptedInvite] = await tx.update(teamInvitations).set({ status: "ACCEPTED", updatedAt: /* @__PURE__ */ new Date() }).where(eq11(teamInvitations.id, invitationId)).returning();
      const [existingReg] = await tx.select().from(eventRegistrations).where(
        and9(
          eq11(eventRegistrations.eventID, team.eventID),
          eq11(eventRegistrations.userID, user.id)
        )
      ).limit(1);
      if (existingReg) {
        await tx.update(eventRegistrations).set({
          teamID: team.id,
          status: "CONFIRMED",
          updatedAt: /* @__PURE__ */ new Date()
        }).where(eq11(eventRegistrations.id, existingReg.id));
      } else {
        await tx.insert(eventRegistrations).values({
          id: crypto11.randomUUID(),
          eventID: team.eventID,
          userID: user.id,
          teamID: team.id,
          status: "CONFIRMED",
          createdAt: /* @__PURE__ */ new Date(),
          updatedAt: /* @__PURE__ */ new Date()
        });
      }
      return {
        invitation: acceptedInvite,
        message: `You have successfully joined team '${team.name}'.`
      };
    });
  }
  /**
   * Respond to a join request (Called by team lead)
   */
  async respondToJoinRequest(requestId, leadUser, action) {
    const [joinRequest] = await db.select().from(teamInvitations).where(eq11(teamInvitations.id, requestId)).limit(1);
    if (!joinRequest) {
      throw createError.notFound(`Join request with ID '${requestId}' not found.`);
    }
    if (joinRequest.type !== "JOIN_REQUEST") {
      throw createError.badRequest("This record is an invitation, not a join request.");
    }
    if (joinRequest.status !== "PENDING") {
      throw createError.badRequest(`Join request has already been ${joinRequest.status.toLowerCase()}.`);
    }
    const [team] = await db.select().from(teams).where(eq11(teams.id, joinRequest.teamID)).limit(1);
    if (!team) {
      throw createError.notFound("The team no longer exists.");
    }
    if (team.teamLead !== leadUser.id) {
      throw createError.forbidden("Only the team lead can accept or reject join requests.");
    }
    if (action === "REJECT") {
      const [updated] = await db.update(teamInvitations).set({ status: "REJECTED", updatedAt: /* @__PURE__ */ new Date() }).where(eq11(teamInvitations.id, requestId)).returning();
      return { joinRequest: updated, message: "Join request rejected." };
    }
    return await db.transaction(async (tx) => {
      const currentMembers = Array.isArray(team.members) ? team.members : [];
      if (currentMembers.length + 1 >= this.DEFAULT_MAX_TEAM_SIZE) {
        throw createError.badRequest("The team has reached maximum capacity.");
      }
      const existingTeam = await this.checkUserAlreadyInTeam(joinRequest.userID, team.eventID);
      if (existingTeam && existingTeam.id !== team.id) {
        throw createError.conflict("User is already in another team for this event.");
      }
      const updatedMembers = [...currentMembers, joinRequest.userID];
      await tx.update(teams).set({ members: updatedMembers, updatedAt: /* @__PURE__ */ new Date() }).where(eq11(teams.id, team.id));
      const [acceptedRequest] = await tx.update(teamInvitations).set({ status: "ACCEPTED", updatedAt: /* @__PURE__ */ new Date() }).where(eq11(teamInvitations.id, requestId)).returning();
      const [existingReg] = await tx.select().from(eventRegistrations).where(
        and9(
          eq11(eventRegistrations.eventID, team.eventID),
          eq11(eventRegistrations.userID, joinRequest.userID)
        )
      ).limit(1);
      if (existingReg) {
        await tx.update(eventRegistrations).set({
          teamID: team.id,
          status: "CONFIRMED",
          updatedAt: /* @__PURE__ */ new Date()
        }).where(eq11(eventRegistrations.id, existingReg.id));
      } else {
        await tx.insert(eventRegistrations).values({
          id: crypto11.randomUUID(),
          eventID: team.eventID,
          userID: joinRequest.userID,
          teamID: team.id,
          status: "CONFIRMED",
          createdAt: /* @__PURE__ */ new Date(),
          updatedAt: /* @__PURE__ */ new Date()
        });
      }
      return {
        joinRequest: acceptedRequest,
        message: "Join request accepted and member added to team."
      };
    });
  }
  /**
   * Team Lead removes a member from the team
   */
  async removeMember(teamId, leadUser, memberIdToRemove) {
    const [team] = await db.select().from(teams).where(eq11(teams.id, teamId)).limit(1);
    if (!team) {
      throw createError.notFound(`Team with ID '${teamId}' not found.`);
    }
    if (team.teamLead !== leadUser.id) {
      throw createError.forbidden("Only the team lead can remove members from the team.");
    }
    if (team.teamLead === memberIdToRemove) {
      throw createError.badRequest(
        "Team lead cannot be removed as a member. Transfer leadership or disband the team."
      );
    }
    const members = Array.isArray(team.members) ? team.members : [];
    if (!members.includes(memberIdToRemove)) {
      throw createError.notFound("The specified user is not a member of this team.");
    }
    return await db.transaction(async (tx) => {
      const updatedMembers = members.filter((m) => m !== memberIdToRemove);
      const [updatedTeam] = await tx.update(teams).set({ members: updatedMembers, updatedAt: /* @__PURE__ */ new Date() }).where(eq11(teams.id, teamId)).returning();
      await tx.update(eventRegistrations).set({ teamID: null, updatedAt: /* @__PURE__ */ new Date() }).where(
        and9(
          eq11(eventRegistrations.eventID, team.eventID),
          eq11(eventRegistrations.userID, memberIdToRemove)
        )
      );
      return {
        team: updatedTeam,
        message: "Member removed from team successfully."
      };
    });
  }
  /**
   * Member voluntarily leaves the team
   */
  async leaveTeam(teamId, user) {
    const [team] = await db.select().from(teams).where(eq11(teams.id, teamId)).limit(1);
    if (!team) {
      throw createError.notFound(`Team with ID '${teamId}' not found.`);
    }
    if (team.teamLead === user.id) {
      throw createError.badRequest(
        "Team lead cannot leave the team. Transfer leadership first or disband the team."
      );
    }
    const members = Array.isArray(team.members) ? team.members : [];
    if (!members.includes(user.id)) {
      throw createError.badRequest("You are not a member of this team.");
    }
    return await db.transaction(async (tx) => {
      const updatedMembers = members.filter((m) => m !== user.id);
      const [updatedTeam] = await tx.update(teams).set({ members: updatedMembers, updatedAt: /* @__PURE__ */ new Date() }).where(eq11(teams.id, teamId)).returning();
      await tx.update(eventRegistrations).set({ teamID: null, updatedAt: /* @__PURE__ */ new Date() }).where(
        and9(
          eq11(eventRegistrations.eventID, team.eventID),
          eq11(eventRegistrations.userID, user.id)
        )
      );
      return {
        team: updatedTeam,
        message: `You have left team '${team.name}'.`
      };
    });
  }
  /**
   * Team Lead transfers leadership to an existing member
   */
  async transferLeadership(teamId, currentLead, newLeadId) {
    const [team] = await db.select().from(teams).where(eq11(teams.id, teamId)).limit(1);
    if (!team) {
      throw createError.notFound(`Team with ID '${teamId}' not found.`);
    }
    if (team.teamLead !== currentLead.id) {
      throw createError.forbidden("Only the current team lead can transfer leadership.");
    }
    if (team.teamLead === newLeadId) {
      throw createError.badRequest("User is already the team lead.");
    }
    const members = Array.isArray(team.members) ? team.members : [];
    if (!members.includes(newLeadId)) {
      throw createError.badRequest("New lead must already be an existing member of the team.");
    }
    return await db.transaction(async (tx) => {
      const updatedMembers = members.filter((m) => m !== newLeadId);
      updatedMembers.push(currentLead.id);
      const [updatedTeam] = await tx.update(teams).set({
        teamLead: newLeadId,
        members: updatedMembers,
        updatedAt: /* @__PURE__ */ new Date()
      }).where(eq11(teams.id, teamId)).returning();
      return {
        team: updatedTeam,
        message: "Team leadership transferred successfully."
      };
    });
  }
  /**
   * Update team name
   */
  async updateTeam(teamId, leadUser, name) {
    const [team] = await db.select().from(teams).where(eq11(teams.id, teamId)).limit(1);
    if (!team) {
      throw createError.notFound(`Team with ID '${teamId}' not found.`);
    }
    if (team.teamLead !== leadUser.id) {
      throw createError.forbidden("Only the team lead can edit the team details.");
    }
    const [updatedTeam] = await db.update(teams).set({ name: name.trim(), updatedAt: /* @__PURE__ */ new Date() }).where(eq11(teams.id, teamId)).returning();
    return {
      team: updatedTeam,
      message: "Team name updated successfully."
    };
  }
  /**
   * Disband and delete team
   */
  async disbandTeam(teamId, leadUser) {
    const [team] = await db.select().from(teams).where(eq11(teams.id, teamId)).limit(1);
    if (!team) {
      throw createError.notFound(`Team with ID '${teamId}' not found.`);
    }
    if (team.teamLead !== leadUser.id) {
      throw createError.forbidden("Only the team lead can disband the team.");
    }
    return await db.transaction(async (tx) => {
      await tx.update(eventRegistrations).set({ teamID: null, updatedAt: /* @__PURE__ */ new Date() }).where(eq11(eventRegistrations.teamID, teamId));
      await tx.update(teamInvitations).set({ status: "CANCELLED", updatedAt: /* @__PURE__ */ new Date() }).where(eq11(teamInvitations.teamID, teamId));
      await tx.delete(teams).where(eq11(teams.id, teamId));
      return {
        message: `Team '${team.name}' has been disbanded.`
      };
    });
  }
  /**
   * List user's pending invitations and join requests
   */
  async getUserInvitations(userId) {
    const invitations = await db.select({
      id: teamInvitations.id,
      teamID: teamInvitations.teamID,
      userID: teamInvitations.userID,
      invitedBy: teamInvitations.invitedBy,
      type: teamInvitations.type,
      status: teamInvitations.status,
      message: teamInvitations.message,
      createdAt: teamInvitations.createdAt,
      teamName: teams.name,
      teamEventId: teams.eventID
    }).from(teamInvitations).leftJoin(teams, eq11(teamInvitations.teamID, teams.id)).where(
      and9(
        eq11(teamInvitations.userID, userId),
        eq11(teamInvitations.status, "PENDING")
      )
    );
    return invitations;
  }
};
var teamService = new TeamService();

// src/controllers/team.controller.ts
var teamController = {
  /**
   * POST /teams
   * Create a new team for an event
   */
  createTeam: async (c) => {
    const user = c.get("user");
    const body = await c.req.json();
    const result = await teamService.createTeam(user, body);
    return sendCreated(c, result, result.message);
  },
  /**
   * GET /teams/me
   * List all teams the current user belongs to (as lead or member)
   */
  getMyTeams: async (c) => {
    const user = c.get("user");
    const teams2 = await teamService.getUserTeams(user.id);
    return sendSuccess(c, teams2, "User teams retrieved successfully");
  },
  /**
   * GET /teams/invitations/me
   * List pending invitations and join requests for current user
   */
  getMyInvitations: async (c) => {
    const user = c.get("user");
    const invitations = await teamService.getUserInvitations(user.id);
    return sendSuccess(c, invitations, "Invitations retrieved successfully");
  },
  /**
   * GET /teams/:id
   * Get team details with lead and member information
   */
  getTeamById: async (c) => {
    const { id } = c.req.param();
    const team = await teamService.getTeamById(id);
    return sendSuccess(c, team, "Team details retrieved successfully");
  },
  /**
   * GET /teams/event/:eventId
   * List all teams registered for an event
   */
  getTeamsByEvent: async (c) => {
    const { eventId } = c.req.param();
    const teams2 = await teamService.getTeamsByEvent(eventId);
    return sendSuccess(c, teams2, "Event teams retrieved successfully");
  },
  /**
   * PUT /teams/:id
   * Update team name
   */
  updateTeam: async (c) => {
    const user = c.get("user");
    const { id } = c.req.param();
    const body = await c.req.json();
    const result = await teamService.updateTeam(id, user, body.name);
    return sendSuccess(c, result, result.message);
  },
  /**
   * POST /teams/:id/invite
   * Team lead invites a participant
   */
  inviteMember: async (c) => {
    const user = c.get("user");
    const { id } = c.req.param();
    const body = await c.req.json();
    const result = await teamService.inviteMember(id, user, body.userID, body.message);
    return sendCreated(c, result, result.message);
  },
  /**
   * POST /teams/:id/join
   * Participant sends a join-request
   */
  requestToJoin: async (c) => {
    const user = c.get("user");
    const { id } = c.req.param();
    const body = await c.req.json().catch(() => ({}));
    const result = await teamService.requestToJoinTeam(id, user, body.message);
    return sendCreated(c, result, result.message);
  },
  /**
   * POST /teams/invitations/:id/respond
   * Participant accepts or declines team invitation
   */
  respondToInvitation: async (c) => {
    const user = c.get("user");
    const { id } = c.req.param();
    const body = await c.req.json();
    const result = await teamService.respondToInvitation(id, user, body.action);
    return sendSuccess(c, result, result.message);
  },
  /**
   * POST /teams/join-requests/:id/respond
   * Team lead accepts or declines a participant's join request
   */
  respondToJoinRequest: async (c) => {
    const user = c.get("user");
    const { id } = c.req.param();
    const body = await c.req.json();
    const result = await teamService.respondToJoinRequest(id, user, body.action);
    return sendSuccess(c, result, result.message);
  },
  /**
   * DELETE /teams/:id/members/:userId
   * Team lead removes a member
   */
  removeMember: async (c) => {
    const user = c.get("user");
    const { id, userId } = c.req.param();
    const result = await teamService.removeMember(id, user, userId);
    return sendSuccess(c, result, result.message);
  },
  /**
   * POST /teams/:id/leave
   * Member voluntarily leaves team
   */
  leaveTeam: async (c) => {
    const user = c.get("user");
    const { id } = c.req.param();
    const result = await teamService.leaveTeam(id, user);
    return sendSuccess(c, result, result.message);
  },
  /**
   * POST /teams/:id/transfer-lead
   * Team lead transfers leadership to an existing member
   */
  transferLeadership: async (c) => {
    const user = c.get("user");
    const { id } = c.req.param();
    const body = await c.req.json();
    const result = await teamService.transferLeadership(id, user, body.newLeadId);
    return sendSuccess(c, result, result.message);
  },
  /**
   * DELETE /teams/:id
   * Team lead disbands the team
   */
  disbandTeam: async (c) => {
    const user = c.get("user");
    const { id } = c.req.param();
    const result = await teamService.disbandTeam(id, user);
    return sendSuccess(c, result, result.message);
  }
};

// src/controllers/participant.controller.ts
var participantController = {
  /**
   * GET /participant/status
   * Consolidated overview of participant's registrations, team memberships, and transaction statuses
   */
  getStatus: async (c) => {
    const user = c.get("user");
    const [registrationsResult, teams2, transactions2] = await Promise.all([
      registrationService.getUserRegistrations(user.id, { limit: 50 }),
      teamService.getUserTeams(user.id),
      transactionService.getUserTransactions(user.id)
    ]);
    return sendSuccess(
      c,
      {
        user: {
          id: user.id,
          name: user.name,
          email: user.email,
          mobile: user.mobile,
          college: user.college,
          hasPaid: user.hasPaid
        },
        registrations: registrationsResult.items,
        teams: teams2,
        transactions: transactions2,
        summary: {
          totalRegistrations: registrationsResult.total,
          activeTeamsCount: teams2.length,
          totalTransactions: transactions2.length,
          hasVerifiedPayment: transactions2.some((t) => t.isVerified)
        }
      },
      "Participant status retrieved successfully"
    );
  }
};

// src/routes/health.ts
var healthRouter = new Hono8();
healthRouter.get("/", asyncHandler(healthController.getHealth));

// src/routes/institutes.ts
import { Hono as Hono9 } from "hono";

// src/services/institute.service.ts
import crypto12 from "crypto";
import { and as and10, asc as asc3, count as count8, eq as eq12, ilike as ilike5 } from "drizzle-orm";
var InstituteService = class {
  async listInstitutes(filter = {}) {
    const page = filter.page ?? 1;
    const limit = filter.limit ?? 50;
    const offset = (page - 1) * limit;
    const conditions = [];
    if (filter.collegeStatus) {
      conditions.push(eq12(institutes.collegeStatus, filter.collegeStatus));
    }
    if (filter.search) {
      conditions.push(ilike5(institutes.name, `%${filter.search}%`));
    }
    const whereClause = conditions.length > 0 ? and10(...conditions) : void 0;
    const [items, totalResult] = await Promise.all([
      db.select().from(institutes).where(whereClause).orderBy(asc3(institutes.name)).limit(limit).offset(offset),
      db.select({ value: count8() }).from(institutes).where(whereClause)
    ]);
    return {
      items,
      total: Number(totalResult[0]?.value ?? 0),
      page,
      limit
    };
  }
  async getInstituteById(id) {
    const rows = await db.select().from(institutes).where(eq12(institutes.id, id)).limit(1);
    if (rows.length === 0) {
      throw createError.notFound("Institute not found");
    }
    return rows[0];
  }
  async createInstitute(input) {
    const id = `inst_${crypto12.randomUUID().slice(0, 8)}`;
    const now = /* @__PURE__ */ new Date();
    const [created] = await db.insert(institutes).values({
      id,
      name: input.name,
      description: input.description,
      address: input.address,
      logo: input.logo ?? null,
      collegeStatus: input.collegeStatus ?? "ALLOWED",
      createdAt: now,
      updatedAt: now
    }).returning();
    return created;
  }
  async updateInstitute(id, input) {
    await this.getInstituteById(id);
    const [updated] = await db.update(institutes).set({
      ...input,
      updatedAt: /* @__PURE__ */ new Date()
    }).where(eq12(institutes.id, id)).returning();
    return updated;
  }
  async deleteInstitute(id) {
    await this.getInstituteById(id);
    await db.delete(institutes).where(eq12(institutes.id, id));
  }
};
var instituteService = new InstituteService();

// src/controllers/institute.controller.ts
var instituteController = {
  list: async (c) => {
    const query = c.get("validatedQuery");
    const result = await instituteService.listInstitutes(query);
    return sendPaginated(
      c,
      result.items,
      result.page,
      result.limit,
      result.total,
      "Institutes retrieved successfully"
    );
  },
  getById: async (c) => {
    const { id } = c.get("validatedParams");
    const institute = await instituteService.getInstituteById(id);
    return sendSuccess(c, institute, "Institute retrieved successfully");
  },
  create: async (c) => {
    const body = c.get("validatedBody");
    const institute = await instituteService.createInstitute(body);
    return sendCreated(c, institute, "Institute created successfully");
  },
  update: async (c) => {
    const { id } = c.get("validatedParams");
    const body = c.get("validatedBody");
    const institute = await instituteService.updateInstitute(id, body);
    return sendSuccess(c, institute, "Institute updated successfully");
  },
  remove: async (c) => {
    const { id } = c.get("validatedParams");
    await instituteService.deleteInstitute(id);
    return sendNoContent(c, "Institute deleted successfully");
  }
};

// src/routes/institutes.ts
var institutesRouter = new Hono9();
institutesRouter.get(
  "/",
  validateRequest(listInstitutesQuerySchema, "query"),
  asyncHandler(instituteController.list)
);
institutesRouter.get(
  "/:id",
  validateRequest(instituteIdParamsSchema, "params"),
  asyncHandler(instituteController.getById)
);
institutesRouter.post(
  "/",
  requireAdmin2,
  validateRequest(createInstituteSchema, "body"),
  asyncHandler(instituteController.create)
);
institutesRouter.put(
  "/:id",
  requireAdmin2,
  validateRequest(instituteIdParamsSchema, "params"),
  validateRequest(updateInstituteSchema, "body"),
  asyncHandler(instituteController.update)
);
institutesRouter.delete(
  "/:id",
  requireAdmin2,
  validateRequest(instituteIdParamsSchema, "params"),
  asyncHandler(instituteController.remove)
);

// src/routes/notifications.ts
import { Hono as Hono10 } from "hono";

// src/controllers/notification.controller.ts
var notificationController = {
  listMine: async (c) => {
    const user = c.get("user");
    const query = c.get("validatedQuery");
    const result = await notificationService.listUserNotifications(user.id, query);
    return sendSuccess(c, result, "Notifications retrieved successfully");
  },
  markAsRead: async (c) => {
    const user = c.get("user");
    const { id } = c.get("validatedParams");
    const notification = await notificationService.markAsRead(user.id, id);
    return sendSuccess(c, notification, "Notification marked as read");
  },
  markAllAsRead: async (c) => {
    const user = c.get("user");
    const result = await notificationService.markAllAsRead(user.id);
    return sendSuccess(c, result, "All notifications marked as read");
  }
};

// src/routes/notifications.ts
var notificationsRouter = new Hono10();
notificationsRouter.use("*", requireAuth);
notificationsRouter.get(
  "/me",
  validateRequest(listNotificationsQuerySchema, "query"),
  asyncHandler(notificationController.listMine)
);
notificationsRouter.patch(
  "/:id/read",
  validateRequest(notificationIdParamsSchema, "params"),
  asyncHandler(notificationController.markAsRead)
);
notificationsRouter.post("/read-all", asyncHandler(notificationController.markAllAsRead));

// src/routes/participant.routes.ts
import { Hono as Hono11 } from "hono";
var participantRouter = new Hono11();
participantRouter.get(
  "/status",
  requireAuth,
  asyncHandler(participantController.getStatus)
);

// src/routes/registration.routes.ts
import { Hono as Hono12 } from "hono";
var registrationRouter = new Hono12();
registrationRouter.post(
  "/",
  validateRequest(createRegistrationSchema, "body"),
  requireAuth,
  asyncHandler(registrationController.createRegistration)
);
registrationRouter.get(
  "/",
  validateRequest(getRegistrationsQuerySchema, "query"),
  requireAuth,
  asyncHandler(registrationController.getMyRegistrations)
);
registrationRouter.get(
  "/:id",
  validateRequest(registrationParamsSchema, "params"),
  requireAuth,
  asyncHandler(registrationController.getRegistrationById)
);
registrationRouter.post(
  "/:id/cancel",
  validateRequest(registrationParamsSchema, "params"),
  validateRequest(cancelRegistrationSchema, "body"),
  requireAuth,
  asyncHandler(registrationController.cancelRegistration)
);

// src/routes/sponsors.ts
import crypto13 from "crypto";
import { and as and11, asc as asc4, eq as eq13 } from "drizzle-orm";
import { Hono as Hono13 } from "hono";
import { z as z13 } from "zod";
var tierValues = ["PLATINUM", "GOLD", "PARTNER"];
var sizeValues = ["lg", "md", "sm"];
var createSponsorSchema = z13.object({
  festID: z13.string().trim().min(1, "festID is required"),
  name: z13.string().trim().min(1, "Sponsor name is required").max(255),
  subtitle: z13.string().trim().max(255).nullable().optional(),
  role: z13.string().trim().max(255).nullable().optional(),
  logo: z13.string().trim().nullable().optional(),
  website: z13.string().trim().nullable().optional(),
  tier: z13.enum(tierValues).default("PARTNER"),
  size: z13.enum(sizeValues).default("md"),
  priority: z13.coerce.number().int().min(0).default(1)
});
var updateSponsorSchema = createSponsorSchema.partial();
var sponsorIdParamsSchema = z13.object({
  id: z13.string().min(1, "Sponsor ID is required")
});
var listSponsorsQuerySchema = z13.object({
  festID: z13.string().trim().optional(),
  tier: z13.enum(tierValues).optional()
});
var sponsorsRouter = new Hono13();
sponsorsRouter.get(
  "/",
  validateRequest(listSponsorsQuerySchema, "query"),
  asyncHandler(async (c) => {
    const query = c.get("validatedQuery") ?? {
      festID: c.req.query("festID") || void 0,
      tier: c.req.query("tier") || void 0
    };
    const conditions = [];
    if (query.festID) conditions.push(eq13(sponsors.festID, query.festID));
    if (query.tier) conditions.push(eq13(sponsors.tier, query.tier));
    const items = await db.select().from(sponsors).where(conditions.length > 0 ? and11(...conditions) : void 0).orderBy(asc4(sponsors.priority), asc4(sponsors.name));
    return sendSuccess(c, items, "Sponsors retrieved successfully");
  })
);
sponsorsRouter.post(
  "/",
  requireAdmin2,
  validateRequest(createSponsorSchema, "body"),
  asyncHandler(async (c) => {
    const admin = c.get("admin");
    const body = createSponsorSchema.parse(await c.req.json());
    if (!admin?.isSuperAdmin && admin?.festID !== body.festID) {
      throw createError.forbidden("You can only add sponsors to your assigned fest.");
    }
    const now = /* @__PURE__ */ new Date();
    const [created] = await db.insert(sponsors).values({
      id: `spn_${crypto13.randomUUID().slice(0, 8)}`,
      festID: body.festID,
      name: body.name,
      subtitle: body.subtitle ?? null,
      role: body.role ?? null,
      logo: body.logo ?? null,
      website: body.website ?? null,
      tier: body.tier,
      size: body.size,
      priority: body.priority,
      createdAt: now,
      updatedAt: now
    }).returning();
    return sendCreated(c, created, "Sponsor created successfully");
  })
);
sponsorsRouter.put(
  "/:id",
  requireAdmin2,
  validateRequest(sponsorIdParamsSchema, "params"),
  validateRequest(updateSponsorSchema, "body"),
  asyncHandler(async (c) => {
    const admin = c.get("admin");
    const id = c.req.param("id") ?? "";
    const body = updateSponsorSchema.parse(await c.req.json());
    const existing = await db.select().from(sponsors).where(eq13(sponsors.id, id)).limit(1);
    if (existing.length === 0) throw createError.notFound("Sponsor not found");
    if (!admin?.isSuperAdmin && admin?.festID !== existing[0].festID) {
      throw createError.forbidden("You can only edit sponsors for your assigned fest.");
    }
    const [updated] = await db.update(sponsors).set({ ...body, updatedAt: /* @__PURE__ */ new Date() }).where(eq13(sponsors.id, id)).returning();
    return sendSuccess(c, updated, "Sponsor updated successfully");
  })
);
sponsorsRouter.delete(
  "/:id",
  requireAdmin2,
  validateRequest(sponsorIdParamsSchema, "params"),
  asyncHandler(async (c) => {
    const admin = c.get("admin");
    const id = c.req.param("id") ?? "";
    const existing = await db.select().from(sponsors).where(eq13(sponsors.id, id)).limit(1);
    if (existing.length === 0) throw createError.notFound("Sponsor not found");
    if (!admin?.isSuperAdmin && admin?.festID !== existing[0].festID) {
      throw createError.forbidden("You can only delete sponsors for your assigned fest.");
    }
    await db.delete(sponsors).where(eq13(sponsors.id, id));
    return sendNoContent(c, "Sponsor deleted successfully");
  })
);

// src/routes/team.routes.ts
import { Hono as Hono14 } from "hono";
var teamRouter = new Hono14();
teamRouter.post(
  "/",
  validateRequest(createTeamSchema, "body"),
  requireAuth,
  asyncHandler(teamController.createTeam)
);
teamRouter.get(
  "/me",
  requireAuth,
  asyncHandler(teamController.getMyTeams)
);
teamRouter.get(
  "/invitations/me",
  requireAuth,
  asyncHandler(teamController.getMyInvitations)
);
teamRouter.get(
  "/event/:eventId",
  requireAuth,
  asyncHandler(teamController.getTeamsByEvent)
);
teamRouter.get(
  "/:id",
  validateRequest(teamParamsSchema, "params"),
  requireAuth,
  asyncHandler(teamController.getTeamById)
);
teamRouter.put(
  "/:id",
  validateRequest(teamParamsSchema, "params"),
  validateRequest(updateTeamSchema, "body"),
  requireAuth,
  asyncHandler(teamController.updateTeam)
);
teamRouter.delete(
  "/:id",
  validateRequest(teamParamsSchema, "params"),
  requireAuth,
  asyncHandler(teamController.disbandTeam)
);
teamRouter.post(
  "/:id/invite",
  validateRequest(teamParamsSchema, "params"),
  validateRequest(inviteMemberSchema, "body"),
  requireAuth,
  asyncHandler(teamController.inviteMember)
);
teamRouter.post(
  "/:id/join",
  validateRequest(teamParamsSchema, "params"),
  validateRequest(joinRequestSchema, "body"),
  requireAuth,
  asyncHandler(teamController.requestToJoin)
);
teamRouter.post(
  "/invitations/:id/respond",
  validateRequest(invitationParamsSchema, "params"),
  validateRequest(respondInvitationSchema, "body"),
  requireAuth,
  asyncHandler(teamController.respondToInvitation)
);
teamRouter.post(
  "/join-requests/:id/respond",
  validateRequest(invitationParamsSchema, "params"),
  validateRequest(respondInvitationSchema, "body"),
  requireAuth,
  asyncHandler(teamController.respondToJoinRequest)
);
teamRouter.delete(
  "/:id/members/:userId",
  validateRequest(teamMemberParamsSchema, "params"),
  requireAuth,
  asyncHandler(teamController.removeMember)
);
teamRouter.post(
  "/:id/leave",
  validateRequest(teamParamsSchema, "params"),
  requireAuth,
  asyncHandler(teamController.leaveTeam)
);
teamRouter.post(
  "/:id/transfer-lead",
  validateRequest(teamParamsSchema, "params"),
  validateRequest(transferLeadSchema, "body"),
  requireAuth,
  asyncHandler(teamController.transferLeadership)
);

// src/routes/test.ts
import { Hono as Hono15 } from "hono";
var testRouter = new Hono15();
testRouter.get("/", asyncHandler(testController.getTestInfo));
testRouter.post(
  "/users",
  validateRequest(createUserSchema, "body"),
  asyncHandler(testController.createUser)
);
testRouter.get(
  "/users",
  validateRequest(getUserQuerySchema, "query"),
  asyncHandler(testController.getUsers)
);
testRouter.get(
  "/users/:id",
  validateRequest(userParamsSchema, "params"),
  asyncHandler(testController.getUserById)
);
testRouter.put(
  "/users/:id",
  validateRequest(userParamsSchema, "params"),
  validateRequest(updateUserSchema, "body"),
  asyncHandler(testController.updateUser)
);

// src/routes/transaction.routes.ts
import { Hono as Hono16 } from "hono";
var transactionRouter = new Hono16();
transactionRouter.post(
  "/",
  validateRequest(createTransactionSchema, "body"),
  requireAuth,
  asyncHandler(transactionController.createTransaction)
);
transactionRouter.post(
  "/upload-url",
  requireAuth,
  asyncHandler(transactionController.getSignedUploadUrl)
);
transactionRouter.get(
  "/me",
  requireAuth,
  asyncHandler(transactionController.getMyTransactions)
);
transactionRouter.get(
  "/:id",
  validateRequest(transactionParamsSchema, "params"),
  requireAuth,
  asyncHandler(transactionController.getTransactionById)
);
transactionRouter.post(
  "/:id/evidence",
  validateRequest(transactionParamsSchema, "params"),
  validateRequest(submitEvidenceSchema, "body"),
  requireAuth,
  asyncHandler(transactionController.submitEvidence)
);
transactionRouter.post(
  "/webhook/:provider",
  asyncHandler(transactionController.handleWebhook)
);

// src/routes/users.ts
import { Hono as Hono17 } from "hono";
var usersRouter = new Hono17();
usersRouter.use("*", authenticate);
usersRouter.get("/me", asyncHandler(userController.getMe));
usersRouter.patch(
  "/me",
  validateRequest(updateProfileSchema, "body"),
  asyncHandler(userController.updateMe)
);
usersRouter.get(
  "/:id",
  validateRequest(userIdParamsSchema, "params"),
  asyncHandler(userController.getById)
);
usersRouter.patch(
  "/:id",
  validateRequest(userIdParamsSchema, "params"),
  validateRequest(updateProfileSchema, "body"),
  asyncHandler(userController.updateById)
);

// src/routes/index.ts
var routes = new Hono18();
routes.route("/health", healthRouter);
routes.route("/test", testRouter);
routes.route("/auth", authRouter);
routes.route("/users", usersRouter);
routes.route("/admins", adminsRouter);
routes.route("/fests", festsRouter);
routes.route("/clubs", clubsRouter);
routes.route("/events", eventsRouter);
routes.route("/sponsors", sponsorsRouter);
routes.route("/institutes", institutesRouter);
routes.route("/notifications", notificationsRouter);
routes.route("/registrations", registrationRouter);
routes.route("/teams", teamRouter);
routes.route("/transactions", transactionRouter);
routes.route("/admin/transactions", adminTransactionRouter);
routes.route("/admin", adminOpsRouter);
routes.route("/participant", participantRouter);
routes.get("/", (c) => {
  return sendSuccess(c, healthService.about());
});

// src/app.ts
var app2 = new Hono19();
var allowedOrigins = (env.CLIENT_ORIGIN || "http://localhost:3000,http://localhost:3001").split(",").map((o) => o.trim().replace(/\/+$/, "")).filter(Boolean);
app2.use(
  "*",
  cors({
    origin: (origin) => {
      if (!origin) return origin;
      const normalized = origin.replace(/\/+$/, "");
      return allowedOrigins.includes(normalized) ? origin : null;
    },
    allowHeaders: ["Authorization", "Content-Type", "X-Request-Id"],
    allowMethods: ["GET", "POST", "PATCH", "PUT", "DELETE", "OPTIONS"]
  })
);
app2.use("*", logger());
app2.use("*", rateLimit);
app2.route("/", routes);
app2.notFound(notFoundHandler);
app2.onError(errorHandler);
var app_default = app2;

// src/vercel.ts
validateEnv();
var handler = handle(app_default);
var GET = handler;
var POST = handler;
var PUT = handler;
var PATCH = handler;
var DELETE = handler;
var OPTIONS = handler;
var HEAD = handler;
export {
  DELETE,
  GET,
  HEAD,
  OPTIONS,
  PATCH,
  POST,
  PUT
};
