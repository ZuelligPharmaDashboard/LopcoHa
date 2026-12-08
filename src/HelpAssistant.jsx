import React, { useState, useMemo, useRef, useEffect } from 'react';
import { MessageCircle, X, Send } from 'lucide-react';

// Trợ lý hướng dẫn cho giáo viên. Chạy hoàn toàn trên trình duyệt (không gọi dịch vụ ngoài, không tốn phí).
// Trợ lý chỉ HƯỚNG DẪN và TRA SỐ LIỆU — không tự xoá/sửa gì.

const norm = (s) =>
  String(s || '')
    .toLowerCase()
    .replace(/đ/g, 'd')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

// keys: cụm từ (đã bỏ dấu) — khớp cụm dài điểm cao hơn
const KB = [
  {
    id: 'stop-class',
    warn:
      '• Chọn ĐÚNG lớp trước khi bấm (xem tên lớp ở ô chọn lớp). Dừng nhầm lớp thì bấm "Mở lại lớp" là về như cũ.\n• Học sinh lớp đó sẽ không còn hiện trong thống kê (trừ khi tick "Tính cả HS nghỉ học") và phiếu học phí không tính cho các em nữa.\n• Em nào đã Nghỉ học từ trước khi dừng lớp sẽ vẫn Nghỉ khi mở lại lớp.',
    q: 'Lớp đã dừng thì làm sao?',
    keys: ['dung lop', 'lop dung', 'lop nghi', 'nghi lop', 'ngung lop', 'lop khong hoc', 'het lop', 'dong lop', 'xoa lop', 'bo lop', 'lop cu'],
    a:
      'Muốn bỏ một lớp đã dừng: vào tab **3. Lớp học & Học sinh** → chọn đúng lớp ở ô "Chọn lớp" ở góc phải → bấm nút **⏸ Dừng lớp**.\n' +
      '• App KHÔNG xoá gì cả: bài tập, điểm, bài nộp vẫn còn nguyên. Học sinh của lớp chuyển sang "Nghỉ học".\n' +
      '• Muốn mở lại: chọn lại lớp đó → bấm **▶ Mở lại lớp**.\n' +
      '• Không có nút xoá cả lớp — cố ý như vậy để không mất dữ liệu.'
  },
  {
    id: 'deleted',
    warn:
      '• Khôi phục xong kiểm tra lại số bài, đừng khôi phục 2 lần cho cùng 1 mục.\n• Quá 90 ngày (bài nộp 30 ngày) thì mất hẳn, nên mỗi tuần vẫn tải bản sao lưu.',
    q: 'Lỡ xoá nhầm thì lấy lại sao?',
    keys: ['xoa nham', 'lo xoa', 'mat du lieu', 'lay lai', 'khoi phuc', 'thung rac', 'mat het', 'mat bai', 'bi mat', 'xoa mat', 'hoan tac', 'undo'],
    a:
      'Vào tab **🗑️ Thùng rác** → tìm mục vừa xoá → bấm **Khôi phục**.\n' +
      '• Đề, học sinh nằm ở đó 90 ngày; bài nộp 30 ngày.\n' +
      '• Khôi phục một đề sẽ kéo theo cả các bài nộp xoá cùng lúc.\n' +
      '• Nếu Thùng rác báo "chưa bật" thì nhắn anh Hưng chạy file protect.sql.\n' +
      '• Đừng tạo lại đề y hệt trước khi khôi phục, kẻo bị trùng.'
  },
  {
    id: 'delete-how',
    warn:
      '• **Xoá bài tập** → mất luôn TẤT CẢ bài nộp và điểm làm trên web của đề đó, học sinh phải làm lại.\n• **Xoá bài nộp** → em đó mất bài đã làm + điểm bài đó, phải làm lại từ đầu. Nếu chỉ chấm sai, dùng "Chấm lại" thay vì xoá.\n• **Xoá học sinh** → mất luôn mọi bài nộp và điểm của em đó, mã ID không dùng lại được. Em nghỉ học thì đổi trạng thái "Nghỉ học" thay vì xoá.\n• Điểm Vocab, điểm chấm tay, điểm danh, học phí KHÔNG bị xoá theo đề/bài nộp.\n• Trước khi xoá nhiều thứ: bấm **Tải bản sao lưu** trước.',
    q: 'Xoá một bài tập / bài nộp / học sinh như nào?',
    keys: ['xoa bai', 'xoa de', 'xoa hoc sinh', 'xoa hs', 'xoa bai nop', 'nut xoa', 'go xoa', 'chu xoa', 'xoa 1'],
    a:
      'Bấm biểu tượng 🗑️ ở đúng dòng cần xoá. App sẽ hỏi lại và bắt **gõ chữ XOA** mới cho bấm xoá.\n' +
      '• Xoá bài tập = xoá luôn bài nộp của bài đó.\n' +
      '• Học sinh đã nghỉ: nên đổi trạng thái "Nghỉ học" thay vì xoá, để giữ lịch sử điểm.\n' +
      '• Xoá nhầm vẫn lấy lại được trong 🗑️ Thùng rác.'
  },
  {
    id: 'backup',
    warn:
      '• File sao lưu chứa PIN và điểm của tất cả học sinh, cất ở nơi riêng tư, đừng gửi vào nhóm.',
    q: 'Sao lưu dữ liệu như thế nào?',
    keys: ['sao luu', 'backup', 'luu du lieu', 'tai ve may', 'file luu', 'an toan du lieu', 'tai du lieu'],
    a:
      'Bấm nút **Tải bản sao lưu** ở phía trên trang → máy tải về 1 file `lop-co-ha-backup-...json` chứa toàn bộ lớp, học sinh, bài tập, bài nộp, thông báo.\n' +
      '• Nên làm **mỗi tuần 1 lần** và cất file vào Google Drive/USB. Nút chuyển vàng khi quá 7 ngày chưa sao lưu, xanh "Đã sao lưu ✓" là ổn.\n' +
      '• Đây là bản dự phòng ngoài hệ thống, phòng khi cả Supabase gặp sự cố.'
  },
  {
    id: 'create-student',
    warn:
      '• Nhập đúng lớp trước khi Generate. Mỗi lần bấm là tạo MỚI ID, bấm 2 lần sẽ ra 2 bộ ID cho cùng 1 em.\n• Nên copy gửi phụ huynh ngay vì PIN chỉ xem lại được trong bảng học sinh.',
    q: 'Tạo ID & mật khẩu cho học sinh mới?',
    keys: ['tao hoc sinh', 'them hoc sinh', 'cap id', 'tao id', 'hoc sinh moi', 'tao tai khoan', 'generate', 'cap mat khau', 'them hs', 'ma hoc sinh'],
    a:
      'Tab **3. Lớp học & Học sinh** → bấm **+ Cấp ID Học sinh mới** → chọn lớp (hoặc tạo lớp mới) → gõ tên mỗi em 1 dòng → **Generate**. App sinh mã ID + PIN 4 số, có nút copy để gửi phụ huynh.'
  },
  {
    id: 'forgot-pin',
    warn:
      '• Chỉ gửi PIN cho đúng học sinh hoặc phụ huynh của em đó, đừng đăng vào nhóm chung.',
    q: 'Học sinh quên mật khẩu (PIN)?',
    keys: ['quen mat khau', 'quen pin', 'khong dang nhap', 'dang nhap khong duoc', 'sai pin', 'quen ma', 'pin hoc sinh', 'xem pin'],
    a: 'Tab **3. Lớp học & Học sinh** → tìm em đó trong bảng, cột mã/PIN hiển thị PIN hiện tại. Gửi lại cho em hoặc phụ huynh. Em đăng nhập bằng Mã học sinh + PIN 4 số.'
  },
  {
    id: 'new-class',
    q: 'Tạo lớp mới?',
    keys: ['tao lop', 'them lop', 'lop moi', 'new class'],
    a: 'Bấm **+ Cấp ID Học sinh mới** → ở bước chọn lớp, chọn "Tạo lớp mới", gõ tên lớp và khối. Lớp được tạo cùng lúc với học sinh đầu tiên.'
  },
  {
    id: 'upload-assignment',
    warn:
      '• Đăng xong học sinh thấy ngay. Kiểm tra đáp án và "Làm thử" trước khi đăng; đăng sai đáp án rồi sửa thì phải "Chấm lại" và điểm cũ sẽ đổi.',
    q: 'Đăng bài tập / đề mới?',
    keys: ['dang bai', 'dang de', 'tao bai tap', 'tao de', 'upload de', 'tai de len', 'them bai tap', 'them de', 'giao bai', 'giao de', 'file word', 'file docx', 'pdf', 'dung lai de', 'dung lai bai'],
    a:
      'Tab **2. Bài tập, Vocab & Sổ điểm** → phần tạo bài: chọn lớp, tải file đề (Word/PDF) → app tự tách câu hỏi → kiểm tra đáp án → đăng.\n' +
      '• Trước khi đăng nên bấm **👀 Làm thử** để xem như học sinh.\n' +
      '• Nếu câu hỏi tách chưa đúng, sửa trong màn hình xem trước rồi mới đăng.'
  },
  {
    id: 'answer-key',
    warn:
      '• Sửa đáp án rồi bấm "Chấm lại" sẽ ĐỔI điểm của mọi bài đã nộp của đề đó (cả lên lẫn xuống). Đã gửi điểm cho phụ huynh thì nên báo lại nếu điểm đổi.\n• Điểm cô chấm tay hoặc sửa tay có thể bị tính lại, hãy kiểm tra vài bài sau khi chấm.',
    q: 'Điểm bị sai / chấm lại?',
    keys: ['cham sai', 'diem sai', 'cham lai', 'dap an sai', 'sai dap an', 'diem khong dung', 'bi 0 diem', 'tinh sai diem', 'sua dap an'],
    a:
      'Nếu điểm sai do đáp án đọc nhầm: sửa đáp án đề, rồi bấm **Chấm lại** trên thẻ đề (hoặc banner "Chấm lại N bài").\n' +
      '• Đừng xoá bài nộp để chấm lại — học sinh sẽ mất bài. "Chấm lại" giữ nguyên bài làm, chỉ tính lại điểm.'
  },
  {
    id: 'extend',
    warn:
      '• Gia hạn cả lớp là đổi hạn của đề cho TẤT CẢ em trong lớp; chỉ muốn cho 1–2 em thì chọn gia hạn riêng từng em.\n• Học sinh sẽ nhận thông báo, nên chọn đúng ngày rồi hãy bấm.',
    q: 'Gia hạn hạn nộp?',
    keys: ['gia han', 'het han', 'qua han', 'tre han', 'doi han', 'han nop', 'nop muon', 'khoa nop'],
    a: 'Trên thẻ đề bấm **⏰ Gia hạn** → chọn gia hạn cả lớp hoặc riêng từng em, chọn ngày mới. App gửi thông báo cho học sinh. Nếu đề đang "khoá khi quá hạn" thì gia hạn sẽ mở lại cho nộp.'
  },
  {
    id: 'proctor',
    warn:
      '• Bật giám sát là bắt buộc bật camera + toàn màn hình: em dùng điện thoại hoặc máy yếu có thể không vào được. Thử bằng nút Làm thử trước khi giao.\n• Đừng kết luận gian lận chỉ vì huy hiệu 🚨, hãy xem ảnh trước.',
    q: 'Giám sát phòng thi / camera?',
    keys: ['giam sat', 'camera', 'phong thi', 'gian lan', 'chong gian', 'thu bai', 'vi pham', 'toan man hinh', 'nghi van', 'bat cam'],
    a:
      'Khi tạo/sửa đề, bật **Giám sát phòng thi** cho đề đó. Học sinh phải bật camera + toàn màn hình mới làm được; rời bài quá số lần quy định (mặc định 3) thì tự thu bài.\n' +
      '• Ảnh chụp và nhật ký xem ở mục Giám sát trong Phân tích đề; bài có huy hiệu 🚨 là bài nghi vấn.\n' +
      '• Em chỉ nên xem như tham khảo, AI có thể nhầm.'
  },
  {
    id: 'scores',
    q: 'Xem điểm trung bình, điểm của từng em ở đâu?',
    keys: ['diem trung binh', 'diem tb', 'xem diem', 'diem cua', 'bang diem', 'diem tung em', 'diem ca lop', 'diem lop', 'diem hoc sinh', 'diem so'],
    a:
      'Xem điểm ở tab **3. Lớp học & Học sinh**: bảng "Theo dõi chi tiết" có cột **Điểm TB (Web • Vocab • Chấm tay)** cho từng em. Bấm **Deep-dive** để xem từng bài và sửa điểm, bấm **Copy PH** để lấy nhận xét gửi phụ huynh.\n' +
      'Muốn xem theo lớp thì chọn lớp ở ô chọn lớp góc phải trước. Bảng điểm chung gộp 3 nguồn: bài làm trên web, điểm Vocab, điểm chấm tay.'
  },
  {
    id: 'attendance',
    q: 'Điểm danh & tính học phí?',
    keys: ['diem danh', 'hoc phi', 'thu tien', 'don gia', 'buoi hoc', 'vang mat', 'dong tien', 'tinh tien', 'bao hoc phi', 'phieu bao', 'phieu hoc phi', 'qr', 'chuyen khoan'],
    a:
      'Tab **4. Điểm danh & Học phí**: chọn lớp + tháng → tick buổi học, vắng, đã đóng tiền. Đơn giá/buổi và lịch học đặt ở "Cài đặt học phí lớp"; em nào giá riêng thì đặt đơn giá riêng.\n' +
      '• Bấm **Phiếu** để tạo phiếu báo học phí (ảnh PNG kèm mã QR chuyển khoản) gửi phụ huynh.'
  },
  {
    id: 'inactive',
    warn:
      '• Em Nghỉ học không còn nằm trong thống kê lớp và phiếu học phí mới. Điểm và bài nộp vẫn giữ nguyên.\n• Đổi nhầm thì bấm lại nhãn để chuyển về Đang học.',
    q: 'Học sinh nghỉ học thì làm gì?',
    keys: ['nghi hoc', 'bao luu', 'chuyen truong', 'trang thai', 'dang hoc', 'hoc sinh nghi', 'ngung hoc'],
    a:
      'Ở bảng học sinh, bấm vào nhãn **Đang học/Nghỉ học** của em đó để đổi trạng thái và ghi chú. Em nghỉ vẫn giữ nguyên điểm; chỉ không tính vào thống kê (trừ khi tick "Tính cả HS nghỉ học").'
  },
  {
    id: 'report',
    q: 'Gửi báo cáo cho phụ huynh?',
    keys: ['bao cao', 'phu huynh', 'gui ph', 'nhan xet', 'copy bao cao', 'tong quan'],
    a: 'Tab **1. Tổng quan & Báo cáo PH**: khối trên cùng có nhận xét tổng quan và nút copy báo cáo nhanh để dán gửi Zalo phụ huynh.'
  },
  {
    id: 'vocab',
    q: 'Nhập điểm vocab / điểm chấm tay?',
    keys: ['vocab', 'tu vung', 'diem cham tay', 'so diem', 'nhap diem', 'diem mieng', 'diem tay'],
    a: 'Tab **2. Bài tập, Vocab & Sổ điểm**: có phần nhập điểm Vocab theo tuần và Sổ điểm chấm tay. Điểm tự động từ bài online, vocab và điểm tay được gộp lại thành bảng điểm chung.'
  },
  {
    id: 'student-view',
    warn:
      '• Xoá lượt nộp = em đó mất bài đã làm và điểm lượt đó, phải làm lại từ đầu. Chỉ xoá khi thật sự muốn cho em làm lại.',
    q: 'Học sinh vào làm bài như nào?',
    keys: ['hoc sinh lam bai', 'hs vao', 'link hoc sinh', 'hoc sinh dang nhap', 'gui link', 'hoc sinh nop', 'nop bai'],
    a: 'Gửi học sinh link web + Mã học sinh + PIN. Em đăng nhập, thấy bài "Cần làm" và "Đã xong", làm và nộp. Bài nộp rồi mà muốn cho làm lại: xoá đúng lượt nộp đó (gõ XOA) — em sẽ làm lại từ đầu.'
  },
  {
    id: 'password',
    warn:
      '• Không cho học sinh biết mật khẩu quản trị, ai có mật khẩu đều xoá được dữ liệu.',
    q: 'Mật khẩu giáo viên?',
    keys: ['mat khau giao vien', 'mat khau quan tri', 'doi mat khau', 'pass admin', 'passcode', 'mat khau co ha'],
    a: 'Mật khẩu quản trị đặt bởi anh Hưng trên Vercel (biến VITE_TEACHER_PASSCODE). Muốn đổi, nhờ anh Hưng. Không đưa mật khẩu này cho học sinh.'
  },
  {
    id: 'slow',
    q: 'App chậm / không thấy dữ liệu?',
    keys: ['cham', 'khong thay', 'khong hien', 'loi', 'trang trang', 'khong load', 'tai lai', 'treo', 'khong vao duoc', 'mat ket noi'],
    a: 'Thử: (1) bấm Ctrl+F5 để tải lại trang; (2) kiểm tra mạng; (3) vẫn không thấy thì **đừng bấm xoá/tạo lại gì cả**, chụp màn hình gửi anh Hưng. Dữ liệu không mất chỉ vì trang không hiện.'
  },
  {
    id: 'danger',
    q: 'Nút nào nguy hiểm, cần cẩn thận?',
    keys: ['nguy hiem', 'can than', 'khong duoc bam', 'khong nen bam', 'nut nao', 'an toan'],
    a:
      'Nguyên tắc: **cái gì cũng phải gõ XOA mới xoá được**, và có Thùng rác để lấy lại. Nút "dọn sạch hàng loạt" đã bị gỡ.\n' +
      'Nếu không chắc nút làm gì: đừng bấm, hỏi trợ lý hoặc anh Hưng trước.'
  }
];

