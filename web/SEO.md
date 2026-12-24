# Để người ta tìm ra Daily English

App là một trang duy nhất sau dấu `#`, nên máy tìm kiếm chỉ thấy một địa chỉ và một khung rỗng. Vì vậy mỗi lần build còn tạo thêm trang thật, đọc được mà không cần mở app. App không tải gì thêm.

## Build tạo ra gì

`sitePages()` trong `vite.config.ts` gọi `src/site/index.ts`:

| File trong `dist/` | Là gì |
|---|---|
| `mau-cau/<địa chỉ>/index.html` | mỗi mẫu câu một trang: nghĩa, cách dùng, câu ví dụ, chỗ hay sai, nút vào đúng mẫu đó trong app |
| `mau-cau/index.html` | danh sách, xếp theo điều muốn nói |
| `sitemap.xml` | trang chủ, danh sách, mọi trang mẫu câu |
| `index.html` | thêm JSON-LD và đoạn chữ cho nơi không chạy JavaScript |

- Nội dung lấy từ `src/content/`: sửa mẫu câu thì trang đổi theo ở lần deploy sau.
- Viết tay chỉ có `src/site/framePages.ts`: nhóm, địa chỉ, tiêu đề.
- "Hay sai chỗ này" chọn từ `slips` của các bài có mẫu đó. Lỗi chỉ sai thì (*have to* thay vì *had to*) bị bỏ, vì đứng một mình thì nó đúng.
- Trang dùng chính file CSS của app, cộng `src/site/page.css`. Đổi tên class trong `src/index.css` mà trang còn dùng thì `site.test.ts` báo.
- Nút nghe là giọng của trình duyệt, như trong app. Máy không có giọng thì không hiện nút.

## Khi sửa

- **Địa chỉ đã đăng thì đừng đổi.** GitHub Pages không chuyển hướng được, đổi là mất trang.
- Tiêu đề: chữ người ta hay gõ, khoảng 60 ký tự. Không hứa quá, không nhồi từ khóa, không bịa đánh giá hay số người dùng.
- `old-links.txt` không được có gì dưới `mau-cau`.

## Chủ dự án làm một lần, sau khi deploy

1. Search Console, trang `https://dailyenglish.qzz.io/` → Sitemaps → gửi lại `sitemap.xml`. Rồi "Kiểm tra URL" → "Yêu cầu lập chỉ mục" cho `/mau-cau/` và vài mẫu.
2. Bing Webmaster Tools: gửi lại cùng địa chỉ đó.
3. Sau vài tuần xem Hiệu suất: mẫu nào có người tìm thì viết thêm cho mẫu đó.

`robots.txt` có thêm sitemap của Daily Listening, vì hai app chung tên miền mà chỉ `robots.txt` ở gốc được đọc. Bản đang chạy còn có đoạn Cloudflare tự chèn (chặn bot lấy dữ liệu huấn luyện AI), không nằm trong repo này.
