"use client";

import React, { Suspense, useState } from "react";
import dynamic from "next/dynamic";
import { useSearchParams, useRouter, usePathname } from "next/navigation";
import { useAdminDeposits } from "./hooks/useAdminDeposits";
import { useAdminCases } from "./hooks/useAdminCases";
import { useAdminDocuments } from "./hooks/useAdminDocuments";
import { useAdminPackages } from "./hooks/useAdminPackages";
import AdminDepositVerificationTable from "./_components/AdminDepositVerificationTable";
import AdminCaseAssignmentTable from "./_components/AdminCaseAssignmentTable";
import AdminDocumentsTable from "./_components/AdminDocumentsTable";
import AdminPackagesSettings from "./_components/AdminPackagesSettings";
import AdminDiscountCodes from "./_components/AdminDiscountCodes";
import AdminUsersTable from "./_components/AdminUsersTable";
import AdminWorkerMonitoring, { type WorkerFilter } from "./_components/AdminWorkerMonitoring";
import StatsDashboard from "./_components/StatsDashboard";
import RejectionReasonModal from "./_components/RejectionReasonModal";
import ApprovePaymentModal from "./_components/ApprovePaymentModal";
import AdminExportMenu from "./_components/AdminExportMenu";
import AdminOrdersTab from "./_components/AdminOrdersTab";
import { useAdminStats } from "./hooks/useAdminStats";
import { useAdminWorkerStats } from "./hooks/useAdminWorkers";
import LoadingSkeleton from "@/components/ui/LoadingSkeleton";
import { CreditCard, Receipt, UserCheck, CheckCircle, FileText, Gear as Settings, ChartBar as BarChart3, Kanban as FolderKanban, Pulse as Activity, Users, Clock, Robot as Bot, Newspaper, CaretLeft, CaretRight } from "@phosphor-icons/react";
import { Tooltip, UnstyledButton, Title, Text, Badge, Divider } from "@mantine/core";
import { notifications } from "@mantine/notifications";
import classes from "../../components/layout/DoubleNavbar.module.css";

function errorText(error: unknown): string | undefined {
  if (typeof error !== "object" || error === null) return undefined;
  const value = error as { message?: unknown; response?: { data?: { message?: unknown } } };
  const message = value.response?.data?.message ?? value.message;
  return typeof message === "string" ? message : undefined;
}

const AdminNewsManager = dynamic(
  () => import("./_components/news/AdminNewsManager").then((m) => m.AdminNewsManager),
  {
    loading: () => <LoadingSkeleton variant="table-row" count={4} />,
  }
);

export default function AdminHubPage() {
  return (
    <Suspense fallback={<LoadingSkeleton variant="card" count={1} />}>
      <AdminHubPageInner />
    </Suspense>
  );
}

