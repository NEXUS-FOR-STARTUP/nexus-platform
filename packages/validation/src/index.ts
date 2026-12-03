import { z } from 'zod';
import { isCp2ReportType } from "./catalogs/cp2-report-display.js";
import { isCp3ReportType } from "./catalogs/cp3-report-display.js";
import { ROLE_TRACK_CODES, ROLE_TRACK_LABELS } from "./role-tracks.js";
import type { RoleTrackCode } from "./role-tracks.js";

// ---------------------------------------------------------------------------
// Team role tracks — shared code ↔ label map (FE + BE)
// ---------------------------------------------------------------------------

export { ROLE_TRACK_CODES, ROLE_TRACK_LABELS };
export type { RoleTrackCode };

// ---------------------------------------------------------------------------
// Team-Idea Fit — input schemas shared between frontend + API
// ---------------------------------------------------------------------------

export {
  IdeaInputSchema,
  TeamMemberInputSchema,
  TeamFitInputSchema,
  MAX_TEAM_MEMBERS,
} from "./team-fit-contract.js";
export type {
  IdeaInput,
  TeamMemberInput,
  TeamFitInput,
} from "./team-fit-contract.js";

// ---------------------------------------------------------------------------
// Team-Idea Fit Free — AI judgement (AI generates ONLY these 4 fields)
// Codes are stable machine values; Vietnamese labels live in the maps below so
// the AI never invents wording the UI has to trust.
// ---------------------------------------------------------------------------

export const TEAM_FIT_VERDICTS = ["san_sang", "can_can_nhac"] as const;

export type TeamFitVerdict = (typeof TEAM_FIT_VERDICTS)[number];

export const TEAM_FIT_VERDICT_LABELS: Record<TeamFitVerdict, string> = {
  san_sang: "Sẵn sàng đi tiếp",
  can_can_nhac: "Cần cân nhắc",
};

export const TEAM_FIT_AREA_STATES = ["on", "yeu"] as const;

export type TeamFitAreaState = (typeof TEAM_FIT_AREA_STATES)[number];

export const TEAM_FIT_AREA_STATE_LABELS: Record<TeamFitAreaState, string> = {
  on: "Ổn",
  yeu: "Yếu",
};

export const TEAM_FIT_LEVELS = ["cao", "vua", "thap"] as const;

export type TeamFitLevel = (typeof TEAM_FIT_LEVELS)[number];

export const TEAM_FIT_LEVEL_LABELS: Record<TeamFitLevel, string> = {
  cao: "Có người chuyên trách",
  vua: "Có người kiêm nhiệm",
  thap: "Thiếu người",
};

export const TeamFitAiOutputSchema = z.object({
  verdict: z
    .enum(TEAM_FIT_VERDICTS)
    .describe("Kết luận sơ bộ: san_sang = đội ngũ đã phủ vai trò cốt lõi, can_can_nhac = còn thiếu vai trò cốt lõi"),
  areas: z
    .array(
      z.object({
        ten: z.string().min(2).max(120).describe('Tên mảng, ví dụ "Kỹ thuật sản phẩm"'),
        trangThai: z.enum(TEAM_FIT_AREA_STATES).describe("on = mảng ổn, yeu = mảng yếu"),
        mucDo: z.enum(TEAM_FIT_LEVELS).describe("Độ phủ nhân sự của mảng: cao = có người chuyên trách, vua = có người kiêm nhiệm, thap = thiếu người"),
        lyDo: z.string().min(2).max(500).describe("Vì sao mảng này ổn hoặc yếu với chính dự án này"),
        danChung: z
          .string()
          .min(2)
          .max(500)
          .describe("Trích câu khách đã viết (chuyên ngành, sở trường, kinh nghiệm, lĩnh vực) làm căn cứ"),
      }),
    )
    .min(2)
    .max(6),
  industryRoles: z
    .array(
      z.object({
        vaiTro: z.string().min(2).max(120).describe("Vai trò mà lĩnh vực dự án cần trong đội ngũ"),
        conThieu: z.boolean().describe("Đội ngũ hiện có thiếu vai trò này hay không"),
        lyDo: z.string().min(2).max(500).describe("Căn cứ đối chiếu với thông tin thành viên"),
      }),
    )
    .min(2)
    .max(8),
  committeeQuestions: z.array(z.string().min(5).max(300)).min(5).max(7),
});

export type TeamFitAiOutput = z.infer<typeof TeamFitAiOutputSchema>;
export type TeamFitIndustryRole = TeamFitAiOutput["industryRoles"][number];

// ---------------------------------------------------------------------------
// Team-Idea Fit Free — server-assembled report (v2)
// machineStats is counted from customer input by the server; handoff is fixed.
// `ai` is null when the AI call failed — parts A and C must survive that.
// ---------------------------------------------------------------------------

export const TeamFitMachineStatsSchema = z.object({
  distinctMajors: z.number().int().min(0),
  trackCoverage: z.record(z.enum(ROLE_TRACK_CODES), z.number().int().min(0)),
  experiencedCount: z.number().int().min(0),
  emptyFields: z.array(z.string()),
});

export type TeamFitMachineStats = z.infer<typeof TeamFitMachineStatsSchema>;

export const TEAM_FIT_HANDOFF_COUNT = 4;

export const TeamFitHandoffItemSchema = z.object({
  cauHoi: z.string(),
  canNopGi: z.string(),
});

export type TeamFitHandoffItem = z.infer<typeof TeamFitHandoffItemSchema>;

export const TeamFitFreeReportSchema = z.object({
  version: z.literal(2),
  machineStats: TeamFitMachineStatsSchema,
  ai: TeamFitAiOutputSchema.nullable(),
  handoff: z.array(TeamFitHandoffItemSchema).length(TEAM_FIT_HANDOFF_COUNT),
});

export type TeamFitFreeReport = z.infer<typeof TeamFitFreeReportSchema>;

// Legacy v1 shape — still stored on cases saved before the v2 report. Read sites
// accept it so old cases keep rendering instead of showing empty lists.
export const TeamFitLegacyFreeReportSchema = z.object({
  teamGaps: z.array(z.string()),
  commercialGaps: z.array(z.string()),
});

export type TeamFitLegacyFreeReport = z.infer<typeof TeamFitLegacyFreeReportSchema>;

export const TeamFitSavedResultSchema = z.union([
  TeamFitFreeReportSchema,
  TeamFitLegacyFreeReportSchema,
]);

export type TeamFitSavedResult = z.infer<typeof TeamFitSavedResultSchema>;

export function isTeamFitFreeReportV2(result: unknown): result is TeamFitFreeReport {
  return !!result && typeof result === "object" && "version" in result;
}

// ---------------------------------------------------------------------------
// Team-Idea Fit — paid tier rich report schema
// ---------------------------------------------------------------------------

export const TeamFitReportSchema = z.object({
  overview: z.string().describe('Tổng quan 1 câu: đánh giá mức độ phù hợp giữa đội ngũ và ý tưởng'),
  fitLevel: z.enum(['strong', 'moderate', 'weak', 'poor']).describe('Mức độ phù hợp'),
  fitLabel: z.string().describe('Nhãn tiếng Việt'),
  strengths: z.array(
    z.object({
      area: z.string(),
      detail: z.string(),
      evidence: z.string().default(''),
    }).describe('Một ưu điểm cụ thể'),
  ).describe('Các ưu điểm của đội ngũ so với ý tưởng'),
  weaknesses: z.array(
    z.object({
      area: z.string(),
      severity: z.enum(['critical', 'moderate', 'low']),
      detail: z.string(),
      recommendation: z.string(),
    }).describe('Một điểm yếu cụ thể'),
  ).describe('Các điểm yếu / rủi ro của đội ngũ so với ý tưởng'),
  recommendations: z.array(z.string()).describe('Các khuyến nghị hành động'),
});