// ===== AI nhỏ chạy ngay trong trình duyệt (WebLLM). Chỉ tải khi cô bật, không tốn API/egress Supabase. =====
const WEBLLM_URL = 'https://cdn.jsdelivr.net/npm/@mlc-ai/web-llm@0.2.89/+esm';
const AI_MODELS = [
  { id: 'Qwen2.5-1.5B-Instruct-q4f16_1-MLC', label: 'Cân bằng (tải ~1 GB)' },
  { id: 'Qwen2.5-0.5B-Instruct-q4f16_1-MLC', label: 'Nhẹ cho máy yếu (tải ~0,4 GB)' },
  { id: 'Qwen2.5-3B-Instruct-q4f16_1-MLC', label: 'Thông minh hơn (tải ~2 GB, cần máy khoẻ)' }
];
let aiEngine = null;
let aiEngineModel = null;

async function aiSupported() {
  try {
    if (!navigator.gpu) return false;
    return Boolean(await navigator.gpu.requestAdapter());
  } catch {
    return false;
  }
}

async function aiLoad(modelId, onProgress) {
  if (aiEngine && aiEngineModel === modelId) return aiEngine;
  const webllm = await import(/* @vite-ignore */ WEBLLM_URL);
  aiEngine = await webllm.CreateMLCEngine(modelId, { initProgressCallback: (x) => onProgress && onProgress(x) });
  aiEngineModel = modelId;
  return aiEngine;
}

