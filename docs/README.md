# Tài liệu dự án TOX

Thư mục này chứa toàn bộ tài liệu của dự án.

```
docs/
├── spec/           # Yêu cầu của dự án (chức năng, phi chức năng, user story)
├── architecture/   # Kiến trúc của dự án (cấu trúc code, quyết định kỹ thuật)
├── conventions/    # Quy ước làm việc (đặt tên branch, commit)
├── tasks/          # Kế hoạch triển khai từng tính năng (danh sách task theo phase)
└── design/         # Phong cách thiết kế giao diện (design system)
```

## Tài liệu chính

- [Yêu cầu ban đầu](./spec/yeu-cau-ban-dau.md)
- [Kiến trúc v1 (đề xuất)](./architecture/v1.md)
- [Tổng quan code hiện có](./architecture/overview.md)
- [Thiết kế xác thực (đăng ký, đăng nhập, quên mật khẩu)](./architecture/auth.md)
- [Task triển khai xác thực](./tasks/auth.md)
- [Thiết kế chat với trợ lý AI](./superpowers/specs/2026-12-03-chat-ai-design.md)
- [Task triển khai chat với trợ lý AI](./tasks/ai.md)
- [Thiết kế trang admin tạo đề thi](./superpowers/specs/2026-12-14-cms-tao-de-thi-design.md)
- [Task triển khai trang admin tạo đề thi](./tasks/exam.md)
- [Deploy lên VPS (Docker Compose, Caddy, CI/CD)](../deploy/README.md)
- [Design system (phong cách thiết kế)](./design/README.md)
- [Quy ước Git: tên branch, commit theo Conventional Commits 1.0.0](./conventions/git.md)