export type TeamFitReport = z.infer<typeof TeamFitReportSchema>;

// ---------------------------------------------------------------------------
// ServicePackage — shared entity type (FE + BE)
// ---------------------------------------------------------------------------

export const ServicePackageSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  price: z.number().int().min(0).max(2147483647),
  is_active: z.boolean().default(true),
  previous_price: z.number().int().min(0).max(2147483647).nullable().default(null),
  last_price_changed_at: z.string().datetime().nullable().default(null),
  last_price_changed_by: z.string().uuid().nullable().default(null),
  features: z.array(z.string()).or(z.record(z.string(), z.string())),
  created_at: z.string().datetime(),
  updated_at: z.string().datetime(),
});

export type ServicePackage = z.infer<typeof ServicePackageSchema>;

// ---------------------------------------------------------------------------
// Payment — shared entity type (FE + BE)
// ---------------------------------------------------------------------------

export const PaymentSchema = z.object({
  id: z.string().uuid(),
  case_id: z.string().uuid(),
  package_id: z.string().uuid(),
  amount: z.number().int().min(0).max(2147483647),
  status: z.enum(['unpaid', 'pending_verification', 'paid', 'rejected']),
  proof_file_url: z.string().url().nullable().default(null),
  rejection_reason: z.string().nullable().default(null),
  verified_by_auth_user_id: z.string().uuid().nullable().default(null),
  verified_at: z.string().datetime().nullable().default(null),
  verification_source: z.enum(['auto', 'manual']).nullable().default(null),
  currency: z.string().default('VND'),
  payment_method: z.string(),
  transfer_content: z.string().nullable().default(null),
  bank_transaction_id: z.string().nullable().default(null),
  bank_credited_at: z.string().datetime().nullable().default(null),
  payer_auth_user_id: z.string().uuid().nullable().default(null),
  created_at: z.string().datetime(),
  updated_at: z.string().datetime(),
}).passthrough();

export type Payment = z.infer<typeof PaymentSchema>;

export const PaymentHistoryItemSchema = z.object({
  id: z.string().uuid(),
  case_id: z.string().uuid(),
  case_code: z.string(),
  package_name: z.string().nullable().optional(),
  amount: z.number().int().min(0),
  currency: z.string(),
  status: z.enum(['unpaid', 'pending_verification', 'paid', 'rejected']),
  verified_at: z.string().datetime().nullable().optional(),
  bank_transaction_id: z.string().nullable().optional(),
  created_at: z.string().datetime(),
});

export type PaymentHistoryItem = z.infer<typeof PaymentHistoryItemSchema>;

// ---------------------------------------------------------------------------
// User & Session — shared entity types (FE + BE)
// ---------------------------------------------------------------------------

export const UserSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  email: z.string().email(),
  email_verified: z.boolean().default(false),
  image: z.string().url().nullable().default(null),
  created_at: z.string().datetime(),
  updated_at: z.string().datetime(),
  role: z.enum(['user', 'supporter', 'admin', 'writer']),
  banned: z.boolean().default(false),
  ban_reason: z.string().nullable().default(null),
  ban_expires: z.string().datetime().nullable().default(null),
  username: z.string().nullable().default(null),
  display_username: z.string().nullable().default(null),
});

export type User = z.infer<typeof UserSchema>;

export const SessionSchema = z.object({
  id: z.string().uuid(),
  expires_at: z.string().datetime(),
  token: z.string(),
  created_at: z.string().datetime(),
  updated_at: z.string().datetime(),
  ip_address: z.string().nullable().default(null),
  user_agent: z.string().nullable().default(null),
  user_id: z.string().uuid(),
});

export type Session = z.infer<typeof SessionSchema>;

// ---------------------------------------------------------------------------
// Case — shared entity type (FE + BE)
// ---------------------------------------------------------------------------

export const CaseSchema = z.object({
  id: z.string().uuid(),
  case_code: z.string(),
  group_no: z.string().nullable().default(null),
  owner_auth_user_id: z.string().uuid(),
  team_name: z.string().nullable().default(null),
  school: z.string().nullable().default(null),
  course_context: z.string().nullable().default(null),
  current_checkpoint: z.string().nullable().default(null),
  package_id: z.string().uuid().nullable().default(null),
  locked_price: z.number().int().min(0).nullable().default(null),
  assigned_supporter_auth_user_id: z.string().uuid().nullable().default(null),
  user_facing_stage: z.string(),
  internal_status: z.string(),
  payment_status: z.string(),
  sla_deadline_at: z.string().datetime().nullable().default(null),
  deadline: z.string().datetime().nullable().default(null),
  created_at: z.string().datetime(),
  updated_at: z.string().datetime(),
});

export type Case = z.infer<typeof CaseSchema>;

// ---------------------------------------------------------------------------
// CP1 Intake — shared validation schema (FE + BE)
// ---------------------------------------------------------------------------

export const CP1_MAX_DOCUMENTS = 5;
export const CP1_SHORT_MAX = 100;
export const CP1_EMAIL_MAX = 254;
export const CP1_LONG_MAX = 20000;

function addCp1CapIssues(data: Record<string, unknown>, ctx: z.RefinementCtx) {
  const contact = data.contact;
  if (contact && typeof contact === "object") {
    const c = contact as Record<string, unknown>;
    const shortFields: Array<[string, string]> = [
      ["full_name", "Họ tên người liên hệ"],
      ["student_code", "Mã số sinh viên"],
      ["team_role", "Vai trò trong nhóm"],
    ];
    for (const [field, label] of shortFields) {
      const value = c[field];
      if (typeof value === "string" && value.trim().length > CP1_SHORT_MAX) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `${label} không được vượt quá ${CP1_SHORT_MAX} ký tự`,
          path: ["contact", field],
        });
      }
    }
    const email = c.email;
    if (typeof email === "string" && email.trim().length > CP1_EMAIL_MAX) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: `Email liên hệ không được vượt quá ${CP1_EMAIL_MAX} ký tự`,
        path: ["contact", "email"],
      });
    }
  }

  const supportNeeds = data.support_needs;
  if (supportNeeds && typeof supportNeeds === "object") {
    const primaryNeed = (supportNeeds as Record<string, unknown>).primary_need;
    if (typeof primaryNeed === "string" && primaryNeed.trim().length > CP1_SHORT_MAX) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: `Nhu cầu hỗ trợ chính không được vượt quá ${CP1_SHORT_MAX} ký tự`,
        path: ["support_needs", "primary_need"],
      });
    }
  }

  const longFields: Array<[string, string]> = [
    ["current_blocker", "Điểm kẹt hiện tại"],
    ["case_summary", "Tóm tắt hồ sơ"],
  ];
  for (const [field, label] of longFields) {
    const value = data[field];
    if (typeof value === "string" && value.trim().length > CP1_LONG_MAX) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: `${label} không được vượt quá ${CP1_LONG_MAX} ký tự`,
        path: [field],
      });
    }
  }

  const situations = data.current_situations;
  if (Array.isArray(situations)) {
    situations.forEach((item: unknown, index: number) => {
      if (typeof item === "string" && item.trim().length > CP1_LONG_MAX) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `Tình huống hiện tại không được vượt quá ${CP1_LONG_MAX} ký tự`,
          path: ["current_situations", index],
        });
      }
    });
  }

  const documents = data.documents;
  if (Array.isArray(documents) && documents.length > CP1_MAX_DOCUMENTS) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: `Thư mục tài liệu không được vượt quá ${CP1_MAX_DOCUMENTS} tài liệu`,
      path: ["documents"],
    });
  }
}