function AdminHubPageInner() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const pathOrderId = pathname.startsWith("/admin/orders/")
    ? decodeURIComponent(pathname.slice("/admin/orders/".length))
    : null;
  const [caseFilter, setCaseFilter] = useState<"all" | "triage" | "intake" | "unassigned" | "assigned" | "crud">("all");
  const VALID_TABS = ["payments", "orders", "cases", "documents", "packages", "stats", "users", "workers", "news"] as const;
  type AdminTab = typeof VALID_TABS[number];
  const rawTab = searchParams.get("tab");
  const activeSection: AdminTab = pathOrderId
    ? "orders"
    : (VALID_TABS as readonly string[]).includes(rawTab ?? "")
      ? (rawTab as AdminTab)
      : "stats";
  // Canonical URL: missing/invalid tab is rewritten so the address bar always names the tab being queried.
  React.useEffect(() => {
    if (!pathOrderId && rawTab !== activeSection) router.replace(`/admin?tab=${activeSection}`);
  }, [pathOrderId, rawTab, activeSection, router]);
  const {
    deposits,
    isLoading: isPaymentsLoading,
    verifyDeposit,
    isVerifying,
  } = useAdminDeposits(activeSection === "payments");

  const {
    cases,
    total: casesTotal,
    page: casesPage,
    limit: casesLimit,
    setPage: setCasesPage,
    search: casesSearch,
    setSearch: setCasesSearch,
    sortBy,
    sortOrder,
    setSort,
    isCasesLoading,
    supporters,
    isSupportersLoading,
    assignSupporter,
    isAssigning,
    acceptCase,
    rejectCase,
    deleteCase,
    refetchCases,
  } = useAdminCases(caseFilter, activeSection === "cases");

  const caseDeepLink = searchParams.get("caseSearch");
  React.useEffect(() => {
    if (activeSection === "cases" && caseDeepLink) {
      setCasesSearch(caseDeepLink);
      setCasesPage(1);
    }
  }, [activeSection, caseDeepLink, setCasesSearch, setCasesPage]);

  const {
    documents,
    isLoading: isDocsLoading,
    deleteDocument,
    isDeleting: isDeletingDoc,
  } = useAdminDocuments(activeSection === "documents");

  const {
    packages,
    isLoading: isPackagesLoading,
    updatePackagePrice,
    updatePackageStatus,
    isUpdatingPrice,
    isUpdatingStatus,
  } = useAdminPackages(activeSection === "packages");

  const [statsPeriod, setStatsPeriod] = useState("30d");
  const [statsOffset, setStatsOffset] = useState(0);
  const [statsCompare, setStatsCompare] = useState(false);
  const statsQuery = useAdminStats(statsPeriod, statsOffset, activeSection === "stats");
  const previousStatsQuery = useAdminStats(
    statsPeriod,
    statsOffset + 1,
    activeSection === "stats" && statsCompare,
  );

  const [rejectingDepositId, setRejectingDepositId] = useState<string | null>(null);
  const [approvingDepositId, setApprovingDepositId] = useState<string | null>(null);
  const setActiveSection = (tab: AdminTab) => router.replace(`/admin?tab=${tab}`);
  const [paymentFilter, setPaymentFilter] = useState<"pending" | "history">("pending");
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [workerFilter, setWorkerFilter] = useState<WorkerFilter>("all");
  const [packagesView, setPackagesView] = useState<"list" | "discounts">("list");
  const { data: workerStats } = useAdminWorkerStats(activeSection === "workers");


  const handleApproveClick = (depositId: string) => {
    setApprovingDepositId(depositId);
  };

  const handleConfirmApprove = async (depositId: string) => {
    try {
      await verifyDeposit({ depositId, status: "verified" });
      notifications.show({
        title: "Duyệt nạp tiền thành công",
        message: "Đã duyệt nạp tiền thành công!",
        color: "green",
      });
    } catch (e) {
      notifications.show({
        title: "Lỗi",
        message: errorText(e) || "Gặp lỗi khi duyệt nạp tiền.",
        color: "red",
      });
      throw e;
    }
  };

  const handleRejectClick = (depositId: string) => {
    setRejectingDepositId(depositId);
  };

  const handleConfirmReject = async (reason: string) => {
    if (!rejectingDepositId) return;
    try {
      await verifyDeposit({
        depositId: rejectingDepositId,
        status: "rejected",
        rejectionReason: reason,
      });
      setRejectingDepositId(null);
      notifications.show({
        title: "Đã từ chối nạp tiền",
        message: "Đã từ chối minh chứng nạp tiền và gửi lý do cho sinh viên.",
        color: "green",
      });
    } catch {
      notifications.show({
        title: "Lỗi",
        message: "Gặp lỗi khi thực hiện từ chối nạp tiền.",
        color: "red",
      });
    }
  };

  const handleAssignSupporter = async (caseId: string, supporterId: string) => {
    try {
      await assignSupporter({ caseId, supporterId });
      notifications.show({
        title: "Phân công thành công",
        message: "Đã phân công Supporter chuyên môn phụ trách case thành công!",
        color: "green",
      });
    } catch {
      notifications.show({
        title: "Lỗi",
        message: "Gặp lỗi khi thực hiện phân công.",
        color: "red",
      });
    }
  };

  const handleAcceptCase = async (caseId: string) => {
    try {
      await acceptCase(caseId);
      notifications.show({
        title: "Duyệt hồ sơ thành công",
        message: "Đã duyệt hồ sơ và chuyển sang hàng chờ phân công.",
        color: "green",
      });
    } catch {
      notifications.show({
        title: "Lỗi",
        message: "Gặp lỗi khi duyệt hồ sơ.",
        color: "red",
      });
    }
  };

  const handleRejectCase = async (caseId: string, reason: string) => {
    try {
      await rejectCase({ caseId, reason });
      notifications.show({
        title: "Từ chối hồ sơ thành công",
        message: "Đã từ chối hồ sơ thành công.",
        color: "green",
      });
    } catch {
      notifications.show({
        title: "Lỗi",
        message: "Gặp lỗi khi từ chối hồ sơ.",
        color: "red",
      });
    }
  };

  const handleDeleteCase = async (caseId: string) => {
    if (window.confirm("Bạn có chắc chắn muốn xóa hồ sơ đề tài này không? Hành động này không thể hoàn tác.")) {
      try {
        await deleteCase(caseId);
        notifications.show({
          title: "Xóa hồ sơ thành công",
          message: "Đã xóa hồ sơ khỏi hệ thống.",
          color: "green",
        });
      } catch {
        notifications.show({
          title: "Lỗi",
          message: "Gặp lỗi khi thực hiện xóa hồ sơ.",
          color: "red",
        });
      }
    }
  };

  const handleDeleteDocument = async (id: string) => {
    try {
      await deleteDocument(id);
      notifications.show({
        title: "Xóa tài liệu thành công",
        message: "Đã xóa tài liệu khỏi hệ thống thành công!",
        color: "green",
      });
    } catch (e) {
      notifications.show({
        title: "Lỗi",
        message: `Gặp lỗi khi xóa tài liệu: ${errorText(e) || "Unknown error"}`,
        color: "red",
      });
    }
  };

  const isLoading = isPaymentsLoading || isCasesLoading || isSupportersLoading || isDocsLoading || isPackagesLoading;

  const pendingPaymentsCount = deposits.filter(
    (d) => d.status === "pending" && Boolean(d.proof_file_url?.trim())
  ).length;
  const queueBadge = casesTotal;

  const filteredDeposits = React.useMemo(() => {
    if (paymentFilter === "pending") {
      return deposits.filter(
        (d) => d.status === "pending" && Boolean(d.proof_file_url?.trim())
      );
    }
    return deposits.filter((d) => d.status !== "pending");
  }, [deposits, paymentFilter]);

  const getHeaderInfo = () => {
    if (activeSection === "stats") {
      return {
        title: "Thống kê",
        description: "Tổng quan dữ liệu hồ sơ, doanh thu và hiệu suất vận hành.",
        icon: BarChart3,
      };
    }
    if (activeSection === "payments") {
      if (paymentFilter === "history") {
        return {
          title: "Lịch sử giao dịch",
          description: "Các giao dịch nạp tiền đã xác minh hoặc bị từ chối.",
          icon: Receipt,
        };
      }
      return {
        title: "Duyệt minh chứng thanh toán",
        description: "Kiểm tra thông tin giao dịch chuyển khoản và ảnh đối chiếu từ học viên.",
        icon: CreditCard,
      };
    }
    if (activeSection === "orders") {
      return {
        title: "Quản lý đơn hàng",
        description: "",
        icon: Receipt,
      };
    }
    if (activeSection === "cases") {
      if (caseFilter === "crud") {
        return {
          title: "Quản lý toàn bộ hồ sơ hệ thống",
          description: "Xem chi tiết hoặc xóa hồ sơ khỏi cơ sở dữ liệu hệ thống.",
          icon: FolderKanban,
        };
      }
      if (caseFilter === "triage") {
        return {
          title: "Duyệt hồ sơ mới",
          description: "Kiểm tra và quyết định duyệt, từ chối hoặc yêu cầu làm rõ hồ sơ mới gửi.",
          icon: CheckCircle,
        };
      }
      if (caseFilter === "intake") {
        return {
          title: "Chờ sinh viên nộp hồ sơ",
          description: "Hồ sơ đã thanh toán nhưng sinh viên chưa hoàn thành bước nộp hồ sơ phản biện.",
          icon: Clock,
        };
      }
      if (caseFilter === "unassigned") {
        return {
          title: "Phân công Supporter chuyên môn",
          description: "Chỉ định chuyên gia phụ trách đánh giá và phản biện cho hồ sơ đã duyệt.",
          icon: UserCheck,
        };
      }
      if (caseFilter === "assigned") {
        return {
          title: "Hồ sơ đang phản biện",
          description: "Theo dõi tiến độ các hồ sơ đã được phân công Supporter.",
          icon: Activity,
        };
      }
      return {
        title: "Hồ sơ cần xử lý",
        description: "Duyệt, phân công hoặc theo dõi các hồ sơ đang trong quy trình xử lý.",
        icon: UserCheck,
      };
    }
    if (activeSection === "documents") {
      return {
        title: "Quản lý hệ thống tài liệu",
        description: "Xem, tải xuống và gỡ bỏ tài liệu khỏi cơ sở dữ liệu & Cloudinary.",
        icon: FileText,
      };
    }
    if (activeSection === "users") {
      return {
        title: "Quản lý người dùng",
        description: "Tạo tài khoản mới, xem danh sách và quản lý trạng thái khóa/mở khóa người dùng.",
        icon: Users,
      };
    }
    if (activeSection === "workers") {
      if (workerFilter === "active") {
        return {
          title: "Ca đang chạy",
          description: "Các ca thẩm định AI đang thực thi trên worker.",
          icon: Activity,
        };
      }
      if (workerFilter === "waiting") {
        return {
          title: "Ca trong hàng đợi",
          description: "Các ca đang chờ worker nhận xử lý.",
          icon: Clock,
        };
      }
      if (workerFilter === "stuck") {
        return {
          title: "Ca nghi kẹt",
          description: "Các ca chạy quá lâu, cần kiểm tra và can thiệp.",
          icon: Clock,
        };
      }
      if (workerFilter === "failed") {
        return {
          title: "Ca thất bại",
          description: "Các ca thẩm định AI thất bại, có thể chạy lại.",
          icon: Bot,
        };
      }
      if (workerFilter === "completed") {
        return {
          title: "Ca đã hoàn thành",
          description: "Các ca thẩm định AI đã xử lý xong.",
          icon: CheckCircle,
        };
      }
      return {
        title: "Giám sát tiến trình AI (OMP Worker)",
        description: "Theo dõi hàng đợi, trạng thái thực thi mô hình AI và xử lý các ca thẩm định kẹt.",
        icon: Bot,
      };
    }
    if (activeSection === "news") {
      return {
        title: "Quản lý tin tức",
        description: "Quản lý bài viết và video chia sẻ kinh nghiệm khởi nghiệp trên website.",
        icon: Newspaper,
      };
    }
    if (packagesView === "discounts") {
      return {
        title: "Mã giảm giá",
        description: "Quản lý mã giảm giá áp dụng cho đơn hàng gói dịch vụ.",
        icon: Settings,
      };
    }
    return {
      title: "Thiết lập gói dịch vụ",
      description: "Bật/tắt hiển thị với khách hàng mới và cập nhật đơn giá các gói trên hệ thống.",
      icon: Settings,
    };
  };

  const currentHeader = getHeaderInfo();
  const HeaderIcon = currentHeader.icon;

  return (
    <div className="flex h-[calc(100vh-64px)] w-full overflow-hidden animate-fade-in font-body text-xs text-text-app">
      {/* Sidebar Navigation (Mantine DoubleNavbar) - always visible */}
      <nav className={`${classes.navbar} ${sidebarCollapsed ? classes.navbarCollapsed : ""}`}>
        <div className={classes.wrapper}>
          {/* Primary Rail (Icons) */}
            <aside className={classes.aside}>
              <Tooltip label="Thống kê" position="right" withArrow>
                <UnstyledButton
                  onClick={() => setActiveSection("stats")}
                  className={classes.mainLink}
                  data-active={activeSection === "stats" || undefined}
                >
                  <BarChart3 className="w-6 h-6" />
                </UnstyledButton>
              </Tooltip>

              <Tooltip label="Duyệt thanh toán" position="right" withArrow>
                <UnstyledButton
                  onClick={() => setActiveSection("payments")}
                  className={classes.mainLink}
                  data-active={activeSection === "payments" || undefined}
                >
                  <CreditCard className="w-6 h-6" />
                </UnstyledButton>
              </Tooltip>

              <Tooltip label="Quản lý đơn hàng" position="right" withArrow>
                <UnstyledButton
                  onClick={() => setActiveSection("orders")}
                  className={classes.mainLink}
                  data-active={activeSection === "orders" || undefined}
                >
                  <Receipt className="w-6 h-6" />
                </UnstyledButton>
              </Tooltip>

              <Tooltip label="Duyệt & Phân công" position="right" withArrow>
                <UnstyledButton
                  onClick={() => setActiveSection("cases")}
                  className={classes.mainLink}
                  data-active={activeSection === "cases" || undefined}
                >
                  <UserCheck className="w-6 h-6" />
                </UnstyledButton>
              </Tooltip>

              <Tooltip label="Quản lý tài liệu" position="right" withArrow>
                <UnstyledButton
                  onClick={() => setActiveSection("documents")}
                  className={classes.mainLink}
                  data-active={activeSection === "documents" || undefined}
                >
                  <FileText className="w-6 h-6" />
                </UnstyledButton>
              </Tooltip>

              <Tooltip label="Cài đặt giá gói" position="right" withArrow>
                <UnstyledButton
                  onClick={() => setActiveSection("packages")}
                  className={classes.mainLink}
                  data-active={activeSection === "packages" || undefined}
                >
                  <Settings className="w-6 h-6" />
                </UnstyledButton>
              </Tooltip>

              <Tooltip label="Quản lý người dùng" position="right" withArrow>
                <UnstyledButton
                  onClick={() => setActiveSection("users")}
                  className={classes.mainLink}
                  data-active={activeSection === "users" || undefined}
                >
                  <Users className="w-6 h-6" />
                </UnstyledButton>
              </Tooltip>

              <Tooltip label="Tiến trình AI" position="right" withArrow>
                <UnstyledButton
                  onClick={() => setActiveSection("workers")}
                  className={classes.mainLink}
                  data-active={activeSection === "workers" || undefined}
                >
                  <Bot className="w-6 h-6" />
                </UnstyledButton>
              </Tooltip>
              <Tooltip label="Tin tức" position="right" withArrow>
                <UnstyledButton
                  onClick={() => setActiveSection("news")}
                  className={classes.mainLink}
                  data-active={activeSection === "news" || undefined}
                >
                  <Newspaper className="w-6 h-6" />
                </UnstyledButton>
              </Tooltip>
              <Tooltip label={sidebarCollapsed ? "Mở rộng menu" : "Thu gọn menu"} position="right" withArrow>
                <UnstyledButton
                  onClick={() => setSidebarCollapsed((v) => !v)}
                  className={`${classes.mainLink} ${classes.collapseToggle}`}
                  aria-label={sidebarCollapsed ? "Mở rộng menu" : "Thu gọn menu"}
                >
                  {sidebarCollapsed ? <CaretRight className="w-5 h-5" /> : <CaretLeft className="w-5 h-5" />}
                </UnstyledButton>
              </Tooltip>
            </aside>

          {/* Secondary Panel (Details / Submenu) */}
          <div className={classes.main}>
            <div className="mb-4">
              <Title order={4} className="font-heading font-semibold text-text-app">
                {activeSection === "stats" ? "Thống kê" : activeSection === "payments" ? "Giao dịch" : activeSection === "orders" ? "Đơn hàng" : activeSection === "cases" ? "Hồ sơ đề tài" : activeSection === "documents" ? "Quản lý tài liệu" : activeSection === "users" ? "Người dùng" : activeSection === "workers" ? "Tiến trình AI" : activeSection === "news" ? "Tin tức" : "Cài đặt gói"}
              </Title>
              {activeSection !== "orders" ? (
                <Text size="xs" className="text-text-muted font-body mt-0.5">
                  {activeSection === "stats"
                    ? "Tổng quan dữ liệu vận hành."
                    : activeSection === "payments"
                    ? paymentFilter === "history"
                      ? "Lịch sử nạp tiền."
                      : "Duyệt minh chứng chuyển khoản."
                    : activeSection === "cases"
                    ? "Phân loại ý tưởng & phân công."
                    : activeSection === "documents"
                    ? "Danh mục tài liệu trên hệ thống."
                    : activeSection === "users"
                    ? "Quản lý tài khoản & phân quyền."
                    : activeSection === "workers"
                    ? "Giám sát máy ảo OMP & hàng đợi."
                    : activeSection === "news"
                    ? "Quản lý bài viết & video chia sẻ."
                    : packagesView === "discounts"
                    ? "Quản lý mã giảm giá."
                    : "Cài đặt đơn giá gói dịch vụ."}
                </Text>
              ) : null}
            </div>

            <Divider className="border-border-app mb-4" />

            {/* Sub-menu filters */}
            {activeSection === "stats" ? (
              <div className="flex flex-col gap-1">
                <UnstyledButton
                  className={classes.link}
                  data-active={true}
                >
                  <span>Tổng quan</span>
                </UnstyledButton>
              </div>
            ) : activeSection === "payments" ? (
              <div className="flex flex-col gap-1">
                <UnstyledButton
                  onClick={() => setPaymentFilter("pending")}
                  className={classes.link}
                  data-active={paymentFilter === "pending" || undefined}
                >
                  <div className="flex items-center justify-between w-full">
                    <span>Chờ xác minh</span>
                    {pendingPaymentsCount > 0 && (
                      <Badge color="warning" size="sm" variant="light">
                        {pendingPaymentsCount}
                      </Badge>
                    )}
                  </div>
                </UnstyledButton>
                <UnstyledButton
                  onClick={() => setPaymentFilter("history")}
                  className={classes.link}
                  data-active={paymentFilter === "history" || undefined}
                >
                  <span>Lịch sử giao dịch</span>
                </UnstyledButton>
              </div>
            ) : activeSection === "orders" ? (
              <div className="flex flex-col gap-1">
                <UnstyledButton className={classes.link} data-active={true}>
                  <span>Tất cả đơn hàng</span>
                </UnstyledButton>
              </div>
            ) : activeSection === "cases" ? (
              <div className="flex flex-col gap-1">
                <UnstyledButton
                  onClick={() => setCaseFilter("all")}
                  className={classes.link}
                  data-active={caseFilter === "all" || undefined}
                >
                  <div className="flex items-center justify-between w-full">
                    <span>Tất cả cần xử lý</span>
                    {queueBadge > 0 && (
                      <Badge color="brand" size="sm" variant="light">
                        {queueBadge}
                      </Badge>
                    )}
                  </div>
                </UnstyledButton>
                <UnstyledButton
                  onClick={() => setCaseFilter("triage")}
                  className={classes.link}
                  data-active={caseFilter === "triage" || undefined}
                >
                  <span>Chờ duyệt</span>
                </UnstyledButton>
                <UnstyledButton
                  onClick={() => setCaseFilter("intake")}
                  className={classes.link}
                  data-active={caseFilter === "intake" || undefined}
                >
                  <span>Chờ sinh viên nộp hồ sơ</span>
                </UnstyledButton>
                <UnstyledButton
                  onClick={() => setCaseFilter("unassigned")}
                  className={classes.link}
                  data-active={caseFilter === "unassigned" || undefined}
                >
                  <span>Chờ phân công</span>
                </UnstyledButton>
                <UnstyledButton
                  onClick={() => setCaseFilter("assigned")}
                  className={classes.link}
                  data-active={caseFilter === "assigned" || undefined}
                >
                  <span>Đang phản biện</span>
                </UnstyledButton>
                <UnstyledButton
                  onClick={() => setCaseFilter("crud")}
                  className={classes.link}
                  data-active={caseFilter === "crud" || undefined}
                >
                  <span>Quản lý toàn bộ hồ sơ</span>
                </UnstyledButton>
              </div>
            ) : activeSection === "documents" ? (
              <div className="flex flex-col gap-1">
                <UnstyledButton
                  className={classes.link}
                  data-active={true}
                >
                  <span>Tất cả tài liệu</span>
                </UnstyledButton>
              </div>
            ) : activeSection === "users" ? (
              <div className="flex flex-col gap-1">
                <UnstyledButton
                  className={classes.link}
                  data-active={true}
                >
                  <span>Quản lý người dùng</span>
                </UnstyledButton>
              </div>
            ) : activeSection === "workers" ? (
              <div className="flex flex-col gap-1">
                <UnstyledButton
                  onClick={() => setWorkerFilter("all")}
                  className={classes.link}
                  data-active={workerFilter === "all" || undefined}
                >
                  <span>Tất cả</span>
                </UnstyledButton>
                <UnstyledButton
                  onClick={() => setWorkerFilter("active")}
                  className={classes.link}
                  data-active={workerFilter === "active" || undefined}
                >
                  <div className="flex items-center justify-between w-full">
                    <span>Đang chạy</span>
                    {workerStats && workerStats.activeCount > 0 && (
                      <Badge color="blue" size="sm" variant="light">
                        {workerStats.activeCount}
                      </Badge>
                    )}
                  </div>
                </UnstyledButton>
                <UnstyledButton
                  onClick={() => setWorkerFilter("waiting")}
                  className={classes.link}
                  data-active={workerFilter === "waiting" || undefined}
                >
                  <div className="flex items-center justify-between w-full">
                    <span>Trong hàng đợi</span>
                    {workerStats && workerStats.waitingCount > 0 && (
                      <Badge color="yellow" size="sm" variant="light">
                        {workerStats.waitingCount}
                      </Badge>
                    )}
                  </div>
                </UnstyledButton>
                <UnstyledButton
                  onClick={() => setWorkerFilter("stuck")}
                  className={classes.link}
                  data-active={workerFilter === "stuck" || undefined}
                >
                  <div className="flex items-center justify-between w-full">
                    <span>Nghi kẹt</span>
                    {workerStats && workerStats.stuckCount > 0 && (
                      <Badge color="grape" size="sm" variant="light">
                        {workerStats.stuckCount}
                      </Badge>
                    )}
                  </div>
                </UnstyledButton>
                <UnstyledButton
                  onClick={() => setWorkerFilter("failed")}
                  className={classes.link}
                  data-active={workerFilter === "failed" || undefined}
                >
                  <span>Thất bại</span>
                </UnstyledButton>
                <UnstyledButton
                  onClick={() => setWorkerFilter("completed")}
                  className={classes.link}
                  data-active={workerFilter === "completed" || undefined}
                >
                  <span>Đã hoàn thành</span>
                </UnstyledButton>
              </div>
            ) : activeSection === "news" ? (
              <div className="flex flex-col gap-1">
                <UnstyledButton
                  className={classes.link}
                  data-active={true}
                >
                  <span>Tất cả tin tức</span>
                </UnstyledButton>
              </div>
            ) : (
              <div className="flex flex-col gap-1">
                <UnstyledButton
                  onClick={() => setPackagesView("list")}
                  className={classes.link}
                  data-active={packagesView === "list" || undefined}
                >
                  <span>Danh sách gói dịch vụ</span>
                </UnstyledButton>
                <UnstyledButton
                  onClick={() => setPackagesView("discounts")}
                  className={classes.link}
                  data-active={packagesView === "discounts" || undefined}
                >
                  <span>Mã giảm giá</span>
                </UnstyledButton>
              </div>
            )}
          </div>
        </div>
      </nav>

      {/* Main Content Area - Scrollable */}
      <div className="flex-grow flex flex-col h-full min-w-0 overflow-y-auto p-6 space-y-6">
        <div className="flex items-center justify-between gap-3 shrink-0 pb-2 border-b border-border-app/50">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-brand-soft/40 text-brand flex items-center justify-center shrink-0">
              <HeaderIcon className="w-5 h-5" />
            </div>
            <div>
              <h1 className="font-heading text-xl sm:text-2xl font-bold text-text-app">{currentHeader.title}</h1>
              {currentHeader.description ? (
                <p className="text-text-muted text-xs mt-0.5">{currentHeader.description}</p>
              ) : null}
            </div>
          </div>
          {activeSection === "stats" && <AdminExportMenu />}
        </div>

        {activeSection === "stats" && !statsQuery.isLoading && statsQuery.data && statsQuery.data.slaBreachCount > 0 && (
          <div className="flex items-center gap-2 p-3 rounded-lg bg-danger-soft border border-danger/20 text-danger text-xs font-semibold">
            <span>{statsQuery.data.slaBreachCount} hồ sơ đang quá hạn SLA. Cần kiểm tra và phân công lại.</span>
          </div>
        )}

        {isLoading ? (
          <div className="space-y-6 flex-grow">
            <LoadingSkeleton variant="table-row" count={2} />
            <LoadingSkeleton variant="table-row" count={2} />
          </div>
        ) : (
          <div className="flex-grow min-h-0">
            {activeSection === "stats" ? (
              <div>
                {statsQuery.isLoading ? (
                  <LoadingSkeleton variant="card" count={1} />
                ) : statsQuery.error ? (
                  <div className="p-4 bg-danger-soft border border-danger/10 text-danger rounded-xl text-sm">
                    Không thể tải dữ liệu thống kê. Vui lòng thử lại sau.
                  </div>
                ) : (
                  <StatsDashboard
                    data={statsQuery.data}
                    previous={previousStatsQuery.data}
                    compareEnabled={statsCompare}
                    onCompareChange={setStatsCompare}
                    isLoading={statsQuery.isLoading}
                    period={statsPeriod}
                    offset={statsOffset}
                    onPeriodChange={(next) => {
                      setStatsPeriod(next);
                      setStatsOffset(0);
                    }}
                    onOffsetChange={setStatsOffset}
                  />
                )}
              </div>
            ) : activeSection === "payments" ? (
              <div>
                <AdminDepositVerificationTable
                  deposits={filteredDeposits}
                  onApprove={handleApproveClick}
                  onReject={handleRejectClick}
                />
              </div>
            ) : activeSection === "orders" ? (
              <div>
                <AdminOrdersTab orderId={pathOrderId} />
              </div>
            ) : activeSection === "cases" ? (
              <div>
                <AdminCaseAssignmentTable
                  key={caseFilter}
                  cases={cases}
                  total={casesTotal}
                  page={casesPage}
                  limit={casesLimit}
                  onPageChange={setCasesPage}
                  search={casesSearch}
                  onSearchChange={setCasesSearch}
                  sortValue={`${sortBy}_${sortOrder}`}
                  onSortChange={(value) => {
                    const match = value.match(/^(created_at|case_code)_(asc|desc)$/);
                    if (!match) return;
                    setSort(match[1] as "created_at" | "case_code", match[2] as "asc" | "desc");
                  }}
                  supporters={supporters}
                  onAssign={handleAssignSupporter}
                  isAssigning={isAssigning}
                  onAccept={handleAcceptCase}
                  onReject={handleRejectCase}
                  isCrudMode={caseFilter === "crud"}
                  onDelete={handleDeleteCase}
                  onRefresh={refetchCases}
                />
              </div>
            ) : activeSection === "documents" ? (
              <div>
                <AdminDocumentsTable
                  documents={documents}
                  onDelete={handleDeleteDocument}
                  isDeleting={isDeletingDoc}
                />
              </div>
            ) : activeSection === "users" ? (
              <div>
                <AdminUsersTable />
              </div>
            ) : activeSection === "workers" ? (
              <div>
                <AdminWorkerMonitoring filter={workerFilter} />
              </div>
            ) : activeSection === "news" ? (
              <div>
                <AdminNewsManager />
              </div>
            ) : (
              packagesView === "discounts" ? (
                <AdminDiscountCodes />
              ) : (
                <AdminPackagesSettings
                  packages={packages}
                  onUpdatePrice={updatePackagePrice}
                  onUpdateStatus={updatePackageStatus}
                  isUpdatingPrice={isUpdatingPrice}
                  isUpdatingStatus={isUpdatingStatus}
                />
              )
            )}
          </div>
        )}
      </div>

      <RejectionReasonModal
        isOpen={rejectingDepositId !== null}
        onClose={() => setRejectingDepositId(null)}
        onConfirm={handleConfirmReject}
        isSubmitting={isVerifying}
      />

      <ApprovePaymentModal
        paymentId={approvingDepositId}
        onClose={() => setApprovingDepositId(null)}
        onConfirm={handleConfirmApprove}
      />
    </div>
  );
}
