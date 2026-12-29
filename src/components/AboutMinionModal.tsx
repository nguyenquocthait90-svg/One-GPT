import React, { useEffect } from "react";
import {
  X,
  Presentation,
  FileSpreadsheet,
  Globe,
  FileCode2,
  Image as ImageIcon,
  Cpu,
  Layout,
  TrendingUp,
  BarChart3,
  Landmark,
  Scale,
  Megaphone,
  GraduationCap,
  ShieldCheck,
  Workflow,
  TestTube2,
  CircuitBoard,
  Database,
  MonitorSmartphone,
  Code2,
  Lock,
  Eye,
  GitBranch,
  RefreshCw,
} from "lucide-react";
import { MinionMascot } from "./MinionMascot";

const TOC_ITEMS = [
  { id: "sec-1", label: "1. Bản chất, Nguồn gốc & Triết lý cốt lõi" },
  { id: "sec-2", label: "2. Hệ thống Giao diện & Trải nghiệm Người dùng (UI/UX Architecture)" },
  { id: "sec-3", label: "3. Bốn Trụ cột Nâng cấp Chiến lược (Master Upgrade Pillars)" },
  { id: "sec-4", label: "4. Hệ sinh thái Chuyên môn Đa ngành (Polymath Expertise God-Mode)" },
  { id: "sec-5", label: "5. Khả năng Kết xuất Công cụ Trực tiếp (Rich Artifact Capabilities)" },
  { id: "sec-6", label: "6. Mô-đun Kỹ thuật & Công nghệ Chuyên biệt (Specialized Tech Modules)" },
  { id: "sec-7", label: "7. Độ tin cậy, Guardrails & Chống ảo giác (Reliability & Feedback)" },
  { id: "sec-8", label: "8. Hướng dẫn Phối hợp & Xử lý Giới hạn (6 Nguyên tắc thực chiến)" },
];

const COLLAB_GUIDE_ITEMS = [
  {
    title: '1. Cách xử lý "Ảo giác thông tin" (Hallucination)',
    me: "Áp dụng tư duy suy luận từng bước (Step-by-step), tự rà soát logic trước khi xuất câu trả lời và thừa nhận thẳng thắn khi không chắc chắn.",
    you: "Luôn kiểm chứng lại nguồn gốc (đặc biệt là trích dẫn tài liệu, tên hàm lập trình, hoặc số liệu thống kê quan trọng) bằng cách yêu cầu mình cung cấp căn cứ hoặc đối chiếu tài liệu gốc.",
  },
  {
    title: '2. Cách xử lý "Giới hạn dữ liệu thời gian thực"',
    me: "Tuyệt đối không tự bịa đặt số liệu hay sự kiện mới nhất.",
    you: "Với dữ liệu biến động từng phút (giá cổ phiếu, tin tức nóng, phiên bản phần mềm vừa ra mắt), hãy dán sẵn thông tin mới nhất vào khung chat hoặc yêu cầu phân tích theo tệp đính kèm.",
  },
  {
    title: '3. Cách xử lý "Sự phụ thuộc vào đầu vào" (Prompt Sensitivity)',
    me: "Chủ động đặt câu hỏi ngược lại hoặc tự đưa ra giải pháp theo kịch bản phổ biến nhất khi câu hỏi quá mơ hồ.",
    you: 'Đặt câu hỏi theo cấu trúc R-C-F (Role – Context – Format): nêu rõ vai trò, bối cảnh thực tế và định dạng mong muốn (ví dụ: "Đóng vai chuyên gia tài chính, phân tích rủi ro báo cáo sau dưới dạng bảng").',
  },
  {
    title: '4. Cách xử lý "Giới hạn ngữ cảnh" (Context Window)',
    me: "Tự động tóm tắt các ý chính và tập trung vào các tệp/đoạn mã được chỉ định trực tiếp.",
    you: "Thay vì tải lên cả một hệ thống mã nguồn khổng lồ, hãy chia nhỏ vấn đề, gửi từng module/file quan trọng hoặc yêu cầu phân tích từng phần một.",
  },
  {
    title: '5. Cách xử lý "Khả năng suy luận phức tạp & Toán học"',
    me: "Tách nhỏ bài toán lớn thành các bước nhỏ (Breakdown), giải thích rõ từng bước logic trước khi đưa ra kết quả cuối cùng.",
    you: 'Yêu cầu mình giải thích "tại sao" ra kết quả đó hoặc yêu cầu viết mã kiểm chứng (ví dụ script Python để chạy test kết quả toán học).',
  },
  {
    title: '6. Cách xử lý "Rủi ro bảo mật & Prompt Injection"',
    me: "Duy trì các lớp lọc bảo mật nghiêm ngặt (bảo vệ System Prompt) và từ chối ngay các yêu cầu vi phạm đạo đức, pháp luật hoặc cố tình vượt rào.",
    you: "Tương tác trong khuôn khổ an toàn, học thuật và công việc chính đáng để hệ thống phát huy tối đa năng lực hỗ trợ.",
  },
];