export const Cp1IntakeSchema = z.object({
  contact: z.unknown().optional(),
  current_blocker: z.unknown().optional(),
  case_summary: z.unknown().optional(),
  current_situations: z.unknown().optional(),
  support_needs: z.unknown().optional(),
  documents: z.unknown().optional(),
  boundary_confirmations: z.unknown().optional(),
}).passthrough().superRefine((data, ctx) => {
  addCp1IntakeShapeIssues(data, ctx);
});

// ---------------------------------------------------------------------------
// Case-scoped contact profile (intake_snapshot.contact) — FE + BE
// ---------------------------------------------------------------------------

const CASE_CONTACT_ZALO_RE = /^\d{10}$/;
const optionalText = (label: string) =>
  z.string().max(CP1_SHORT_MAX, `${label} không được vượt quá ${CP1_SHORT_MAX} ký tự`).optional();

export const CaseContactInputSchema = z.object({
  full_name: optionalText("Họ tên người liên hệ"),
  student_code: optionalText("Mã số sinh viên"),
  team_role: optionalText("Vai trò trong nhóm"),
  zalo: z.string().trim().refine((v) => v === "" || CASE_CONTACT_ZALO_RE.test(v), "Số điện thoại Zalo không hợp lệ (phải bao gồm chính xác 10 chữ số)").optional(),
  email: z.string().trim().max(CP1_EMAIL_MAX, `Email liên hệ không được vượt quá ${CP1_EMAIL_MAX} ký tự`).refine((v) => v === "" || z.string().email().safeParse(v).success, "Email liên hệ không hợp lệ").optional(),
  telegram: optionalText("Telegram"),
});

export type CaseContactInput = z.infer<typeof CaseContactInputSchema>;

/** Complete = non-empty full_name + 10-digit zalo + email containing "@". */
export function isCaseContactComplete(contact: unknown): boolean {
  if (!contact || typeof contact !== "object") return false;
  const c = contact as Record<string, unknown>;
  return (
    typeof c.full_name === "string" && c.full_name.trim().length > 0 &&
    typeof c.zalo === "string" && CASE_CONTACT_ZALO_RE.test(c.zalo.trim()) &&
    typeof c.email === "string" && c.email.includes("@")
  );
}


/**
 * POST /cases — project shell creation from the short "Tạo dự án" form.
 *
 * Same optional intake fields as `Cp1IntakeSchema` (the profile form fills them
 * later, so a missing contact/document is normal) plus the one field the short
 * form always has: the project name.
 */
export const CreateProjectSchema = z.object({
  contact: z.unknown().optional(),
  current_blocker: z.unknown().optional(),
  case_summary: z.unknown().optional(),
  current_situations: z.unknown().optional(),
  support_needs: z.unknown().optional(),
  documents: z.unknown().optional(),
  boundary_confirmations: z.unknown().optional(),
  team_context: z.unknown().optional(),
}).passthrough().superRefine((data, ctx) => {
  addCp1CapIssues(data, ctx);
  if (data.contact !== undefined && data.contact !== null) {
    const parsed = CaseContactInputSchema.safeParse(data.contact);
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: issue.message, path: ["contact", ...issue.path] });
      }
    }
  }

  const teamContext = data.team_context;
  const projectName = teamContext && typeof teamContext === 'object'
    ? (teamContext as Record<string, unknown>).project_name
    : undefined;
  if (typeof projectName !== 'string' || projectName.trim().length === 0) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Vui lòng nhập tên dự án", path: ["team_context", "project_name"] });
  }
});

export type CreateProject = z.infer<typeof CreateProjectSchema>;

/**
 * Field checks shared by the intake payloads: length caps, plus shape checks for
 * whatever the caller actually sent. Every field is optional — a case is created
 * from the short project form and the profile form fills the rest later, so an
 * absent field is normal and only present values are validated.
 */
function addCp1IntakeShapeIssues(data: Record<string, unknown>, ctx: z.RefinementCtx) {
  addCp1CapIssues(data, ctx);

  // 1. Contact validation
  const contact = data.contact;
  if (contact !== undefined && contact !== null) {
    if (typeof contact !== 'object') {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Thông tin liên hệ không hợp lệ", path: ["contact"] });
    } else {
      const c = contact as Record<string, unknown>;
      if (typeof c.full_name !== 'string' || c.full_name.trim().length < 2) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Họ tên người liên hệ không hợp lệ (tối thiểu 2 ký tự)", path: ["contact", "full_name"] });
      }
      if (typeof c.student_code !== 'string' || c.student_code.trim().length < 5) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Mã số sinh viên không hợp lệ (tối thiểu 5 ký tự)", path: ["contact", "student_code"] });
      }
      if (typeof c.team_role !== 'string' || c.team_role.trim().length < 2) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Vai trò trong nhóm không hợp lệ", path: ["contact", "team_role"] });
      }
      if (typeof c.zalo !== 'string' || !/^\d{10}$/.test(c.zalo.trim())) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Số điện thoại Zalo không hợp lệ (phải bao gồm chính xác 10 chữ số)", path: ["contact", "zalo"] });
      }
      if (typeof c.email !== 'string' || !c.email.includes("@")) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Email liên hệ không hợp lệ", path: ["contact", "email"] });
      }
    }
  }

  // 2. Support needs validation (tùy chọn, không bắt buộc)
  const supportNeeds = data.support_needs;
  if (supportNeeds && typeof supportNeeds === 'object') {
    const primaryNeed = (supportNeeds as Record<string, unknown>).primary_need;
    if (typeof primaryNeed === 'string' && primaryNeed.trim().length > 0 && primaryNeed.trim().length < 5) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Nhu cầu hỗ trợ chính nếu có phải từ 5 ký tự trở lên",
        path: ["support_needs", "primary_need"],
      });
    }
  }

  // 3. Documents validation — only when documents are actually provided.
  const documents = data.documents;
  if (Array.isArray(documents) && documents.length > 0) {
    const doc = documents[0];
    if (doc && typeof doc === 'object') {
      const d = doc as Record<string, unknown>;
      const hasUrl = (typeof d.file_url === 'string' && d.file_url.trim().length > 0)
        || (typeof d.drive_url === 'string' && d.drive_url.trim().length > 0);
      if (!hasUrl) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Tài liệu phải có file_url hoặc drive_url hợp lệ", path: ["documents", 0] });
      }
      if (typeof d.document_type !== 'string' || d.document_type.trim().length === 0) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Vui lòng chọn ít nhất một loại tài liệu có trong thư mục", path: ["documents", 0] });
      }
    }
  }

  // 4. Boundary confirmations — only when the caller sends the agreement at all.
  // An explicit disagreement (`false`, empty array, bogus value) is still rejected.
  const boundaryConfirmations = data.boundary_confirmations;
  if (boundaryConfirmations !== undefined && boundaryConfirmations !== null) {
    const isConfirmed =
      boundaryConfirmations === true ||
      (Array.isArray(boundaryConfirmations) && boundaryConfirmations.length >= 1);
    if (!isConfirmed) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Vui lòng xác nhận đồng ý với điều khoản dịch vụ", path: ["boundary_confirmations"] });
    }
  }
}

export type Cp1Intake = z.infer<typeof Cp1IntakeSchema>;

export const Cp1IntakeCaps = z.object({
  contact: z.unknown().optional(),
  current_blocker: z.unknown().optional(),
  case_summary: z.unknown().optional(),
  current_situations: z.unknown().optional(),
  support_needs: z.unknown().optional(),
  documents: z.unknown().optional(),
}).passthrough().superRefine((data, ctx) => {
  addCp1CapIssues(data, ctx);
});

// ---------------------------------------------------------------------------
// Document categories — shared code ↔ label map (FE + BE)
// ---------------------------------------------------------------------------