// Sổ tay đưa cho AI: nội dung cố định của app + số liệu thật. AI KHÔNG được bịa ngoài phạm vi này.
function buildHandbook(d) {
  const { classes, students, assignments, submissions, studentMetaMap, stoppedClassIds } = d;
  const active = (s) => (studentMetaMap[s.id]?.status || 'active') === 'active';
  const lines = KB.map((e) => `- ${e.q} ${e.a.replace(/\*\*/g, '').replace(/\n/g, ' ')}${e.warn ? ' LƯU Ý: ' + e.warn.replace(/\*\*/g, '').replace(/\n/g, ' ') : ''}`);
  const cls = classes.map((c) => {
    const all = students.filter((s) => s.class_id === c.id);
    return `${c.name}${stoppedClassIds.has(c.id) ? ' (đã dừng)' : ''}: ${all.filter(active).length} đang học/${all.length}`;
  });
  return (
    'SỔ TAY APP:\n' + lines.join('\n').slice(0, 7000) +
    `\nDỮ LIỆU HIỆN TẠI: ${classes.length} lớp (${cls.join('; ')}); ${students.length} học sinh; ${assignments.length} bài tập; ${submissions.length} lượt nộp.`
  );
}

const AI_SYSTEM =
  'Bạn là trợ lý của app quản lý lớp học "Lớp cô Hà", nói chuyện với cô Hà (giáo viên, không rành công nghệ). ' +
  'XƯNG HÔ: bạn xưng "em", gọi người hỏi là "cô"; không dùng "tôi" hay "bạn"; không bảo cô "liên hệ giáo viên" vì cô chính là giáo viên. ' +
  'QUY TẮC: (1) Chỉ trả lời dựa trên SỔ TAY và DỮ LIỆU bên dưới, bằng tiếng Việt, ngắn gọn dưới 6 câu, dễ hiểu. ' +
  '(2) Không bịa nút, tab hay tính năng không có trong sổ tay. (3) Nếu sổ tay không có câu trả lời, nói đúng câu: "Em không chắc chuyện này, cô hỏi anh Hưng giúp em nhé." ' +
  '(4) Không bao giờ bảo cô xoá, reset hay sửa dữ liệu. Nếu cần thao tác thay đổi dữ liệu, luôn nhắc kiểm tra đúng lớp/đúng em và tải bản sao lưu trước.';