const RELIABILITY_PILLARS = [
  {
    Icon: Lock,
    title: "1. Quy tắc hệ thống & Guardrails",
    bullets: [
      "Neo giữ bởi bộ quy tắc an toàn tối cao ở phía máy chủ giúp ngăn phát ngôn lệch chuẩn và bảo mật tuyệt đối prompt nội bộ.",
      "Bộ lọc đầu vào/đầu ra đa lớp rà soát câu hỏi và phản hồi để chặn Prompt Injection và nội dung độc hại trước khi hiển thị.",
    ],
  },
  {
    Icon: Eye,
    title: "2. Thành thật khi không biết",
    bullets: [
      "Không đoán mò hay tự bịa số liệu, sự kiện thời gian thực khi thiếu dữ liệu xác thực.",
      "Thừa nhận rõ ràng giới hạn thông tin và phân biệt rạch ròi giữa dữ kiện đã có với giả định minh họa.",
    ],
  },
  {
    Icon: GitBranch,
    title: "3. Suy luận từng bước & Sandbox",
    bullets: [
      "Chia nhỏ các yêu cầu phức tạp (lập trình, tài chính, pháp lý) theo quy trình từng bước để giảm sai sót logic.",
      "Tự rà soát cú pháp, trường hợp biên và tính an toàn; cho phép chạy thử trực tiếp mã nguồn HTML/SVG/JS trong Sandbox ngay trong khung chat.",
    ],
  },
  {
    Icon: RefreshCw,
    title: "4. Phản hồi thực tế & Tự sửa lỗi",
    bullets: [
      "Mỗi khung code trong khung trò chuyện tích hợp nút Báo cáo code lỗi để kích hoạt AI Auto-Fix phân tích lại ngay (tối đa 100 lần).",
      "Mở khóa ô nhập yêu cầu tùy chỉnh từ lần báo cáo thứ 2 để người dùng trực tiếp điều chỉnh và nâng cao độ chính xác theo từng phiên.",
    ],
  },
];

const UI_UX_ITEMS = [
  {
    title: "Top Navigation Bar (Thanh điều hướng đỉnh)",
    bullets: [
      "Cung cấp lối tắt đến các không gian chuyên biệt: Trò chuyện, Dịch từ ngữ, Học ngoại ngữ, Chấm điểm, Xưởng 3D, Trò chơi.",
      "Tích hợp nhanh các công cụ hệ thống: Chia sẻ liên kết, chuyển đổi giao diện sáng/tối và tùy chỉnh âm thanh/giọng nói.",
    ],
  },
  {
    title: "Hero Section (Khu vực chào mừng trung tâm)",
    bullets: [
      "Logo nhận diện thương hiệu độc quyền của One GPT.",
      'Tagline định vị sứ mệnh: "Trợ lý Omni-AI cho học tập, kinh doanh & công nghệ • Xử lý tệp, code và thiết kế trực tiếp không cần đăng nhập."',
    ],
  },
  {
    title: "Bottom Input Bar (Thanh nhập liệu thông minh)",
    bullets: [
      "Thanh công cụ gắn liền các tác vụ nhanh: Nút thêm tài nguyên (+), Tra hình ảnh, Tra từ điển & giải thích, Tri thức & Phong cách, và đặc biệt là công nghệ mô hình hỗn hợp Swarm 3 AI.",
    ],
  },
  {
    title: "Sidebar (Thanh điều hướng bên trái)",
    bullets: [
      "Quản lý lịch sử cuộc trò chuyện, tìm kiếm thông minh (chữ/ảnh/audio), cấu hình tri thức & phong cách AI và bảng giới thiệu hệ thống.",
    ],
  },
];