export const DOCUMENT_CATEGORY_CODES = [
  "idea_report",
  "pitch_deck",
  "market_research",
  "financial_plan",
  "interview_survey",
  "business_model_canvas",
  "lecturer_guidance",
  "other",
] as const;

export type DocumentCategoryCode = (typeof DOCUMENT_CATEGORY_CODES)[number];

export const DOCUMENT_CATEGORY_LABELS: Record<DocumentCategoryCode, string> = {
  idea_report: "Bản mô tả ý tưởng",
  pitch_deck: "Slide thuyết trình",
  market_research: "Nghiên cứu thị trường",
  financial_plan: "Kế hoạch tài chính",
  interview_survey: "Phỏng vấn / khảo sát khách hàng",
  business_model_canvas: "Mô hình kinh doanh / SWOT",
  lecturer_guidance: "Hướng dẫn / yêu cầu từ giảng viên",
  other: "Tài liệu bổ sung",
};

export const LEGACY_CATEGORY_CANONICAL_MAP: Record<string, DocumentCategoryCode> = {
  competitor_analysis: "market_research",
  customer_research: "market_research",
};

export const LEGACY_DOCUMENT_CATEGORY_LABELS: Record<string, string> = {
  competitor_analysis: "Nghiên cứu thị trường",
  customer_research: "Nghiên cứu thị trường",
  task_assignment: "Đề cương phân công",
};

export function canonicalizeDocCategory(code: string | null | undefined): string {
  if (!code) return "other";
  return LEGACY_CATEGORY_CANONICAL_MAP[code] ?? code;
}

export function docCategoryLabel(code: string): string {
  if (code in DOCUMENT_CATEGORY_LABELS) {
    return DOCUMENT_CATEGORY_LABELS[code as DocumentCategoryCode];
  }
  if (code in LEGACY_DOCUMENT_CATEGORY_LABELS) {
    return LEGACY_DOCUMENT_CATEGORY_LABELS[code];
  }
  return code;
}

// ---------------------------------------------------------------------------
// Notification — shared entity types (FE + BE)
// ---------------------------------------------------------------------------

export const NOTIFICATION_TYPES = [
  "case.assigned",
  "case.approved",
  "case.rejected",
  "payment.proof_uploaded",
  "payment.verified",
  "payment.rejected",
  "case.stage_changed",
  "report.published",
  "request_more_info",
  "discount.granted",
] as const;

export type NotificationType = (typeof NOTIFICATION_TYPES)[number];

export const NotificationItemSchema = z.object({
  id: z.string(),
  type: z.enum(NOTIFICATION_TYPES),
  title: z.string(),
  body: z.string().nullable(),
  link: z.string().nullable(),
  read_at: z.string().datetime().nullable(),
  created_at: z.string().datetime(),
});

export type NotificationItem = z.infer<typeof NotificationItemSchema>;

export const ListNotificationsResponseSchema = z.object({
  items: z.array(NotificationItemSchema),
  total: z.number().int(),
  page: z.number().int(),
  limit: z.number().int(),
});

export type ListNotificationsResponse = z.infer<typeof ListNotificationsResponseSchema>;

export const DEFAULT_NOTIFICATION_PREFERENCES = {
  email_enabled: true,
} as const;

export const NotificationPreferenceSchema = z
  .object({
    email_enabled: z.boolean(),
  })
  .strict();

export type NotificationPreference = z.infer<typeof NotificationPreferenceSchema>;

export const UpdateNotificationPreferenceSchema = NotificationPreferenceSchema;

export const NotificationPreferenceResponseSchema = NotificationPreferenceSchema;

export type NotificationPreferenceResponse = z.infer<typeof NotificationPreferenceResponseSchema>;

// ---------------------------------------------------------------------------
// Case list query + paginated envelope (GA-09)
// ---------------------------------------------------------------------------

export const CASE_LIST_SORT_FIELDS = ["created_at", "case_code", "team_name"] as const;
export type CaseListSortField = (typeof CASE_LIST_SORT_FIELDS)[number];

export const CASE_LIST_DEFAULT_LIMIT = 20;
export const CASE_LIST_MAX_LIMIT = 50;

export const ADMIN_CASE_LIST_VIEWS = [
  "all",
  "triage",
  "intake",
  "unassigned",
  "assigned",
  "crud",
] as const;
export type AdminCaseListView = (typeof ADMIN_CASE_LIST_VIEWS)[number];

export const CaseListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(CASE_LIST_MAX_LIMIT).default(CASE_LIST_DEFAULT_LIMIT),
  search: z.string().trim().max(200).optional(),
  sortBy: z.enum(CASE_LIST_SORT_FIELDS).default("created_at"),
  sortOrder: z.enum(["asc", "desc"]).default("desc"),
  internal_status: z.string().optional(),
  stage: z.string().optional(),
});

export type CaseListQuery = z.infer<typeof CaseListQuerySchema>;

export const AdminCaseListQuerySchema = CaseListQuerySchema.extend({
  view: z.enum(ADMIN_CASE_LIST_VIEWS).optional(),
});

export type AdminCaseListQuery = z.infer<typeof AdminCaseListQuerySchema>;

export function paginatedListSchema<T extends z.ZodTypeAny>(itemSchema: T) {
  return z.object({
    items: z.array(itemSchema),
    total: z.number().int().nonnegative(),
    page: z.number().int().positive(),
    limit: z.number().int().positive(),
  });
}

export const CaseListResponseSchema = paginatedListSchema(CaseSchema.passthrough());
export type CaseListResponse = z.infer<typeof CaseListResponseSchema>;

// ---------------------------------------------------------------------------
// Admin export (GA-10)
// ---------------------------------------------------------------------------

export const ADMIN_EXPORT_CSV_RESOURCES = [
  "accounts",
  "cases",
  "orders",
  "order-items",
  "discounts",
  "deposits",
  "transactions",
  "wallet-balances",
  "receivables",
  "refunds",
  "kpi",
] as const;
export type AdminExportCsvResource = (typeof ADMIN_EXPORT_CSV_RESOURCES)[number];

export const ADMIN_EXPORT_RESOURCES = [...ADMIN_EXPORT_CSV_RESOURCES, "xlsx", "zip"] as const;
export type AdminExportResource = (typeof ADMIN_EXPORT_RESOURCES)[number];

export const ADMIN_EXPORT_PRESETS = [
  "this_month",
  "last_month",
  "this_quarter",
  "this_year",
  "all",
] as const;
export type AdminExportPreset = (typeof ADMIN_EXPORT_PRESETS)[number];

export const ADMIN_EXPORT_SECTIONS = ["summary", "accounts", "sales", "accounting", "cases"] as const;
export type AdminExportSection = (typeof ADMIN_EXPORT_SECTIONS)[number];

export const AdminExportQuerySchema = z.object({
  resource: z.enum(ADMIN_EXPORT_RESOURCES),
  preset: z.enum(ADMIN_EXPORT_PRESETS).optional(),
  from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  sections: z.string().optional(),
  include_dev: z.enum(["true", "false"]).optional(),
});

export type AdminExportQuery = z.infer<typeof AdminExportQuerySchema>;


// ---------------------------------------------------------------------------
// Case Chat Read State & Unread Count (GA-19)
// ---------------------------------------------------------------------------

export const MarkChatReadRequestSchema = z.object({
  last_read_message_id: z.string().optional(),
});

export type MarkChatReadRequest = z.infer<typeof MarkChatReadRequestSchema>;

export const MarkChatReadResponseSchema = z.object({
  success: z.boolean(),
  unread_count: z.number().int().nonnegative(),
  last_read_at: z.string().optional(),
});

export type MarkChatReadResponse = z.infer<typeof MarkChatReadResponseSchema>;

export const CaseUnreadCountResponseSchema = z.object({
  unread_count: z.number().int().nonnegative(),
  last_read_at: z.string().optional(),
});

