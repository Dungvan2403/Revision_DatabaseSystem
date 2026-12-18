# Revision_DatabaseSystem

Kho ôn tập trắc nghiệm môn **Hệ cơ sở dữ liệu (CO2013 — HCMUT)** gồm ngân hàng câu hỏi dạng JSON (kèm hình vẽ TikZ LaTeX) và ứng dụng web Node.js thuần để luyện tập trực tiếp trên trình duyệt.

## Cấu trúc thư mục

```text
Revision_DatabaseSystem/
├── quiz-bank/                 # Ngân hàng câu hỏi & hình ảnh minh họa
│   ├── index.json             # Danh mục các chương
│   ├── schema.json            # JSON Schema chuẩn hóa dữ liệu câu hỏi
│   ├── data/                  # Dữ liệu câu hỏi tách theo từng chương (4A_SQL.json, ...)
│   ├── tikz/                  # Mã nguồn TikZ LaTeX và script build_tikz.ps1
│   └── assets/                # Ảnh PNG 220 DPI đã biên dịch từ TikZ
└── quiz-web/                  # Ứng dụng web trắc nghiệm (Node.js thuần + HTML/CSS/JS)
    ├── package.json
    ├── server.js              # Backend API đọc trực tiếp từ ../quiz-bank
    └── public/                # Giao diện người dùng (index.html, styles.css, app.js, sql-highlight.js)
```

## Yêu cầu & Cách chạy

- **Yêu cầu:** Node.js `>= 18` (không cần cài `node_modules`).
- Khởi chạy ứng dụng:

```bash
cd quiz-web
npm start
```

Mở trình duyệt tại `http://localhost:3000`. Có thể đổi cổng bằng biến môi trường `PORT` (ví dụ `PORT=4000 node server.js`).

## Mở rộng thêm chương mới (4B, 5, 6, 7...)

1. Thêm tệp JSON câu hỏi vào `quiz-bank/data/<ChapterId>.json` theo đúng cấu trúc trong `quiz-bank/schema.json`.
2. (Tùy chọn) Thêm mã nguồn hình vẽ TikZ vào `quiz-bank/tikz/<ChapterId>/` và biên dịch ra PNG 220 DPI bằng PowerShell (cần `xelatex` và `pdftoppm`):
   ```powershell
   cd quiz-bank/tikz
   .\build_tikz.ps1 -Chapter <ChapterId>
   ```
3. Khai báo chương mới trong mảng `chapters` của `quiz-bank/index.json` — ứng dụng web sẽ tự động nhận diện mà không cần sửa mã nguồn `quiz-web/`.