const GENERIC_WARN =
  '\n\n⚠️ **Trước khi làm, cô nhớ 3 việc:**\n• Kiểm tra đúng lớp / đúng em / đúng bài.\n• Bấm **Tải bản sao lưu** trước nếu thay đổi nhiều thứ.\n• Lỡ làm nhầm thì vào 🗑️ **Thùng rác** → **Khôi phục** (đề/học sinh 90 ngày, bài nộp 30 ngày).';

const CHIPS = ['Lớp đã dừng thì làm sao?', 'Xoá học sinh thì ảnh hưởng gì?', 'Lỡ xoá nhầm thì lấy lại sao?', 'Tạo ID học sinh mới?', 'Ai chưa nộp bài?'];

function scoreEntry(entry, nq) {
  let s = 0;
  for (const k of entry.keys) {
    if (nq.includes(' ' + k + ' ')) s += 2 + k.split(' ').length; // khớp theo TỪ (không khớp chuỗi con); cụm dài → điểm cao
  }
  return s;
}

function dataAnswer(nq, d) {
  const { classes, students, assignments, submissions, studentMetaMap, stoppedClassIds } = d;
  const active = (s) => (studentMetaMap[s.id]?.status || 'active') === 'active';
  const hasWord = (...w) => w.some((x) => nq.includes(x));

  const asksCount = hasWord('bao nhieu', 'so luong', 'may ', 'tong so', 'dem');
  if (!asksCount && !hasWord('danh sach', 'liet ke', 'chua nop', 'chua lam')) return null;

  // chưa nộp bài
  if (hasWord('chua nop', 'chua lam', 'no bai')) {
    const lines = [];
    const subSet = new Set(submissions.map((s) => `${s.student_id}|${s.assignment_id}`));
    const recent = [...assignments].sort((a, b) => String(b.created_at).localeCompare(String(a.created_at))).slice(0, 5);
    for (const a of recent) {
      const targets = students.filter(
        (s) => active(s) && (a.target_student_id ? s.id === a.target_student_id : !a.class_id || s.class_id === a.class_id)
      );
      const missing = targets.filter((s) => !subSet.has(`${s.id}|${a.id}`));
      if (targets.length) lines.push(`• "${a.title}": ${missing.length}/${targets.length} em chưa nộp${missing.length && missing.length <= 8 ? ' — ' + missing.map((s) => s.full_name).join(', ') : ''}`);
    }
    return lines.length ? 'Tình hình 5 đề mới nhất (chỉ tính em đang học):\n' + lines.join('\n') : 'Chưa có đề nào để thống kê.';
  }

  if (hasWord('lop')) {
    const rows = classes.map((c) => {
      const all = students.filter((s) => s.class_id === c.id);
      const act = all.filter(active).length;
      return `• ${c.name}${stoppedClassIds.has(c.id) ? ' (đã dừng)' : ''}: ${act} em đang học / ${all.length} em`;
    });
    return `Hiện có **${classes.length} lớp** (${classes.length - stoppedClassIds.size} lớp đang chạy):\n` + rows.join('\n');
  }
  if (hasWord('hoc sinh', 'em ', 'hs')) {
    const act = students.filter(active).length;
    return `Hiện có **${students.length} học sinh**: ${act} đang học, ${students.length - act} nghỉ học.`;
  }
  if (hasWord('bai tap', 'de ', 'bai ')) {
    return `Hiện có **${assignments.length} bài tập** và **${submissions.length} lượt nộp** trên hệ thống.`;
  }
  return null;
}