export type CaseUnreadCountResponse = z.infer<typeof CaseUnreadCountResponseSchema>;


// ---------------------------------------------------------------------------
// Session Management (GA-06)
// ---------------------------------------------------------------------------

export const ActiveSessionDtoSchema = z.object({
  id: z.string().min(1),
  ipAddress: z.string().nullable(),
  userAgent: z.string().nullable(),
  createdAt: z.coerce.date(),
  expiresAt: z.coerce.date(),
  isCurrent: z.boolean(),
});
export type ActiveSessionDto = z.infer<typeof ActiveSessionDtoSchema>;

export const ActiveSessionsResponseSchema = z.object({
  data: z.array(ActiveSessionDtoSchema),
});
export type ActiveSessionsResponse = z.infer<typeof ActiveSessionsResponseSchema>;

export const RevokeSessionParamsSchema = z.object({
  id: z.string().min(1),
});
export type RevokeSessionParams = z.infer<typeof RevokeSessionParamsSchema>;
export interface ParsedUserAgent {
  browser: string;
  os: string;
  deviceType: "desktop" | "mobile" | "tablet" | "unknown";
}

export function parseUserAgent(uaString?: string | null): ParsedUserAgent {
  if (!uaString || typeof uaString !== "string") {
    return {
      browser: "Trình duyệt không xác định",
      os: "Hệ điều hành không xác định",
      deviceType: "unknown",
    };
  }

  const ua = uaString.slice(0, 500); // Guard chống ReDoS

  // 1. Phân tích OS
  let os = "Hệ điều hành khác";
  let deviceType: "desktop" | "mobile" | "tablet" | "unknown" = "desktop";

  if (/Windows NT 10.0/i.test(ua)) os = "Windows 10/11";
  else if (/Windows NT 6.3/i.test(ua)) os = "Windows 8.1";
  else if (/Windows NT 6.1/i.test(ua)) os = "Windows 7";
  else if (/Windows NT/i.test(ua)) os = "Windows";
  else if (/iPad/i.test(ua)) {
    os = "iPadOS";
    deviceType = "tablet";
  } else if (/iPhone|iPod/i.test(ua)) {
    os = "iOS";
    deviceType = "mobile";
  } else if (/Macintosh|Mac OS X/i.test(ua)) {
    os = "macOS";
    deviceType = "desktop";
  } else if (/Android/i.test(ua)) {
    os = "Android";
    deviceType = /Mobile/i.test(ua) ? "mobile" : "tablet";
  } else if (/CrOS/i.test(ua)) {
    os = "ChromeOS";
    deviceType = "desktop";
  } else if (/Linux/i.test(ua)) {
    os = "Linux";
    deviceType = "desktop";
  }

  // 2. Phân tích Browser (Thứ tự ưu tiên: Edge -> Opera -> CocCoc -> Brave -> Chrome -> Safari -> Firefox)
  let browser = "Trình duyệt khác";
  if (/Edg\//i.test(ua)) browser = "Microsoft Edge";
  else if (/OPR\/|Opera/i.test(ua)) browser = "Opera";
  else if (/coc_coc/i.test(ua)) browser = "Cốc Cốc";
  else if (/Brave/i.test(ua)) browser = "Brave";
  else if (/Chrome\//i.test(ua)) browser = "Google Chrome";
  else if (/Firefox\//i.test(ua)) browser = "Mozilla Firefox";
  else if (/Safari\//i.test(ua) && !/Chrome\//i.test(ua)) browser = "Apple Safari";

  return { browser, os, deviceType };
}

export function formatIpAddress(ip?: string | null): string {
  if (!ip) return "IP không xác định";
  if (ip === "::1" || ip === "127.0.0.1" || ip.includes("localhost")) {
    return "Localhost";
  }
  return ip.replace(/^::ffff:/, ""); // Bỏ prefix IPv4-mapped IPv6
}

// ---------------------------------------------------------------------------
// Admin OMP Worker Monitoring — shared schemas & contracts (FE + BE)
// ---------------------------------------------------------------------------

export const ADMIN_WORKER_JOB_STATUSES = [
  "all",
  "active",
  "waiting",
  "completed",
  "failed",
  "stuck",
] as const;
export type AdminWorkerJobStatusFilter = (typeof ADMIN_WORKER_JOB_STATUSES)[number];

export const AdminWorkerJobListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  status: z.enum(ADMIN_WORKER_JOB_STATUSES).default("all"),
  search: z.string().trim().max(100).optional(),
});
export type AdminWorkerJobListQuery = z.infer<typeof AdminWorkerJobListQuerySchema>;

export const AdminRetryJobBodySchema = z.object({
  model: z.string().trim().min(1).optional(),
  promptMode: z.enum(["full", "lite"]).default("full"),
  clearOldSandbox: z.boolean().default(true),
});
export type AdminRetryJobBody = z.infer<typeof AdminRetryJobBodySchema>;

export const AdminHealStuckBodySchema = z.object({
  reason: z.string().trim().optional(),
});
export type AdminHealStuckBody = z.infer<typeof AdminHealStuckBodySchema>;

export interface AdminWorkerStatsResponse {
  concurrencyLimit: number;
  activeCount: number;
  waitingCount: number;
  completed24hCount: number;
  failed24hCount: number;
  stuckCount: number;
  avgDurationMs24h: number;
}

export interface AdminWorkerJobListItem {
  id: string;
  caseId: string;
  caseCode: string;
  projectName: string;
  studentName: string;
  studentEmail: string;
  status: string;
  isStuck: boolean;
  submissionType: string;
  attemptNo?: number;
  model: string;
  startedAt: string;
  updatedAt: string;
  durationMs: number;
}

export interface AdminWorkerJobListResponse {
  items: AdminWorkerJobListItem[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface JobSandboxFileInfo {
  name: string;
  sizeBytes: number;
  extension: string;
  downloadPath?: string;
}

export interface AdminWorkerJobDetailResponse {
  id: string;
  caseId: string;
  caseCode: string;
  projectName: string;
  student: {
    id: string;
    name: string;
    email: string;
  };
  status: string;
  isStuck: boolean;
  submissionType: string;
  attemptNo?: number;
  model: string;
  promptMode: "full" | "lite";
  startedAt: string;
  updatedAt: string;
  durationMs: number;
  milestones: {
    sandboxReady: boolean;
    triadPacket: boolean;
    auditReport: boolean;
    reportJson: boolean;
  };
  inputFiles: JobSandboxFileInfo[];
  outputFiles: JobSandboxFileInfo[];
  reportSummary?: {
    id: string;
    overallScore: number | null;
    scores: Record<string, number> | null;
    pdfUrl: string | null;
    createdAt: string;
  } | null;
  failedReason?: string | null;
  inputSnapshot?: {
    idea?: Record<string, unknown>;
    team?: Record<string, unknown>;
  } | null;
}

// ---------------------------------------------------------------------------
// Standard Report PDF Naming (Shared between API & Web)
// ---------------------------------------------------------------------------

export const SUBMISSION_TYPE_FILE_SLUGS: Record<string, string> = {
  initial: "lan_dau",
  resubmit: "da_sua",
  logic_check: "soi_logic",
};

export const SUBMISSION_TYPE_DISPLAY_LABELS: Record<string, string> = {
  initial: "Lần đầu",
  resubmit: "Đã sửa",
  logic_check: "Soi logic",
};

export function makeDownloadSlug(name: string): string {
  if (!name || typeof name !== "string") {
    return "de_an";
  }

  return (
    name
      .replace(/[đĐ]/g, "d")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_+|_+$/g, "")
      .slice(0, 50) || "de_an"
  );
}

export function formatReportTimestamp(date?: Date | string | null): string {
  const d = date ? new Date(date) : new Date();
  const validDate = isNaN(d.getTime()) ? new Date() : d;
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${validDate.getFullYear()}${pad(validDate.getMonth() + 1)}${pad(validDate.getDate())}${pad(validDate.getHours())}${pad(validDate.getMinutes())}${pad(validDate.getSeconds())}`;
}

export function getSubmissionTypeFileSlug(submissionType?: string | null): string {
  if (!submissionType) return "phan_bien";
  return SUBMISSION_TYPE_FILE_SLUGS[submissionType] || "phan_bien";
}

export interface BuildReportPdfFilenameOptions {
  projectName: string;
  /** Stage the report belongs to; resolved from the report type via `getReportStageFileSlug`. */
  stageSlug: string;
  submissionType?: string | null;
  createdAt?: Date | string | null;
}

/** CP2 report types belong to the market stage; every other report is the idea stage (CP1). */
export function getReportStageFileSlug(reportType?: string | null): string {
  if (isCp3ReportType(reportType)) return "san_pham_mo_hinh";
  return isCp2ReportType(reportType) ? "thi_truong" : "y_tuong";
}

/** Format: {project}_{stage}_{submission_type}_{timestamp}.pdf — timestamp already disambiguates rounds. */
export function buildStandardReportPdfFilename(opts: BuildReportPdfFilenameOptions): string {
  const slug = makeDownloadSlug(opts.projectName);
  const typeSlug = getSubmissionTypeFileSlug(opts.submissionType);
  const timestamp = formatReportTimestamp(opts.createdAt);
  return `${slug}_${makeDownloadSlug(opts.stageSlug)}_${typeSlug}_${timestamp}.pdf`;
}

// ---------------------------------------------------------------------------
// News Module — Shared contracts, DTOs & Validation
// ---------------------------------------------------------------------------

export const NEWS_TYPE = {
  ARTICLE: 'article',
  VIDEO: 'video',
} as const;

export type NewsType = (typeof NEWS_TYPE)[keyof typeof NEWS_TYPE];

export const NEWS_STATUS = {
  DRAFT: 'draft',
  PUBLISHED: 'published',
} as const;

export type NewsStatus = (typeof NEWS_STATUS)[keyof typeof NEWS_STATUS];

export const NEWS_TITLE_MAX_LENGTH = 200;
export const NEWS_SLUG_MAX_LENGTH = 160;
export const NEWS_EXCERPT_MAX_LENGTH = 320;
export const NEWS_COVER_ALT_MAX_LENGTH = 200;
export const NEWS_MAX_CONTENT_JSON_BYTES = 512 * 1024; // 512 KiB

export const NEWS_CATEGORIES = [
  // Cốt lõi nền tảng & Khởi nghiệp
  { slug: 'khoi-nghiep', name: 'Khởi nghiệp' },
  { slug: 'cong-nghe', name: 'Khoa học - Công nghệ' },
  { slug: 'kinh-doanh', name: 'Kinh doanh' },
  { slug: 'tai-chinh', name: 'Tài chính' },
  { slug: 'quan-diem-tranh-luan', name: 'Quan điểm - Tranh luận' },
  { slug: 'goc-nhin-thoi-su', name: 'Góc nhìn thời sự' },
  { slug: 'phat-trien-ban-than', name: 'Phát triển bản thân' },
  { slug: 'tam-ly-hoc', name: 'Tâm lý học' },
  { slug: 'nguoi-trong-muon-nghe', name: 'Người trong muôn nghề' },
  { slug: 'san-pham', name: 'Sản phẩm' },
  { slug: 'the-brands', name: 'The Brands' },
  { slug: 'sach', name: 'Sách' },
  { slug: 'giao-duc', name: 'Giáo dục' },
  { slug: 'thinking-out-loud', name: 'Thinking Out Loud' },
  { slug: 'sang-tac', name: 'Sáng tác' },
  { slug: 'movie', name: 'Movie' },
  { slug: 'am-nhac', name: 'Âm nhạc' },
  { slug: 'game', name: 'Game' },
  { slug: 'the-thao', name: 'Thể thao' },
  { slug: 'fitness', name: 'Fitness' },
  { slug: 'du-lich', name: 'Du lịch' },
  { slug: 'am-thuc', name: 'Nấu ăn - Ẩm thực' },
  { slug: 'fashion', name: 'Fashion' },
  { slug: 'life-style', name: 'Life style' },
  { slug: 'yeu', name: 'Yêu' },
  { slug: 'chuyen-tham-kin', name: 'Chuyện thầm kín' },
  { slug: 'lich-su', name: 'Lịch sử' },
  { slug: 'kien-truc-my-thuat', name: 'Điêu khắc - Kiến trúc - Mỹ thuật' },
  { slug: 'nhiep-anh', name: 'Nhiếp ảnh' },
  { slug: 'o-to', name: 'Ô tô' },
  { slug: 'xe-may', name: 'Xe máy' },
  { slug: 'wtf', name: 'WTF' },
  { slug: 'su-kien-nexus', name: 'Sự kiện Nexus' },
  { slug: 'khac', name: 'Khác' },
] as const;

export type NewsCategorySlug = (typeof NEWS_CATEGORIES)[number]['slug'];

export const SORTED_NEWS_CATEGORIES: ReadonlyArray<(typeof NEWS_CATEGORIES)[number]> = [
  ...NEWS_CATEGORIES,
].sort((a, b) => a.name.localeCompare(b.name, 'vi', { sensitivity: 'base' }));

export function getNewsCategoryName(slug: string | null | undefined): string {
  if (!slug) return 'Khởi nghiệp';
  const normalized = slug.trim().toLowerCase();
  const found = NEWS_CATEGORIES.find((c) => c.slug === normalized);
  if (found) return found.name;

  // Fallback map cho các slug cũ hoặc biến thể
  const fallbackMap: Record<string, string> = {
    'cong-nghe': 'Khoa học - Công nghệ',
    'khoa-hoc-cong-nghe': 'Khoa học - Công nghệ',
    'tai-chinh': 'Tài chính',
    'khoi-nghiep': 'Khởi nghiệp',
    'kinh-doanh': 'Kinh doanh',
    'ky-nang': 'Phát triển bản thân',
    'phat-trien-ban-than': 'Phát triển bản thân',
    'goc-nhin': 'Quan điểm - Tranh luận',
    'quan-diem-tranh-luan': 'Quan điểm - Tranh luận',
    'san-pham': 'Sản phẩm',
    'huong-dan': 'Phát triển bản thân',
    'nau-an-am-thuc': 'Nấu ăn - Ẩm thực',
    'am-thuc': 'Nấu ăn - Ẩm thực',
    'dieu-khac-kien-truc-my-thuat': 'Điêu khắc - Kiến trúc - Mỹ thuật',
    'kien-truc-my-thuat': 'Điêu khắc - Kiến trúc - Mỹ thuật',
    'su-kien-nexus': 'Sự kiện Nexus',
    'su-kien': 'Sự kiện Nexus',
    'khac': 'Khác',
  };

  return fallbackMap[normalized] || slug;
}

export const NEWS_PUBLIC_DEFAULT_LIMIT = 12;
export const NEWS_PUBLIC_MAX_LIMIT = 48;
export const NEWS_ADMIN_DEFAULT_LIMIT = 20;
export const NEWS_ADMIN_MAX_LIMIT = 100;

export const NewsTypeSchema = z.enum(['article', 'video']);
export const NewsStatusSchema = z.enum(['draft', 'published']);

export function isSafeHttpUrl(url: string): boolean {
  if (!url || typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return !/[\r\n\t\0\\]/.test(trimmed);
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
    if (parsed.username || parsed.password) return false;
    if (/[\r\n\t\0\\]/.test(trimmed)) return false;
    return true;
  } catch {
    return false;
  }
}

export function extractYouTubeVideoId(input: string): string | null {
  if (!input || typeof input !== 'string') return null;
  const trimmed = input.trim();
  if (/^[a-zA-Z0-9_-]{11}$/.test(trimmed)) {
    return trimmed;
  }
  try {
    const url = new URL(trimmed.startsWith('http') ? trimmed : `https://${trimmed}`);
    const host = url.hostname.toLowerCase();
    if (host === 'youtu.be') {
      const id = url.pathname.slice(1).split('/')[0];
      return id && /^[a-zA-Z0-9_-]{11}$/.test(id) ? id : null;
    }
    if (
      host === 'youtube.com' ||
      host === 'www.youtube.com' ||
      host === 'm.youtube.com'
    ) {
      if (url.pathname === '/watch') {
        const v = url.searchParams.get('v');
        return v && /^[a-zA-Z0-9_-]{11}$/.test(v) ? v : null;
      }
      if (url.pathname.startsWith('/shorts/') || url.pathname.startsWith('/embed/')) {
        const parts = url.pathname.split('/');
        const id = parts[2];
        return id && /^[a-zA-Z0-9_-]{11}$/.test(id) ? id : null;
      }
    }
    return null;
  } catch {
    return null;
  }
}

export function getYouTubeThumbnailUrl(videoId: string): string {
  return `https://img.youtube.com/vi/${videoId}/hqdefault.jpg`;
}

export function generateNewsSlug(title: string): string {
  if (!title) return '';
  return title
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, (m) => (m === 'đ' ? 'd' : 'D'))
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, NEWS_SLUG_MAX_LENGTH);
}

