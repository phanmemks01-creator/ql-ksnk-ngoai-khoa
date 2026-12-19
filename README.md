# Quản lý công việc KSNK · Bệnh viện Ngoại khoa 115 Nghệ An

Bản độc lập từ bangtichkhoaksnk-jpg/CONG_VIEC_DA_KHOA tại 38b0d601d3572cba89faaeb6ca30a24c2a39a2d6 (dpl_4ySs8XLsGWdWrSiHpac9s8m1Wpds). Trang chính /ngoai-khoa. Mã nội bộ general được giữ để tương thích với các hàm SQL.

Chỉ dùng Supabase zypjsflgvspxsdgsltjp. Kiểm tra hiện trạng trước khi cài. Với dự án trống, chạy lần lượt supabase/CAI_DAT.sql, supabase/preview_ngoai.sql và supabase/resource_workspace.sql. Không chạy lại bộ cài trên dữ liệu đang sử dụng.

Trên Vercel dùng Node.js 24. Cấu hình SUPABASE_URL theo .env.example, SUPABASE_SECRET_KEY của dự án đích và BOOTSTRAP_ADMIN_CODE ngẫu nhiên riêng tư. Không đưa khóa vào Git hoặc biến NEXT_PUBLIC. Đăng nhập admin lần đầu bằng mã khởi tạo, đổi mật khẩu, gỡ biến khởi tạo và triển khai lại.

Kiểm thử bằng npm ci, npm test, npm run test:preview và npm run build.