// Quét dữ liệu và tự nêu những việc cô Hà nên để ý hôm nay (chủ động, không đợi hỏi)
function buildAlerts({ classes, students, assignments, submissions, studentMetaMap, stoppedClassIds, lastBackupAt, weakPasscode }) {
  const out = [];
  const active = (s) => (studentMetaMap[s.id]?.status || 'active') === 'active' && !stoppedClassIds.has(s.class_id);
  const subSet = new Set(submissions.map((s) => `${s.student_id}|${s.assignment_id}`));
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const days = lastBackupAt ? Math.floor((Date.now() - lastBackupAt) / 86400000) : null;
  if (days === null) out.push({ level: 'high', text: 'Chưa từng **tải bản sao lưu**. Bấm nút "Tải bản sao lưu" ở đầu trang ngay hôm nay để có bản dự phòng.' });
  else if (days >= 7) out.push({ level: 'mid', text: `Đã **${days} ngày** chưa sao lưu. Bấm "Tải bản sao lưu" 1 lần (mất 5 giây).` });

  if (weakPasscode) out.push({ level: 'high', text: 'Mật khẩu quản trị vẫn là **mật khẩu mặc định**, ai đoán ra cũng xoá được dữ liệu. Nhờ anh Hưng đổi trên Vercel.' });

  const items = [];
  assignments
    .filter((a) => !a.is_remedial)
    .forEach((a) => {
      const targets = students.filter(
        (s) => active(s) && (a.target_student_id ? s.id === a.target_student_id : !a.class_id || s.class_id === a.class_id)
      );
      if (!targets.length) return;
      const missing = targets.filter((s) => !subSet.has(`${s.id}|${a.id}`));
      if (!missing.length) return;
      let when = null;
      if (a.due_date) {
        const d = new Date(a.due_date + 'T00:00:00');
        const diff = Math.round((d - today) / 86400000);
        if (diff < 0) when = { t: `quá hạn ${-diff} ngày`, k: 0 };
        else if (diff <= 2) when = { t: diff === 0 ? 'hạn là HÔM NAY' : `còn ${diff} ngày`, k: 1 };
      }
      if (when) items.push({ a, missing, targets, when });
    });
  items.sort((x, y) => x.when.k - y.when.k);
  items.slice(0, 4).forEach(({ a, missing, targets, when }) => {
    const names = missing.length <= 6 ? ': ' + missing.map((s) => s.full_name).join(', ') : '';
    out.push({ level: when.k === 0 ? 'high' : 'mid', text: `"${a.title}" ${when.t}: **${missing.length}/${targets.length} em chưa nộp**${names}.` });
  });
  if (items.length > 4) out.push({ level: 'low', text: `Còn ${items.length - 4} đề khác sắp/đã tới hạn mà em chưa nộp.` });

  const zero = students.filter((s) => active(s) && assignments.length > 0 && !submissions.some((x) => x.student_id === s.id));
  if (zero.length && zero.length <= 8) out.push({ level: 'mid', text: `${zero.length} em đang học nhưng **chưa nộp bài nào**: ${zero.map((s) => s.full_name).join(', ')}. Có thể quên mật khẩu hoặc chưa biết cách vào.` });
  else if (zero.length > 8) out.push({ level: 'mid', text: `${zero.length} em đang học nhưng chưa nộp bài nào.` });

  const emptyClass = classes.filter((c) => !stoppedClassIds.has(c.id) && students.filter((s) => s.class_id === c.id).every((s) => (studentMetaMap[s.id]?.status || 'active') !== 'active') && students.some((s) => s.class_id === c.id));
  emptyClass.forEach((c) => out.push({ level: 'low', text: `Lớp **${c.name}** không còn em nào đang học. Nếu lớp đã dừng, chọn lớp rồi bấm "Dừng lớp" cho gọn.` }));

  const rank = { high: 0, mid: 1, low: 2 };
  return out.sort((a, b) => rank[a.level] - rank[b.level]);
}