// Closed recursive TipTap schema
export const TipTapLinkMarkSchema = z.object({
  type: z.literal('link'),
  attrs: z
    .object({
      href: z.string().refine(isSafeHttpUrl, { message: 'Invalid or unsafe link URL' }),
      target: z.string().optional(),
      rel: z.string().optional(),
    })
    .passthrough(),
});

export const TipTapMarkSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('bold') }),
  z.object({ type: z.literal('italic') }),
  z.object({ type: z.literal('strike') }),
  z.object({ type: z.literal('underline') }),
  TipTapLinkMarkSchema,
]);

export type TipTapMark = z.infer<typeof TipTapMarkSchema>;

export interface TipTapNode {
  type: string;
  attrs?: Record<string, unknown>;
  content?: TipTapNode[];
  marks?: TipTapMark[];
  text?: string;
}

export const TipTapNodeSchema: z.ZodType<TipTapNode> = z.lazy(() =>
  z.object({
    type: z.enum([
      'doc',
      'paragraph',
      'text',
      'heading',
      'bulletList',
      'orderedList',
      'listItem',
      'blockquote',
      'horizontalRule',
      'hardBreak',
    ]),
    attrs: z
      .record(z.string(), z.any())
      .optional()
      .refine(
        (attrs) => {
          if (attrs && 'level' in attrs) {
            return attrs.level === 2 || attrs.level === 3;
          }
          return true;
        },
        { message: 'Heading level must be 2 or 3' }
      ),
    content: z.array(TipTapNodeSchema).optional(),
    marks: z.array(TipTapMarkSchema).optional(),
    text: z.string().optional(),
  })
);