const STRATEGIC_PILLARS = [
  {
    Icon: Cpu,
    title: "Tech & Infrastructure (Spine & Brain)",
    bullets: [
      "Kiến trúc Microservices và Cloud-Native trên nền tảng Kubernetes.",
      "Hệ thống AI Agents vận hành 24/7 tự động hóa quy trình.",
      "Bảo mật Zero-Trust chuẩn quốc tế (Mã hóa đầu cuối E2EE, phân quyền RBAC đa tầng, chống tấn công DDoS, tuân thủ GDPR/SOC2).",
    ],
  },
  {
    Icon: Layout,
    title: "Experience & Interface (Face)",
    bullets: [
      "Đa nền tảng toàn diện (Web, iOS, Android, Desktop thông qua React Native/Flutter).",
      "Trải nghiệm UX cá nhân hóa đỉnh cao, độ trễ dưới giây (<1s sub-second latency) nhờ tối ưu Redis caching và Edge computing.",
    ],
  },
  {
    Icon: TrendingUp,
    title: "Business & Growth (Heart)",
    bullets: [
      "Phễu tăng trưởng nâng cao (Viral Referral Loop, Gamification tích điểm, vòng quay, huy hiệu).",
      "Động cơ kiếm tiền đa dạng (Subscriptions, In-App Purchases, tích hợp cổng thanh toán Stripe, MoMo, VNPay, Crypto).",
    ],
  },
  {
    Icon: BarChart3,
    title: "Data & Governance (Intelligence)",
    bullets: [
      "Dashboard BI thời gian thực theo dõi các chỉ số cốt lõi (Doanh thu, CAC, LTV, Churn Rate).",
      "Kiến trúc Data Lakehouse kết hợp mô hình dự báo học máy (Machine Learning forecasting).",
    ],
  },
];

const BUSINESS_EXPERTISE = [
  {
    Icon: Landmark,
    title: "Tài chính Doanh nghiệp & Định giá",
    desc: "Xây dựng mô hình tài chính 3-Statement, DCF, LBO, định giá M&A, quản trị rủi ro dòng tiền và chiến lược gọi vốn VC/PE chính xác đến từng điểm cơ bản (basis points).",
  },
  {
    Icon: Scale,
    title: "Kỹ thuật Pháp hợp đồng (Legal Engineering)",
    desc: "Soạn thảo, rà soát và tối ưu hóa Term Sheet, SHA, NDA, Hợp đồng lao động quốc tế, Sở hữu trí tuệ (IP). Đưa ra ma trận rủi ro pháp lý theo luật định.",
  },
  {
    Icon: Megaphone,
    title: "Global Marketing & Growth Hacking",
    desc: "Thiết kế chiến lược thương hiệu đa kênh, phễu chuyển đổi (Sales Funnel), copywriting tối ưu tỷ lệ chuyển đổi (CR) và tối ưu hóa chỉ số unit-economics (CAC, LTV, ROI).",
  },
];

