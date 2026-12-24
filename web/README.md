# Daily English

Dịch câu tiếng Việt đời thường sang tiếng Anh, để các mẫu câu hay gặp bật ra không cần nghĩ. Chạy hẳn trong trình duyệt, không cần máy chủ.

- `npm run dev`: http://localhost:4300
- `npx tsc -b && npx oxlint && npx vitest run && npm run build`: kiểm tra trước khi giao

## Chỗ nào có gì

- `src/content/`: 72 mẫu câu (`frames.ts`, mỗi mẫu 4 câu ngắn) và 31 đoạn văn theo 4 cấp (`level1.ts` … `level4.ts`). `{a|b|}` trong một câu mẫu là các cách nói đều đúng. `content.test.ts` soát mọi câu: đừng sửa bài mà không chạy nó.
- `src/core/grade.ts`: chấm không cần AI. Đúng khi trùng một đáp án; sai khi trúng lỗi hay gặp đã ghi trong bài; còn lại nói thật là chưa chắc. `aiGrade.ts` chỉ được gọi cho phần còn lại đó, khi người học bấm Kiểm tra.
- `src/core/progress.ts`, `plan.ts`: lịch ôn và buổi học mỗi ngày (hàm thuần, có test).
- `src/core/ai/`: chép từ Nghe Nối Âm bằng `scripts/pull-shared.mjs`. Sửa ở bên đó, đừng sửa ở đây. Key AI nằm ở `nghe-noi-am-device:ai-config`, dùng chung với Nghe Nối Âm khi hai app cùng địa chỉ.
- Dữ liệu của app nằm ở localStorage, tiền tố `dich-cau:`. Chưa đồng bộ giữa các máy.