export const TipTapDocSchema = TipTapNodeSchema.refine((val) => val.type === 'doc', {
  message: 'Root node must be doc',
}).refine(
  (val) => {
    try {
      return JSON.stringify(val).length <= NEWS_MAX_CONTENT_JSON_BYTES;
    } catch {
      return false;
    }
  },
  { message: `Content exceeds ${NEWS_MAX_CONTENT_JSON_BYTES} bytes` }
);

export type TipTapDoc = z.infer<typeof TipTapDocSchema>;

// Public DTOs
export const NewsArticlePublicCardSchema = z.object({
  id: z.string().uuid(),
  type: z.literal('article'),
  title: z.string(),
  slug: z.string(),
  excerpt: z.string(),
  category: z.string().default('khoi-nghiep'),
  tags: z.array(z.string()).default([]),
  cover_image_url: z.string().nullable(),
  cover_image_alt: z.string().nullable(),
  published_at: z.string(),
  author_byline: z.string().optional(),
  author_avatar_url: z.string().nullable().optional(),
});

export const NewsVideoPublicCardSchema = z.object({
  id: z.string().uuid(),
  type: z.literal('video'),
  title: z.string(),
  excerpt: z.string(),
  category: z.string().default('khoi-nghiep'),
  tags: z.array(z.string()).default([]),
  youtube_video_id: z.string(),
  youtube_thumbnail_url: z.string(),
  published_at: z.string(),
  author_byline: z.string().optional(),
  author_avatar_url: z.string().nullable().optional(),
});

export const NewsItemPublicCardSchema = z.discriminatedUnion('type', [
  NewsArticlePublicCardSchema,
  NewsVideoPublicCardSchema,
]);

export type NewsItemPublicCard = z.infer<typeof NewsItemPublicCardSchema>;

export const NewsArticlePublicDetailSchema = z.object({
  id: z.string().uuid(),
  type: z.literal('article'),
  title: z.string(),
  slug: z.string(),
  excerpt: z.string(),
  category: z.string().default('khoi-nghiep'),
  tags: z.array(z.string()).default([]),
  content_json: z.any().nullable(),
  cover_image_url: z.string().nullable(),
  cover_image_alt: z.string().nullable(),
  published_at: z.string(),
  updated_at: z.string().optional(),
  author_byline: z.string(),
  author_avatar_url: z.string().nullable().optional(),
});

export type NewsArticlePublicDetail = z.infer<typeof NewsArticlePublicDetailSchema>;

// Admin DTOs
export const NewsItemAdminSchema = z.object({
  id: z.string().uuid(),
  type: NewsTypeSchema,
  status: NewsStatusSchema,
  title: z.string(),
  slug: z.string().nullable(),
  excerpt: z.string(),
  category: z.string().default('khoi-nghiep'),
  tags: z.array(z.string()).default([]),
  content_json: z.any().nullable(),
  youtube_video_id: z.string().nullable(),
  cover_image_url: z.string().nullable(),
  cover_image_public_id: z.string().nullable(),
  cover_image_alt: z.string().nullable(),
  published_at: z.string().nullable(),
  created_by_auth_user_id: z.string(),
  updated_by_auth_user_id: z.string(),
  created_at: z.string(),
  updated_at: z.string(),
});

export type NewsItemAdmin = z.infer<typeof NewsItemAdminSchema>;

export const CreateNewsItemInputSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('article'),
    title: z.string().trim().min(1, 'Tiêu đề không được để trống').max(NEWS_TITLE_MAX_LENGTH),
    slug: z.string().trim().max(NEWS_SLUG_MAX_LENGTH).optional(),
    excerpt: z.string().trim().max(NEWS_EXCERPT_MAX_LENGTH).default(''),
    category: z.string().trim().max(50).default('khoi-nghiep'),
    tags: z.array(z.string().trim().max(50)).default([]),
    content_json: z.any().optional(),
    cover_image_url: z.string().nullable().optional(),
    cover_image_public_id: z.string().nullable().optional(),
    cover_image_alt: z.string().trim().max(NEWS_COVER_ALT_MAX_LENGTH).nullable().optional(),
  }),
  z.object({
    type: z.literal('video'),
    title: z.string().trim().min(1, 'Tiêu đề không được để trống').max(NEWS_TITLE_MAX_LENGTH),
    excerpt: z.string().trim().max(NEWS_EXCERPT_MAX_LENGTH).default(''),
    category: z.string().trim().max(50).default('khoi-nghiep'),
    tags: z.array(z.string().trim().max(50)).default([]),
    youtube_url_or_id: z.string().trim().refine((val) => extractYouTubeVideoId(val) !== null, {
      message: 'URL hoặc ID video YouTube không hợp lệ',
    }),
  }),
]);

