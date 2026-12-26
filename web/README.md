# Daily English

Dịch câu tiếng Việt đời thường sang tiếng Anh, để các mẫu câu hay gặp bật ra không cần nghĩ. Chạy hẳn trong trình duyệt, không cần máy chủ.

- `npm run dev`: http://localhost:4200 (cổng này Supabase đã cho phép đăng nhập, đừng đổi)
- `npx tsc -b && npx oxlint && npx vitest run && npm run build`: kiểm tra trước khi giao

## Chỗ nào có gì

- `src/content/`: 72 mẫu câu (`frames.ts`, mỗi mẫu 4 câu ngắn) và 131 đoạn văn theo 4 cấp, 10 chủ đề: 31 đoạn đầu ở `level1.ts` … `level4.ts`, 100 đoạn sau ở `themes/<chủ đề>.ts`. `{a|b|}` trong một câu mẫu là các cách nói đều đúng. `content.test.ts` soát mọi câu: đừng sửa bài mà không chạy nó.
- `src/core/grade.ts`: chấm không cần AI. Đúng khi trùng một đáp án; sai khi trúng lỗi hay gặp đã ghi trong bài; còn lại nói thật là chưa chắc. `aiGrade.ts` chỉ được gọi cho phần còn lại đó, khi người học bấm Kiểm tra. AI trả lời từng dòng (câu sửa trước, lý do sau) để màn hình hiện dần, không phải đợi hết.
- `src/core/explain.ts`: ghép mỗi chỗ sửa với lý do của nó, và tìm mẫu câu trong câu mẫu để tô màu. AI hay sửa nhiều chữ hơn số chỗ nó giải thích: `gather` (`grade.ts`) gom chữ theo từng lỗi AI nói, chỗ nào không có lời giải thích thì chỉ tô trong câu, không có ô riêng.
- AI yếu hay bắt oan, nên `aiGrade.ts` không tin hết: gửi kèm đáp án đúng gần nhất và lỗi app đã biết (`gradeRequest`); câu nào có sẵn trong đáp án thì giữ nguyên, dù AI đòi sửa (`spared`); lời giải thích về một chỗ không hề sửa thì bỏ (`real`); "thiếu ý" chỉ dùng khi người học bỏ sót ý, không dùng cho chữ dịch sai (`topicOf`). AI chép ra các chữ sai (`was_wrong`) chứ không tự phán đúng hay sai: hỏi thẳng thì model nhỏ hay nói "đúng" cho câu nó vừa sửa. Nó nói đúng mà viết lại gần hết câu thì app báo chưa chắc.
- Sai lần đầu thì chưa đưa đáp án ngay (`SessionPage.tsx`, bước `fix`): app chỉ nói sai ở đâu, lỗi loại gì (`spots`), người học tự sửa một lần rồi mới xem. Chỉ hỏi khi sai tối đa 3 chỗ (mấy chữ liền nhau tính một) và còn ít nhất nửa câu dùng được (`fixable`), không hỏi lúc "Dịch lại" vì đã thấy đáp án. Lần chấm đầu vẫn là lần được tính vào lịch ôn. Sửa trúng câu app đã biết thì không gọi AI lần nữa. Thoát ra giữa chừng thì `Session.open` giữ lại, lần sau vào vẫn được sửa tiếp. Tắt được trong Cài đặt ("Tự sửa trước khi xem đáp án", `settings.fix`, đi theo tài khoản).
- Bấm một câu đã thành tiếng Anh trong khung "Cả đoạn" (điện thoại: "Xem cả đoạn") hay ở trang kết quả thì dịch lại câu đó, xong quay về đúng chỗ đang làm (`revisit` / `resume` trong `plan.ts`, buổi đang dở nằm trong `Session.under`). Lần làm lại được ghi vào tiến độ như một lần dịch nữa, còn số câu và kết quả của buổi giữ nguyên.
- Câu hỏi nói tắt như người ta nói ("Hungry?", "Want some coffee?", bỏ *Are you / Do you / Have you* ở đầu) là đúng (`shortened`), kể cả khi AI đòi viết đủ.
- `src/core/saved.ts`: câu và bài người học lưu để xem lại (nút hình dấu trang, phím S), nằm ở Kho bài, mục "Đã lưu" (`#/da-luu`). Đi theo tài khoản, bỏ lưu ở máy này thì máy kia cũng bỏ. Lưu không đụng gì tới lịch ôn.
- `src/ui/Lessons.tsx`, `lessonView.ts`, `art.ts`: chọn cấp, chọn bài, tiến độ từng bài, hình của từng cấp và từng bài. Bài mới không có hình trong `art.ts` thì dùng hình quyển sách.
- `src/site/`: thứ Google và Zalo, Facebook đọc: mỗi mẫu câu một trang ở `/mau-cau/`, `sitemap.xml`, chữ trong `index.html`. Tạo lúc build, app không tải. Mẫu mới phải có một dòng trong `framePages.ts`, thiếu là build dừng. Xem [SEO.md](SEO.md).
- `src/core/progress.ts`, `plan.ts`: lịch ôn và buổi học mỗi ngày (hàm thuần, có test).
- `src/core/ai/` và `src/core/cloud/auth.ts`: chép từ Daily Listening (tên cũ: Nghe Nối Âm) bằng `scripts/pull-shared.mjs`. Sửa ở bên đó, đừng sửa ở đây. Key AI nằm ở `nghe-noi-am-device:ai-config`, dùng chung với Nghe Nối Âm khi hai app cùng địa chỉ.
- Dữ liệu của app nằm ở localStorage, tiền tố `dich-cau:`. Đăng nhập Google thì nó đi theo người học (`src/core/cloud/account.ts`): một dòng trong bảng `daily_english_sync` của Supabase (`supabase-migrations/20-create-daily-english-sync.sql`), gộp hai máy bằng `src/core/merge.ts`. Địa chỉ và publishable key lấy từ `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY` lúc build (`.env.local`); không có thì app không hiện phần tài khoản. Giao diện sáng tối, buổi đang dịch dở và key AI ở lại từng máy.
- `src/ui/Shell.tsx`: menu (thanh bên trái trên máy tính, thanh trên và tab dưới trên điện thoại) và lối sang Daily Listening. Màu, cỡ chữ, bo góc trong `src/index.css` lấy theo Nghe Nối Âm để hai app cùng một nhà. Từ 1700px trở lên, `--wide` phóng cả cột cho màn hình rộng.

## Thay cho trang cũ

- `.github/workflows/deploy.yml` ở gốc repo build thư mục này (key từ secrets `SUPABASE_URL`, `SUPABASE_ANON_KEY`), không build bản Angular trong `src/` nữa.
- `scripts/old-links.txt`: các địa chỉ của trang cũ. Lúc build, `old-links.mjs` tạo cho mỗi cái một trang nhỏ dẫn về trang chủ; địa chỉ lạ khác thì `public/404.html` dẫn về. Không bao giờ tạo gì dưới `/english-listening/`: repo khác phục vụ nó.
- `public/ngsw-worker.js`: gỡ service worker của trang cũ khỏi máy người học. Đừng xóa file này.