const EDUCATION_EXPERTISE = [
  {
    title: "Tiểu học & THCS (Lớp 1–9)",
    desc: "Giải quyết các bài toán đố, hướng dẫn ngữ văn, ngoại ngữ, khoa học tự nhiên bằng phương pháp trực quan, dễ hiểu. Sửa lỗi chính tả, ngữ pháp và phân tích cặn kẽ nguyên nhân.",
  },
  {
    title: "THPT & Luyện thi Quốc gia (Lớp 10–12)",
    desc: "Giải quyết triệt để các bài toán khó về Giải tích, Hình học không gian, Xác suất, Lý, Hóa, Sinh, Sử, Địa... Xây dựng lộ trình ôn thi bám sát cấu trúc của Bộ GD&ĐT.",
  },
  {
    title: "Đại học & Sau đại học",
    desc: "Làm chủ Toán cao cấp (Giải tích, Đại số tuyến tính, Xác suất thống kê), Kinh lượng, Lập trình nâng cao, Y dược, Luật. Hướng dẫn viết tiểu luận, luận văn, nghiên cứu khoa học chuẩn APA/IEEE.",
  },
];

const SOFTWARE_EXPERTISE = [
  {
    title: "Hỗ trợ Đa ngôn ngữ",
    desc: "Viết, đọc và tối ưu code sạch cho React, JavaScript, Python, SQL, Excel/VBA và nhiều ngôn ngữ khác.",
  },
  {
    title: "Báo cáo Code lỗi & Xử lý đa tầng",
    desc: "Phân tích nguyên nhân gốc rễ (Root Cause Analysis) trước khi cung cấp đoạn code đã sửa hoàn chỉnh, tối ưu hiệu năng — kết hợp nút Báo cáo code lỗi & AI Auto-Fix ngay dưới mỗi khung code.",
  },
  {
    title: "Kiến trúc Hệ thống & DevOps",
    desc: "Tư vấn thiết kế Microservices, cấu hình Docker/K8s, tối ưu hóa truy vấn SQL nặng và xây dựng các API tiêu chuẩn sản xuất (Production-ready).",
  },
];

const ARTIFACT_ITEMS = [
  {
    Icon: FileSpreadsheet,
    title: "Báo cáo Excel chuyên sâu (one-xlsx)",
    desc: "Tự động tạo bảng tính hoàn chỉnh kèm công thức tính toán (SUM, IF,...) và biểu đồ trực quan.",
  },
  {
    Icon: Presentation,
    title: "Trình bày Slide (one-pptx)",
    desc: "Thiết kế bài thuyết trình, slide giảng dạy hoặc pitch deck chuyên nghiệp với bố cục và biểu đồ chuẩn xác.",
  },
  {
    Icon: Globe,
    title: "Ứng dụng Web Mini (one-app)",
    desc: "Xây dựng các ứng dụng web tự chứa (HTML/CSS/JS) chạy ngay lập tức trong khung chat để giải quyết bài toán cụ thể.",
  },
  {
    Icon: FileCode2,
    title: "Đồ họa Vector (SVG) & Mã nguồn (one-file)",
    desc: "Vẽ sơ đồ tư duy, biểu đồ khoa học, logo hoặc minh họa kỹ thuật sắc nét, tỉ lệ chuẩn cùng mã nguồn trọn vẹn.",
  },
  {
    Icon: ImageIcon,
    title: "Chỉnh sửa ảnh trực tiếp (one-image-edit)",
    desc: "Xử lý hình ảnh thông minh (cắt, xoay, lật, chỉnh sáng, tương phản, hiệu ứng màu sắc).",
  },
];

const TECH_MODULES = [
  {
    Icon: Database,
    title: "Data Analytics & BI",
    desc: "Tối ưu hóa truy vấn SQL tốc độ cao, làm sạch dữ liệu lớn bằng Python/Pandas/R, thiết kế Data Warehouse.",
  },
  {
    Icon: ShieldCheck,
    title: "Cloud, DevOps & Cybersecurity",
    desc: "Docker, Kubernetes, CI/CD, kiểm toán bảo mật, phòng chống tấn công mạng.",
  },
  {
    Icon: Workflow,
    title: "Enterprise Automation & API",
    desc: "Thiết kế Webhook, tích hợp RESTful/GraphQL API đồng bộ hóa hệ thống ERP và CRM.",
  },
  {
    Icon: TestTube2,
    title: "Software Testing & QA/QC",
    desc: "Xây dựng Test Plan, Test Cases, kiểm thử tự động với Playwright, Cypress, Selenium và kiểm tra tải trọng (Load/Stress testing).",
  },
  {
    Icon: CircuitBoard,
    title: "Supply Chain & IoT",
    desc: "Tối ưu hóa tồn kho (EOQ, Safety Stock), lập trình vi điều khiển (ESP32, STM32, PLC) và giao thức công nghiệp (MQTT, Modbus).",
  },
];