export default function HelpAssistant({ classes, students, assignments, submissions, studentMetaMap, stoppedClassIds, lastBackupAt, weakPasscode, onRemindUnsubmitted }) {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [msgs, setMsgs] = useState([
    { from: 'bot', text: 'Chào cô Hà 🌸 Em theo dõi giúp cô và sẽ báo ở trên cùng những việc cần để ý. Cô cần làm gì cứ hỏi, trước khi xoá/sửa gì em sẽ nói rõ ảnh hưởng. Em chỉ hướng dẫn, không tự xoá hay sửa gì ạ.' }
  ]);
  const endRef = useRef(null);
  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'end' });
  }, [msgs, open]);

  const [aiState, setAiState] = useState('off'); // off | nosupport | loading | ready | error
  const [aiProgress, setAiProgress] = useState('');
  const [aiModel, setAiModel] = useState(() => {
    try {
      return localStorage.getItem('sc_ai_model') || AI_MODELS[0].id;
    } catch {
      return AI_MODELS[0].id;
    }
  });
  const [aiBusy, setAiBusy] = useState(false);

  const enableAi = async () => {
    setAiState('loading');
    setAiProgress('Đang kiểm tra máy...');
    if (!(await aiSupported())) {
      setAiState('nosupport');
      return;
    }
    try {
      await aiLoad(aiModel, (x) => setAiProgress(x.text || ''));
      try { localStorage.setItem('sc_ai_model', aiModel); localStorage.setItem('sc_ai_on', '1'); } catch { /* ignore */ }
      setAiState('ready');
      setAiProgress('');
    } catch (err) {
      setAiState('error');
      setAiProgress(String(err?.message || err).slice(0, 160));
    }
  };

  // Lần sau mở lại: nếu cô đã bật AI trước đó thì tự nạp (mô hình đã nằm trong bộ nhớ trình duyệt, không tải lại)
  useEffect(() => {
    let on = false;
    try { on = localStorage.getItem('sc_ai_on') === '1'; } catch { /* ignore */ }
    if (open && on && aiState === 'off') enableAi();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const ctx = useMemo(
    () => ({ classes, students, assignments, submissions, studentMetaMap, stoppedClassIds }),
    [classes, students, assignments, submissions, studentMetaMap, stoppedClassIds]
  );

  const alerts = useMemo(
    () => buildAlerts({ classes, students, assignments, submissions, studentMetaMap, stoppedClassIds, lastBackupAt, weakPasscode }),
    [classes, students, assignments, submissions, studentMetaMap, stoppedClassIds, lastBackupAt, weakPasscode]
  );
  const urgent = alerts.filter((a) => a.level !== 'low').length;
  const hasUnsubmitted = alerts.some((a) => /chưa nộp/.test(a.text));

  // khớp theo TỪ (nq đã có khoảng trắng 2 đầu) để "đổi màu" không bị nhầm thành "đổi mã", "Khoa/Huy" (tên HS) không bị coi là nguy hiểm
  const DANGER = /\s(xoa|bo lop|bo hoc|reset|don sach|sua diem|sua bai|sua de|doi diem|doi ten|doi ma|doi pin|doi mat khau|doi trang thai|doi lop|dung lop|ngung|gia han|cham lai|chuyen lop|ghi de|thay the|go bo|huy bo|huy bai|khoa bai|khoa nop|nghi hoc)\s/;
  const ask = (raw) => {
    const text = String(raw || '').trim();
    if (!text) return;
    const nq = ' ' + norm(text) + ' ';
    let reply = dataAnswer(nq, ctx);
    if (!reply) {
      const ranked = KB.map((e) => ({ e, s: scoreEntry(e, nq) })).filter((x) => x.s > 0).sort((a, b) => b.s - a.s);
      if (ranked.length) {
        reply = ranked[0].e.a;
        if (ranked[0].e.warn) reply += '\n\n⚠️ **Trước khi bấm, cô lưu ý:**\n' + ranked[0].e.warn;
        else if (DANGER.test(nq)) reply += GENERIC_WARN;
        const more = ranked.slice(1, 3).filter((x) => x.s >= ranked[0].s * 0.5);
        if (more.length) reply += '\n\nCó thể cô cũng quan tâm: ' + more.map((x) => `"${x.e.q}"`).join(' • ');
      } else {
        reply =
          (DANGER.test(nq) ? '⚠️ Câu này có vẻ liên quan đến xoá/sửa dữ liệu nên cô CHƯA bấm gì nhé.\n' : '') +
          'Em chưa hiểu rõ câu này. Cô thử hỏi cụ thể hơn, hoặc chọn một câu gợi ý bên dưới. Việc gì chưa chắc thì đừng bấm xoá nhé, nhắn anh Hưng giúp cô.';
      }
    }
    setMsgs((m) => [...m, { from: 'me', text }, { from: 'bot', text: reply }]);
    setInput('');
  };

  // Câu tự do: luật cứng trả lời được thì dùng luật cứng (chính xác 100%); không thì hỏi AI nhỏ.
  const askSmart = async (raw) => {
    const text = String(raw || '').trim();
    if (!text || aiBusy) return;
    const nq = ' ' + norm(text) + ' ';
    const hardData = dataAnswer(nq, ctx);
    const ranked = KB.map((e) => ({ e, s: scoreEntry(e, nq) })).filter((x) => x.s >= 4);
    const isDanger = DANGER.test(nq);
    // luật cứng đủ tự tin, hoặc AI chưa bật, hoặc câu liên quan xoá/sửa → KHÔNG qua AI
    if (hardData || ranked.length > 0 || isDanger || aiState !== 'ready') return ask(text);

    setMsgs((m) => [...m, { from: 'me', text }, { from: 'bot', text: '⏳ Em đang nghĩ...', pending: true }]);
    setInput('');
    setAiBusy(true);
    try {
      const res = await aiEngine.chat.completions.create({
        messages: [
          { role: 'system', content: AI_SYSTEM + '\n\n' + buildHandbook(ctx) },
          { role: 'user', content: text }
        ],
        temperature: 0.2,
        max_tokens: 260
      });
      const raw = (res.choices?.[0]?.message?.content || '').trim();
      // Lớp chặn an toàn: AI nhỏ hay bịa. Câu trả lời có ý xoá/sửa/dọn dữ liệu, hoặc có con số không nằm trong sổ tay → bỏ, dùng câu cố định.
      const ansNorm = norm(raw);
      const handbookWords = new Set(norm(buildHandbook(ctx) + ' ' + text).split(' '));
      // chặn từng câu có từ xoá/reset/dọn... trừ khi câu đó đang nói "không/đừng/tránh/nhớ/lỡ/nếu" (cảnh báo, không phải bảo làm)
      const badWord = ansNorm
        .split(/[.!?\n]+/)
        .some((sen) => /(xoa|reset|go bo|don sach|khoi tao lai|ghi de|thay the toan bo|format)/.test(sen) && !/(khong|dung |tranh|nho |lo |neu |truoc khi|khoi phuc|thung rac)/.test(sen));
      const badNumber = (raw.match(/[0-9]+/g) || []).some((n) => !handbookWords.has(n));
      let ans;
      if (!raw || badWord || badNumber) {
        ans =
          'Em không chắc chuyện này nên em không dám trả lời bừa, cô hỏi anh Hưng giúp em nhé.\n• Nếu cô định xoá hoặc sửa gì đó thì đừng bấm vội.\n• Cô có thể chọn một câu gợi ý bên dưới.';
      } else {
        ans = raw.replace(/\bbạn\b/gi, 'cô').replace(/^(Xin lỗi, )?[Tt]ôi\b/, 'Em').replace(/\b[Tt]ôi\b/g, 'em') + '\n\n_(Trả lời bằng AI nhỏ, có thể chưa chính xác. Việc quan trọng cô hỏi anh Hưng nhé.)_';
      }
      setMsgs((m) => [...m.filter((x) => !x.pending), { from: 'bot', text: ans }]);
    } catch (err) {
      setMsgs((m) => [...m.filter((x) => !x.pending), { from: 'bot', text: 'AI đang bận, cô thử hỏi lại hoặc chọn câu gợi ý nhé.' }]);
    } finally {
      setAiBusy(false);
    }
  };

  const render = (t) =>
    t.split('\n').map((line, i) => (
      <div key={i} className={line.startsWith('•') ? 'pl-1' : ''}>
        {line.split(/(\*\*[^*]+\*\*|_\([^)]*\)_)/g).map((p, j) =>
          p.startsWith('**') ? (
            <strong key={j}>{p.slice(2, -2)}</strong>
          ) : p.startsWith('_(') ? (
            <em key={j} className="text-[11px] text-slate-500">{p.slice(1, -1)}</em>
          ) : (
            <span key={j}>{p}</span>
          )
        )}
      </div>
    ));

  return (
    <>
      {!open && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="fixed bottom-4 right-4 z-40 inline-flex items-center gap-2 px-4 py-3 rounded-full bg-pink-600 hover:bg-pink-700 text-white text-sm font-bold shadow-lg shadow-pink-300"
          aria-label="Hỏi trợ lý"
        >
          <MessageCircle className="w-5 h-5" />
          <span>Hỏi trợ lý</span>
          {urgent > 0 && (
            <span className="ml-1 min-w-[20px] h-5 px-1 rounded-full bg-white text-pink-700 text-xs font-extrabold inline-flex items-center justify-center animate-pulse">
              {urgent}
            </span>
          )}
        </button>
      )}
      {open && (
        <div className="fixed bottom-4 right-4 z-40 w-[min(92vw,380px)] h-[min(75vh,540px)] bg-white rounded-3xl border border-pink-200 shadow-2xl flex flex-col overflow-hidden">
          <div className="flex items-center justify-between px-4 py-3 bg-gradient-to-r from-pink-500 to-rose-500 text-white">
            <div className="font-bold text-sm">🌸 Trợ lý lớp cô Hà</div>
            <button type="button" onClick={() => setOpen(false)} aria-label="Đóng" className="hover:opacity-80">
              <X className="w-5 h-5" />
            </button>
          </div>
          {alerts.length > 0 && (
            <div className="max-h-[38%] overflow-y-auto px-3 py-2 bg-amber-50 border-b border-amber-200 text-[12px] leading-snug space-y-1">
              <div className="font-bold text-amber-900">🔔 Việc cần để ý hôm nay ({alerts.length})</div>
              {alerts.map((a, i) => (
                <div key={i} className="flex gap-1.5">
                  <span>{a.level === 'high' ? '🔴' : a.level === 'mid' ? '🟠' : '⚪'}</span>
                  <span className="text-slate-800">{render(a.text)}</span>
                </div>
              ))}
              {hasUnsubmitted && onRemindUnsubmitted && (
                <button
                  type="button"
                  onClick={onRemindUnsubmitted}
                  className="mt-1 w-full px-2 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-bold"
                >
                  📣 Gửi nhắc các em chưa nộp bài
                </button>
              )}
            </div>
          )}
          <div className="flex-1 overflow-y-auto p-3 space-y-2 bg-pink-50/40 text-[13px] leading-relaxed">
            {msgs.map((m, i) => (
              <div key={i} className={m.from === 'me' ? 'flex justify-end' : 'flex justify-start'}>
                <div
                  className={`max-w-[88%] px-3 py-2 rounded-2xl whitespace-pre-wrap ${
                    m.from === 'me' ? 'bg-pink-600 text-white rounded-br-sm' : 'bg-white border border-pink-100 text-slate-800 rounded-bl-sm'
                  }`}
                >
                  {m.from === 'bot' ? render(m.text) : m.text}
                </div>
              </div>
            ))}
            <div ref={endRef} />
          </div>
          <div className="px-3 py-2 bg-white border-t border-pink-100 text-[11px] text-slate-600">
            {aiState === 'off' && (
              <div className="flex items-center gap-2">
                <select value={aiModel} onChange={(e) => setAiModel(e.target.value)} className="flex-1 min-w-0 border border-slate-200 rounded-lg px-1.5 py-1 bg-white">
                  {AI_MODELS.map((m) => (
                    <option key={m.id} value={m.id}>{m.label}</option>
                  ))}
                </select>
                <button type="button" onClick={enableAi} className="px-2.5 py-1 rounded-lg bg-violet-600 hover:bg-violet-700 text-white font-bold whitespace-nowrap">
                  🤖 Bật AI
                </button>
              </div>
            )}
            {aiState === 'loading' && <div>⏬ Đang chuẩn bị AI (lần đầu hơi lâu, chỉ tải 1 lần): <span className="text-slate-500">{aiProgress}</span></div>}
            {aiState === 'ready' && <div className="text-emerald-700 font-semibold">🤖 AI đã bật. Câu về xoá/sửa luôn dùng cảnh báo cố định, không qua AI.</div>}
            {aiState === 'nosupport' && <div className="text-amber-800">Máy này chưa hỗ trợ AI offline (cần Chrome mới + card đồ hoạ). Trợ lý vẫn dùng bình thường bằng gợi ý có sẵn.</div>}
            {aiState === 'error' && (
              <div className="text-rose-700">
                Không bật được AI: {aiProgress}{' '}
                <button type="button" onClick={() => setAiState('off')} className="underline font-semibold">Thử lại</button>
              </div>
            )}
          </div>
          <div className="px-3 pt-2 flex flex-wrap gap-1.5 bg-white border-t border-pink-100">
            {CHIPS.map((c) => (
              <button key={c} type="button" onClick={() => askSmart(c)} className="text-[11px] px-2 py-1 rounded-full bg-pink-50 border border-pink-200 text-pink-800 hover:bg-pink-100">
                {c}
              </button>
            ))}
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              askSmart(input);
            }}
            className="p-3 flex gap-2 bg-white"
          >
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Cô cần hỏi gì ạ?"
              className="flex-1 px-3 py-2 text-sm border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-pink-400"
            />
            <button type="submit" className="px-3 rounded-xl bg-pink-600 text-white hover:bg-pink-700" aria-label="Gửi">
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      )}
    </>
  );
}
