# CO2013 Quiz Bank (`quiz-bank/`)

Ngân hàng câu hỏi chuẩn hóa dạng JSON dành cho môn **Hệ cơ sở dữ liệu (CO2013 — HCMUT)**, thiết kế sẵn để kết nối trực tiếp vào ứng dụng web trắc nghiệm (React, Next.js, Vue hoặc HTML/JS thuần).

## Cấu trúc thư mục

- `index.json`: Manifest liệt kê tất cả các chương đã sẵn sàng để web tự động nạp (`fetch('./index.json')`).
- `schema.json`: Đặc tả JSON Schema cho 5 hình thức câu hỏi (`single_choice`, `multi_select`, `true_false`, `matching`, `short_answer`), hỗ trợ đầy đủ mã SQL và **hình ảnh cho cả đề bài (`prompt.images[]`) lẫn từng phương án đáp án (`options[].image`, `leftItems[].image`, `rightItems[].image`)**.
- `data/<chapter>.json`: Dữ liệu câu hỏi tách riêng theo từng chương (hiện có `4A_SQL.json`; dễ dàng thêm `4B_AdvancedSQL.json`, `5_Normalization.json`, `6_DataStorageIndexingStructures.json`, `7_DatabaseSecurity.json`).
- `tikz/<chapter>/*.tex`: Mã nguồn hình vẽ bài tập bằng TikZ LaTeX (sơ đồ lược đồ CSDL, bảng dữ liệu mẫu, đồ thị phân quyền, sơ đồ trigger...).
- `assets/<chapter>/*.png`: Hình ảnh PNG 220 DPI đã biên dịch sẵn từ TikZ; mọi trường `src` trong JSON đều dùng đường dẫn tương đối tính từ `quiz-bank/` (ví dụ `assets/4A_SQL/company_schema.png`).

## Biên dịch lại hình ảnh TikZ

Chạy từ PowerShell tại thư mục `quiz-bank/tikz/`:

```powershell
.\build_tikz.ps1 -Chapter 4A_SQL
```

Script sẽ dùng `xelatex` biên dịch từng tệp `.tex` trong `tikz/<Chapter>/` và dùng `pdftoppm -png -r 220 -singlefile` xuất ảnh PNG sắc nét vào `assets/<Chapter>/`.

## Cách nối vào trang web hiển thị (làm sau)

1. Đọc `index.json` để lấy danh sách chương (`chapters[]`).
2. Nạp từng chương theo `chapter.file` (ví dụ `data/4A_SQL.json`).
3. Khi render mỗi câu hỏi:
   - Hiển thị `prompt.text`, `prompt.code` (tô màu cú pháp nếu `language === "sql"`), và toàn bộ ảnh trong `prompt.images[]` (`<img src="${basePath}/${img.src}" alt="${img.alt}" />`).
   - Với `options[]` (hoặc `leftItems[]`/`rightItems[]`), hiển thị linh hoạt `text`, `code` và `image` nếu khác `null`.
   - Sau khi chấm bài, hiển thị `explanation.text`, `explanation.slideRef` và `explanation.trapNote` (nếu có).