export type CreateNewsItemInput = z.infer<typeof CreateNewsItemInputSchema>;

export const UpdateNewsItemInputSchema = z.object({
  title: z.string().trim().min(1).max(NEWS_TITLE_MAX_LENGTH).optional(),
  slug: z.string().trim().max(NEWS_SLUG_MAX_LENGTH).optional(),
  excerpt: z.string().trim().max(NEWS_EXCERPT_MAX_LENGTH).optional(),
  category: z.string().trim().max(50).optional(),
  tags: z.array(z.string().trim().max(50)).optional(),
  content_json: z.any().optional(),
  youtube_url_or_id: z.string().trim().optional(),
  cover_image_url: z.string().nullable().optional(),
  cover_image_public_id: z.string().nullable().optional(),
  cover_image_alt: z.string().trim().max(NEWS_COVER_ALT_MAX_LENGTH).nullable().optional(),
  expected_updated_at: z.string().min(1, 'expected_updated_at is required for concurrency control'),
});

export type UpdateNewsItemInput = z.infer<typeof UpdateNewsItemInputSchema>;

export const PublicNewsListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(NEWS_PUBLIC_MAX_LIMIT).default(NEWS_PUBLIC_DEFAULT_LIMIT),
  type: NewsTypeSchema.optional(),
  category: z.string().trim().max(50).optional(),
  tag: z.string().trim().max(50).optional(),
  search: z.string().trim().max(100).optional(),
});

export type PublicNewsListQuery = z.infer<typeof PublicNewsListQuerySchema>;

export const AdminNewsListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(NEWS_ADMIN_MAX_LIMIT).default(NEWS_ADMIN_DEFAULT_LIMIT),
  type: NewsTypeSchema.optional(),
  status: NewsStatusSchema.optional(),
  category: z.string().trim().max(50).optional(),
  tag: z.string().trim().max(50).optional(),
  sort: z.enum(['newest', 'oldest']).default('newest'),
  search: z.string().trim().max(100).optional(),
});

export type AdminNewsListQuery = z.infer<typeof AdminNewsListQuerySchema>;

export const NewsListResponseSchema = <T extends z.ZodTypeAny>(itemSchema: T) =>
  z.object({
    items: z.array(itemSchema),
    total: z.number().int().min(0),
    page: z.number().int().min(1),
    limit: z.number().int().min(1),
    total_pages: z.number().int().min(0),
  });

export const NewsErrorResponseSchema = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
    details: z.any().optional(),
  }),
});

// ---------------------------------------------------------------------------
// News Reactions & Comments Schemas
// ---------------------------------------------------------------------------

export const NewsReactionTypeSchema = z.enum(['LIKE', 'DISLIKE']);
export type NewsReactionType = z.infer<typeof NewsReactionTypeSchema>;

export const ToggleNewsReactionInputSchema = z.object({
  type: NewsReactionTypeSchema,
});
export type ToggleNewsReactionInput = z.infer<typeof ToggleNewsReactionInputSchema>;

export const NewsReactionSummarySchema = z.object({
  likes: z.number().int().min(0),
  dislikes: z.number().int().min(0),
  user_reaction: NewsReactionTypeSchema.nullable(),
});
export type NewsReactionSummary = z.infer<typeof NewsReactionSummarySchema>;

export const CreateNewsCommentInputSchema = z.object({
  content: z.string().trim().min(1, 'Nội dung bình luận không được để trống').max(1000, 'Bình luận tối đa 1000 ký tự'),
  parent_id: z.string().uuid().nullable().optional(),
});
export type CreateNewsCommentInput = z.infer<typeof CreateNewsCommentInputSchema>;

export const NewsCommentAuthorSchema = z.object({
  id: z.string(),
  name: z.string(),
  avatar_url: z.string().nullable().optional(),
  role: z.string().optional(),
});
export type NewsCommentAuthor = z.infer<typeof NewsCommentAuthorSchema>;

export const NewsCommentReplyItemSchema = z.object({
  id: z.string().uuid(),
  news_id: z.string().uuid(),
  user_id: z.string(),
  parent_id: z.string().uuid().nullable(),
  content: z.string(),
  created_at: z.string(),
  updated_at: z.string(),
  deleted_at: z.string().nullable().optional(),
  user: NewsCommentAuthorSchema,
  likes: z.number().int().min(0).default(0),
  dislikes: z.number().int().min(0).default(0),
  user_reaction: NewsReactionTypeSchema.nullable().default(null),
});
export type NewsCommentReplyItem = z.infer<typeof NewsCommentReplyItemSchema>;

export const NewsCommentItemSchema = z.object({
  id: z.string().uuid(),
  news_id: z.string().uuid(),
  user_id: z.string(),
  parent_id: z.string().uuid().nullable(),
  content: z.string(),
  created_at: z.string(),
  updated_at: z.string(),
  deleted_at: z.string().nullable().optional(),
  user: NewsCommentAuthorSchema,
  likes: z.number().int().min(0).default(0),
  dislikes: z.number().int().min(0).default(0),
  user_reaction: NewsReactionTypeSchema.nullable().default(null),
  replies: z.array(NewsCommentReplyItemSchema).default([]),
});
export type NewsCommentItem = z.infer<typeof NewsCommentItemSchema>;

export const ToggleNewsCommentReactionInputSchema = ToggleNewsReactionInputSchema;
export type ToggleNewsCommentReactionInput = ToggleNewsReactionInput;

export const NewsCommentReactionSummarySchema = NewsReactionSummarySchema;
export type NewsCommentReactionSummary = NewsReactionSummary;

export const NewsCommentListResponseSchema = z.object({
  items: z.array(NewsCommentItemSchema),
  total: z.number().int().min(0),
});
export type NewsCommentListResponse = z.infer<typeof NewsCommentListResponseSchema>;


// ---------------------------------------------------------------------------
// Guided Documents CP1/CP2 Catalogs & Schemas
// ---------------------------------------------------------------------------

export * from "./catalogs/index.js";
export * from "./finance/finance-plan.js";
export * from "./finance/pl-validator.js";

export const saveGuidedAnswersSchema = z.object({
  answers: z.array(
    z.object({
      question_id: z.string().min(1),
      answer_text: z.string(),
    }),
  ),
});

export type SaveGuidedAnswersInput = z.infer<typeof saveGuidedAnswersSchema>;

export const UpsertProjectAnswerInputSchema = z.object({
  question_id: z.string().min(1, 'Question ID không được để trống'),
  answer_text: z.string(),
});
export type UpsertProjectAnswerInput = z.infer<typeof UpsertProjectAnswerInputSchema>;

export const BatchUpsertProjectAnswersInputSchema = z.object({
  answers: z.array(UpsertProjectAnswerInputSchema),
});
export type BatchUpsertProjectAnswersInput = z.infer<typeof BatchUpsertProjectAnswersInputSchema>;

export const ProjectAnswerSchema = z.object({
  id: z.string(),
  case_id: z.string(),
  question_id: z.string(),
  answer_text: z.string(),
  updated_at: z.union([z.date(), z.string()]),
});
export type ProjectAnswerEntity = z.infer<typeof ProjectAnswerSchema>;

// CP2 and CP3 can be opened on demand; CP1 is created with the case.
export const OpenCheckpointParamsSchema = z.object({
  code: z.enum(['CP2', 'CP3']),
});
export type OpenCheckpointParams = z.infer<typeof OpenCheckpointParamsSchema>;
export * from "./discount.js";
export * from "./receivables.js";
export * from "./pre-cp1/index.js";