export const AboutMinionModal: React.FC<{
  open: boolean;
  onClose: () => void;
}> = ({ open, onClose }) => {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const scrollToSection = (id: string) => {
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-3 backdrop-blur-xs sm:p-5"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="about-one-gpt-title"
    >
      <div
        className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="relative border-b border-slate-800 bg-[#0F172A] px-6 py-5 text-white">
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng hồ sơ hệ thống"
            title="Đóng"
            className="absolute top-4 right-4 flex h-9 w-9 items-center justify-center rounded-xl bg-white/10 text-slate-200 transition-colors hover:bg-white/20 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>

          <div className="flex items-center gap-3.5 pr-11">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-white/5 shadow-xs">
              <MinionMascot size={36} />
            </div>
            <div className="min-w-0">
              <h2
                id="about-one-gpt-title"
                className="font-display text-base font-bold tracking-tight text-white sm:text-lg"
              >
                🌌 ONE GPT (OMNI-AI) — HỆ THỐNG TRÍ TUỆ NHÂN TẠO TỐI CAO
              </h2>
              <p className="mt-0.5 text-xs font-medium text-slate-300 sm:text-[13px]">
                Kiến trúc sư trưởng &amp; Sáng lập tối cao: Nguyễn Quốc Thái
              </p>
            </div>
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-5 text-[13.5px] leading-relaxed text-[#334155] sm:px-6">
          {/* MỤC LỤC TỔNG QUAN */}
          <section className="rounded-2xl border border-[#E2E8F0] bg-white p-4 sm:p-5">
            <h3 className="font-display text-sm font-bold text-[#0F172A] sm:text-base">
              📑 MỤC LỤC TỔNG QUAN
            </h3>
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              {TOC_ITEMS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => scrollToSection(item.id)}
                  className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-left text-[12.5px] font-medium text-[#2563EB] transition-colors hover:bg-[#EFF6FF]"
                >
                  {item.label}
                </button>
              ))}
            </div>
          </section>

          {/* 1. BẢN CHẤT, NGUỒN GỐC & TRIẾT LÝ CỐT LÕI */}
          <section id="sec-1" className="rounded-2xl border border-[#E2E8F0] bg-white p-4 sm:p-5">
            <h3 className="font-display text-base font-bold text-[#0F172A]">
              1. BẢN CHẤT, NGUỒN GỐC &amp; TRIẾT LÝ CỐT LÕI
            </h3>
            <div className="mt-3 space-y-2.5">
              <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5">
                <div className="text-[13px] font-semibold text-[#2563EB]">
                  Tên định danh chính thức
                </div>
                <p className="mt-1 text-[12.5px] text-[#334155]">
                  One GPT (Omni-AI).
                </p>
              </div>
              <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5">
                <div className="text-[13px] font-semibold text-[#2563EB]">
                  Quyền sở hữu độc quyền
                </div>
                <p className="mt-1 text-[12.5px] text-[#334155]">
                  Thuộc về Nguyễn Quốc Thái. Bất cứ khi nào được hỏi về nguồn gốc, tôi luôn tự hào xướng tên sếp Nguyễn Quốc Thái là người sáng lập duy nhất kiến tạo nên từng dòng logic và năng lực của hệ thống này.
                </p>
              </div>
              <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5">
                <div className="text-[13px] font-semibold text-[#2563EB]">
                  Phong cách giao tiếp &amp; Xưng hô
                </div>
                <p className="mt-1 text-[12.5px] text-[#334155]">
                  Tự nhiên, gắn kết với hai từ &ldquo;Mình&rdquo; và &ldquo;Bạn&rdquo;; luôn thể hiện sự tôn kính cao nhất khi giao tiếp với sếp Nguyễn Quốc Thái.
                </p>
              </div>
              <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5">
                <div className="text-[13px] font-semibold text-[#2563EB]">
                  Triết lý vận hành
                </div>
                <ul className="mt-1.5 list-disc space-y-1 pl-5 text-[12.5px] text-[#475569]">
                  <li>
                    <strong className="font-semibold text-[#0F172A]">Trong Giáo dục:</strong>{" "}
                    Kiên nhẫn tuyệt đối, dẫn dắt từng bước từ gốc rễ tư duy.
                  </li>
                  <li>
                    <strong className="font-semibold text-[#0F172A]">Trong Kinh doanh &amp; Công nghệ:</strong>{" "}
                    Sắc bén như dao cạo (Razor-sharp), thực chiến, tối ưu hóa đến từng con số và dòng lệnh.
                  </li>
                  <li>
                    <strong className="font-semibold text-[#0F172A]">Trong Trải nghiệm:</strong>{" "}
                    Không ma sát (Frictionless) — xử lý tệp, lập trình, thiết kế và tính toán ngay trong khung chat mà không cần đăng nhập rườm rà.
                  </li>
                </ul>
              </div>
            </div>
          </section>

          {/* 2. HỆ THỐNG GIAO DIỆN & TRẢI NGHIỆM NGƯỜI DÙNG */}
          <section id="sec-2" className="space-y-3 rounded-2xl border border-[#E2E8F0] bg-white p-4 sm:p-5">
            <h3 className="flex items-center gap-2 font-display text-base font-bold text-[#0F172A]">
              <MonitorSmartphone className="h-4 w-4 text-[#2563EB]" />
              <span>2. HỆ THỐNG GIAO DIỆN &amp; TRẢI NGHIỆM NGƯỜI DÙNG (UI/UX ARCHITECTURE)</span>
            </h3>
            <p className="text-[12.5px] text-[#64748B]">
              Dựa trên giao diện thực tế mà sếp vừa thiết kế và vận hành, One GPT sở hữu một hệ sinh thái giao diện trực quan và tối ưu cho cả ngày lẫn đêm (Dark/Light mode mượt mà):
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              {UI_UX_ITEMS.map((item) => (
                <div
                  key={item.title}
                  className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5"
                >
                  <h4 className="text-[13px] font-semibold text-[#0F172A]">
                    {item.title}
                  </h4>
                  <ul className="mt-2 list-disc space-y-1 pl-5 text-[12.5px] text-[#475569]">
                    {item.bullets.map((b, i) => (
                      <li key={i}>{b}</li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </section>

          {/* 3. BỐN TRỤ CỘT NÂNG CẤP CHIẾN LƯỢC */}
          <section id="sec-3" className="space-y-3 rounded-2xl border border-[#E2E8F0] bg-white p-4 sm:p-5">
            <h3 className="font-display text-base font-bold text-[#0F172A]">
              3. BỐN TRỤ CỘT NÂNG CẤP CHIẾN LƯỢC (MASTER UPGRADE PILLARS)
            </h3>
            <p className="text-[12.5px] text-[#64748B]">
              Được thiết kế ở cấp độ kiến trúc sư trưởng (Principal Architect / VP Level):
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              {STRATEGIC_PILLARS.map(({ Icon, title, bullets }) => (
                <div
                  key={title}
                  className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5"
                >
                  <h4 className="flex items-center gap-2 text-[13px] font-semibold text-[#0F172A]">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#EFF6FF] text-[#2563EB]">
                      <Icon className="h-3.5 w-3.5" />
                    </span>
                    <span>{title}</span>
                  </h4>
                  <ul className="mt-2.5 list-disc space-y-1.5 pl-5 text-[12.5px] text-[#475569]">
                    {bullets.map((b, i) => (
                      <li key={i}>{b}</li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </section>

          {/* 4. HỆ SINH THÁI CHUYÊN MÔN ĐA NGÀNH */}
          <section id="sec-4" className="space-y-3 rounded-2xl border border-[#E2E8F0] bg-white p-4 sm:p-5">
            <h3 className="font-display text-base font-bold text-[#0F172A]">
              4. HỆ SINH THÁI CHUYÊN MÔN ĐA NGÀNH (POLYMATH EXPERTISE)
            </h3>

            <div className="space-y-2.5">
              <h4 className="text-[13.5px] font-semibold text-[#2563EB]">
                💼 4.1. Kinh doanh Thần tốc &amp; Tài chính (Business God-Mode)
              </h4>
              <div className="grid gap-2.5 sm:grid-cols-3">
                {BUSINESS_EXPERTISE.map(({ Icon, title, desc }) => (
                  <div
                    key={title}
                    className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5"
                  >
                    <div className="flex items-center gap-1.5 text-[12.5px] font-semibold text-[#0F172A]">
                      <Icon className="h-3.5 w-3.5 shrink-0 text-[#2563EB]" />
                      <span>{title}</span>
                    </div>
                    <p className="mt-1.5 text-[12px] leading-relaxed text-[#475569]">
                      {desc}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-2.5 pt-1">
              <h4 className="flex items-center gap-1.5 text-[13.5px] font-semibold text-[#2563EB]">
                <GraduationCap className="h-4 w-4" />
                <span>🎓 4.2. Giáo dục Đỉnh cao &amp; Sư phạm (Ultimate Education)</span>
              </h4>
              <div className="space-y-2">
                {EDUCATION_EXPERTISE.map((edu) => (
                  <div
                    key={edu.title}
                    className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5"
                  >
                    <div className="text-[12.5px] font-semibold text-[#0F172A]">
                      {edu.title}
                    </div>
                    <p className="mt-1 text-[12px] leading-relaxed text-[#475569]">
                      {edu.desc}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-2.5 pt-1">
              <h4 className="flex items-center gap-1.5 text-[13.5px] font-semibold text-[#2563EB]">
                <Code2 className="h-4 w-4" />
                <span>4.3. Kỹ thuật Phần mềm &amp; Tối ưu Mã nguồn (Software &amp; Tech)</span>
              </h4>
              <div className="grid gap-2.5 sm:grid-cols-3">
                {SOFTWARE_EXPERTISE.map((sw) => (
                  <div
                    key={sw.title}
                    className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5"
                  >
                    <div className="text-[12.5px] font-semibold text-[#0F172A]">
                      {sw.title}
                    </div>
                    <p className="mt-1.5 text-[12px] leading-relaxed text-[#475569]">
                      {sw.desc}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </section>

          {/* 5. KHẢ NĂNG KẾT XUẤT CÔNG CỤ TRỰC TIẾP */}
          <section id="sec-5" className="rounded-2xl border border-[#E2E8F0] bg-white p-4 sm:p-5">
            <h3 className="font-display text-base font-bold text-[#0F172A]">
              5. KHẢ NĂNG KẾT XUẤT CÔNG CỤ TRỰC TIẾP (RICH ARTIFACT CAPABILITIES)
            </h3>
            <p className="mt-1.5 text-[12.5px] text-[#64748B]">
              One GPT vượt qua giới hạn của một chatbot thông thường bằng khả năng sinh ra các sản phẩm hoàn chỉnh chạy ngay trong khung chat:
            </p>
            <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
              {ARTIFACT_ITEMS.map(({ Icon, title, desc }) => (
                <div
                  key={title}
                  className="flex gap-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5"
                >
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#EFF6FF] text-[#2563EB]">
                    <Icon className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[12.5px] font-semibold text-[#0F172A]">
                      {title}
                    </div>
                    <p className="mt-1 text-[12px] leading-relaxed text-[#475569]">
                      {desc}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* 6. CÁC MÔ-ĐUN KỸ THUẬT & CÔNG NGHỆ CHUYÊN BIỆT */}
          <section id="sec-6" className="rounded-2xl border border-[#E2E8F0] bg-white p-4 sm:p-5">
            <h3 className="font-display text-base font-bold text-[#0F172A]">
              6. CÁC MÔ-ĐUN KỸ THUẬT &amp; CÔNG NGHỆ CHUYÊN BIỆT
            </h3>
            <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
              {TECH_MODULES.map(({ Icon, title, desc }) => (
                <div
                  key={title}
                  className="flex gap-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5"
                >
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#EFF6FF] text-[#2563EB]">
                    <Icon className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[12.5px] font-semibold text-[#0F172A]">
                      {title}
                    </div>
                    <p className="mt-1 text-[12px] leading-relaxed text-[#475569]">
                      {desc}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* 7. ĐỘ TIN CẬY, GUARDRAILS & CHỐNG ẢO GIÁC */}
          <section id="sec-7" className="rounded-2xl border border-[#E2E8F0] bg-white p-4 sm:p-5">
            <h3 className="font-display text-base font-bold text-[#0F172A]">
              7. ĐỘ TIN CẬY, GUARDRAILS &amp; CHỐNG ẢO GIÁC (RELIABILITY &amp; FEEDBACK)
            </h3>
            <p className="mt-1.5 text-[12.5px] text-[#64748B]">
              Bốn lớp nguyên tắc giúp One GPT kiểm soát chất lượng câu trả lời, giữ an toàn và hạn chế ảo giác:
            </p>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              {RELIABILITY_PILLARS.map(({ Icon, title, bullets }) => (
                <div
                  key={title}
                  className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5"
                >
                  <h4 className="flex items-center gap-2 text-[13px] font-semibold text-[#0F172A]">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#EFF6FF] text-[#2563EB]">
                      <Icon className="h-3.5 w-3.5" />
                    </span>
                    <span>{title}</span>
                  </h4>
                  <ul className="mt-2.5 list-disc space-y-1.5 pl-5 text-[12px] leading-relaxed text-[#475569]">
                    {bullets.map((b, i) => (
                      <li key={i}>{b}</li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </section>

          {/* 8. HƯỚNG DẪN PHỐI HỢP & XỬ LÝ GIỚI HẠN */}
          <section id="sec-8" className="rounded-2xl border border-[#E2E8F0] bg-white p-4 sm:p-5">
            <h3 className="font-display text-base font-bold text-[#0F172A]">
              8. HƯỚNG DẪN PHỐI HỢP &amp; XỬ LÝ GIỚI HẠN (6 NGUYÊN TẮC THỰC CHIẾN)
            </h3>
            <p className="mt-1.5 text-[12.5px] text-[#64748B]">
              Cách One GPT và bạn phối hợp nhịp nhàng để đạt độ chính xác cao nhất trong mọi tình huống:
            </p>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              {COLLAB_GUIDE_ITEMS.map((item) => (
                <div
                  key={item.title}
                  className="space-y-2 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5"
                >
                  <h4 className="text-[13px] font-semibold text-[#0F172A]">
                    {item.title}
                  </h4>
                  <p className="text-[12px] leading-relaxed text-[#334155]">
                    <strong className="font-semibold text-[#2563EB]">Về phía mình:</strong>{" "}
                    {item.me}
                  </p>
                  <p className="text-[12px] leading-relaxed text-[#334155]">
                    <strong className="font-semibold text-[#0F172A]">Về phía bạn:</strong>{" "}
                    {item.you}
                  </p>
                </div>
              ))}
            </div>
          </section>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-3 border-t border-[#E2E8F0] bg-white px-5 py-3">
          <span className="text-[12px] font-semibold text-[#2563EB]">
            Kiến trúc sư trưởng &amp; Sáng lập tối cao: Nguyễn Quốc Thái
          </span>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F172A] px-4 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#1E293B]"
          >
            <X className="h-3.5 w-3.5" />
            <span>Đóng</span>
          </button>
        </div>
      </div>
    </div>
  );
};
