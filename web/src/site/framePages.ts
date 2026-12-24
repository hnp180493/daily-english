// The static page of each structure: its address and its title in search results, in groups by what one wants to say.
// Written by hand; everything else on a page comes from src/content. An address is for good: GitHub Pages cannot redirect,
// so a changed one is a lost page. A new structure needs a line here or the build stops (site/index.ts groupsOf).
// Titles: what people type, in plain words. The Vietnamese first when that is what they would look for.

export interface FramePage {
  /** Frame id (content/frames.ts). */
  id: string;
  slug: string;
  title: string;
}
export interface FrameGroup {
  /** Anchor on the list page. */
  id: string;
  name: string;
  pages: readonly FramePage[];
}

const g = (id: string, name: string, ...rows: [id: string, slug: string, title: string][]): FrameGroup => ({ id, name, pages: rows.map(([f, slug, title]) => ({ id: f, slug, title })) });

export const FRAME_GROUPS: readonly FrameGroup[] = [
  g('ke-chuyen', 'Kể chuyện đã qua',
    ['used-to', 'used-to', 'Used to: hồi trước hay làm gì, giờ thì không'],
    ['while-when', 'was-doing-when', 'Was doing … when: đang làm gì thì có chuyện'],
    ['as-soon-as', 'as-soon-as', 'As soon as: vừa … là … liền'],
    ['by-the-time', 'by-the-time', 'By the time: tới lúc … thì đã …'],
    ['not-until', 'not-until', '“Mãi tới khi … mới” tiếng Anh nói sao? Not … until'],
    ['almost', 'almost-did', '“Suýt nữa thì” tiếng Anh nói sao? Almost'],
    ['end-up', 'end-up-doing', 'End up doing: rốt cuộc lại làm gì'],
    ['keep-doing', 'keep-doing', 'Keep doing: cứ làm hoài'],
    ['forget-to', 'forget-to-do', 'Forget to do hay forget doing: quên làm gì'],
    ['have-you-ever', 'have-you-ever', 'Have you ever: hỏi “bạn đã từng … chưa”']),
  g('bao-lau', 'Bao lâu rồi, mất bao lâu, hết giờ',
    ['been-doing', 'have-been-doing', 'Have been doing: làm gì được bao lâu rồi, for hay since'],
    ['its-been', 'its-been-since', 'It’s been … since: đã bao lâu rồi kể từ …'],
    ['not-yet', 'havent-done-yet', '“Chưa làm” tiếng Anh nói sao? Haven’t done … yet'],
    ['it-takes', 'it-takes-to-do', 'It takes: nói mất bao lâu để làm gì'],
    ['spend-doing', 'spend-time-doing', 'Spend time doing: bỏ thời gian làm gì'],
    ['run-out-of', 'run-out-of', 'Run out of: hết đồ, hết tiền, hết giờ']),
  g('du-tinh', 'Sắp làm, định làm, mong tới',
    ['about-to', 'be-about-to', 'Be about to: đang định làm gì, sắp làm gì'],
    ['going-to', 'be-going-to', 'Be going to: định làm gì, khác will chỗ nào'],
    ['thinking-of', 'thinking-of-doing', 'Be thinking of doing: đang tính làm gì'],
    ['supposed-to', 'be-supposed-to', 'Be supposed to: đáng lẽ phải, theo hẹn thì phải'],
    ['look-forward', 'looking-forward-to', 'Looking forward to: mong tới, sau to là gì'],
    ['bound-to', 'be-bound-to', '“Thế nào cũng” tiếng Anh nói sao? Be bound to']),
  g('nho-ru-hoi', 'Nhờ, rủ, hỏi, dặn',
    ['could-you', 'could-you-can-you', 'Could you, can you: nhờ ai giúp một việc'],
    ['mind-doing', 'do-you-mind-doing', 'Do you mind doing: nhờ lịch sự và cách trả lời'],
    ['how-about', 'how-about', 'How about: rủ “hay là mình … đi”'],
    ['let-me-know', 'let-me-know', 'Let me know: báo mình biết nha'],
    ['make-sure', 'make-sure', 'Make sure: dặn ai nhớ làm gì'],
    ['remind-to', 'remind-someone-to-do', 'Remind someone to do: nhắc ai làm gì, khác remember'],
    ['want-you-to', 'want-someone-to-do', 'Want someone to do: muốn ai làm gì'],
    ['let-do', 'let-someone-do', 'Let someone do: để ai làm gì, cho ai làm gì'],
    ['get-done', 'get-something-done', 'Get something done: đi cắt tóc, đem xe đi sửa'],
    ['ask-where', 'do-you-know-where', 'Do you know where … is: hỏi đường sao cho đúng'],
    ['how-come', 'how-come', 'How come: “sao mà”, khác why chỗ nào']),
  g('phai-nen', 'Phải làm, nên làm, đừng làm',
    ['have-to', 'have-to', 'Have to, don’t have to: phải làm, khỏi cần làm'],
    ['had-better', 'had-better', 'Had better: nên làm đi, không là có chuyện'],
    ['might-as-well', 'might-as-well', 'Might as well: thôi thì làm luôn cho rồi'],
    ['if-i-were', 'if-i-were-you', 'If I were you: nếu là mình thì mình sẽ …'],
    ['about-time', 'its-about-time', 'It’s about time: tới lúc … rồi đó'],
    ['stop-doing', 'stop-doing', 'Stop doing hay stop to do: thôi, đừng làm nữa'],
    ['no-point', 'theres-no-point-in', '“Làm chi cho mất công” tiếng Anh nói sao? No point in']),
  g('neu-tiec-uoc', 'Nếu, tiếc, ước',
    ['if-will', 'if-will', 'If …, I’ll …: nếu … thì sẽ …'],
    ['unless', 'unless', 'Unless: trừ khi'],
    ['as-long-as', 'as-long-as', 'As long as: miễn sao, miễn là'],
    ['in-case', 'in-case', 'In case: lỡ mà …, phòng khi'],
    ['should-have', 'should-have-done', 'Should have done: “phải chi đã”, “lẽ ra nên”'],
    ['i-wish', 'i-wish', 'I wish: ước gì, phải chi'],
    ['if-had', 'if-i-had-done', 'If I had done: hồi đó mà … thì đã …'],
    ['if-not-for', 'if-it-werent-for', 'If it weren’t for: không có … thì đã …']),
  g('doan', 'Đoán, chợt hiểu ra',
    ['must-have', 'must-have-done', 'Must have done, might have done: chắc là đã, có khi đã'],
    ['looks-like', 'it-looks-like', '“Hình như” tiếng Anh nói sao? It looks like'],
    ['turns-out', 'it-turns-out', '“Hóa ra” tiếng Anh nói sao? It turns out'],
    ['no-wonder', 'no-wonder', '“Hèn gì” tiếng Anh nói sao? No wonder'],
    ['as-if', 'as-if', 'As if, like: như thể, làm như']),
  g('thich-chan-quen', 'Thích, chán, quen, đáng',
    ['feel-like', 'feel-like-doing', 'Feel like doing: có hứng làm gì, muốn làm gì'],
    ['would-rather', 'would-rather', 'Would rather: thà, thích làm gì hơn'],
    ['tired-of', 'tired-of-sick-of', 'Tired of, sick of: chán, ngán lắm rồi'],
    ['worth-it', 'worth-it-worth-doing', 'Worth it, worth doing: đáng, bõ công'],
    ['be-used-to', 'be-used-to-get-used-to', 'Be used to, get used to: quen với, khác used to'],
    ['last-thing', 'the-last-thing-i-want', 'The last thing I want: điều mình không muốn chút nào']),
  g('noi-y', 'Nối ý, nhấn ý, so sánh',
    ['even-though', 'even-though', 'Even though: dù, mặc dù, có cần but không'],
    ['instead-of', 'instead-of-doing', 'Instead of doing: thay vì làm gì'],
    ['now-that', 'now-that', 'Now that: giờ thì … rồi, nên …'],
    ['no-matter', 'no-matter-what-how', 'No matter what, no matter how: dù có … cỡ nào'],
    ['so-that', 'so-that-toi-noi', 'So … that: tới nỗi …'],
    ['too-to', 'too-to-do', 'Too … to do: quá … nên không … được'],
    ['more-more', 'the-more-the-more', '“Càng … càng …” tiếng Anh nói sao? The more, the more'],
    ['comparison', 'not-as-as-so-sanh', 'Not as … as: không … bằng, hơn nhiều nói sao'],
    ['not-that', 'not-that', '“Đâu có … lắm” tiếng Anh nói sao? Not that'],
    ['at-least', 'at-least', 'At least: ít ra, dù gì cũng, ít nhất'],
    ['the-thing-is', 'the-thing-is', 'The thing is: “chuyện là”, “khổ nỗi”'],
    ['what-is', 'what-i-want-is', 'What I … is …: “cái mình … là”'],
    ['not-that-just', 'its-not-that-its-just', 'It’s not that …, it’s just …: không phải là …, chỉ là …']),
];
