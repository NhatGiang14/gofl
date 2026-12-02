# Nghiệm thu GoFL

Mục đích: phân biệt sản phẩm đã chạy được, kiểm thử tự động, và đóng góp nghiên cứu đã có bằng chứng. Không ghi PASS cho mục chưa chạy. Ghi commit (`git rev-parse HEAD`), hệ điều hành, Go/Node/VS Code, thời điểm, lệnh, kết quả và người kiểm tra.

## 1. Kiểm thử tự động

Ở gốc repository: `node scripts/verify.mjs`. Lưu output và xem CI của commit đó trên GitHub Actions. Cả ba hệ điều hành cần đạt trước khi tuyên bố tương thích đa nền tảng. `no test files` là không có unit test. Dataset chứa lỗi chủ đích không thuộc bộ unit test của công cụ.

## 2. Workspace demo độc lập (macOS/Linux)

Tại gốc repository:

```sh
ROOT="$(git rev-parse --show-toplevel)"
DEMO="$(mktemp -d "${TMPDIR:-/tmp}/gofl-demo.XXXXXX")"
cp -R "$ROOT/plan_crash/crash_repro/testdata/goflsample/." "$DEMO/"
rm -f "$DEMO/gofl-localize.json"
code -n "$DEMO"
```

Trên Windows dùng PowerShell, tại gốc repo:

```powershell
$root = (git rev-parse --show-toplevel).Trim()
$demo = Join-Path ([System.IO.Path]::GetTempPath()) ('gofl-demo-' + [guid]::NewGuid().ToString())
New-Item -ItemType Directory -Path $demo | Out-Null
Copy-Item -Path "$root/plan_crash/crash_repro/testdata/goflsample/*" -Destination $demo -Recurse
Remove-Item "$demo/gofl-localize.json" -ErrorAction SilentlyContinue
code -n $demo
```

Mỗi lần chạy E0/E1 hoặc thử một bản vá phải dùng một bản sao mới. Khi đánh giá Agent mù đáp án, dùng cơ chế workspace của `goflagent` (loại bỏ `bugs.json`, `gofl-localize.json` và dấu đáp án trong source); demo giao diện ở đây không được tính là thực nghiệm mù. Không gửi dữ liệu riêng tư, credentials hoặc source không được phép cho LLM.

## 3. Crash: C9

Mở VS Code tại bản sao. Command Palette → `gofl: Analyze (crash or slow benchmark)` → A crash → Run go test now → package `./crash`, regexp `^TestLoginAnon$`.

Kỳ vọng: panic nil pointer, file `crash/hard.go` trong kết quả, hàm `Token`/`Login` trên stack, prompt E1 có ranking. Nguyên nhân gốc `NewSession` có thể không xuất hiện trong stack. Chuyển E0 và chạy lại trên bản sao chưa sửa: prompt không chứa ranking. Xác nhận không mở nhầm dataset gốc.

Để demo gom nhóm, chạy ở thư mục bản sao (macOS/Linux):

```sh
{
  go test ./crash -run '^TestLoginAnon$' -count=1
  go test ./crash -run '^TestLogoutAnon$' -count=1
  go test ./crash -run '^TestRefreshAnon$' -count=1
} > c9.log 2>&1
```

Các lệnh cố ý thất bại; phân tích `c9.log` bằng A log file. Kỳ vọng ba trace cùng nguyên nhân được gom ở Level 4 theo thiết kế C9 (ghi số đo thực tế thay vì mặc định). Khi được hỏi lệnh tái hiện, có thể nhập từng lệnh qua `gofl.repro` hoặc dùng từng test riêng.

### Agent sửa C9

Dán prompt vào Agent trong thư mục demo. Bổ sung: chỉ sửa C9, không sửa test/bugs.json, không sửa các lỗi cố ý khác; ghi `gofl-localize.json` trước khi sửa; các test đang PASS trước đó phải tiếp tục PASS. Kiểm tra thủ công:

```sh
go test ./crash -run '^Test(LoginAnon|LogoutAnon|RefreshAnon|SessionOK)$' -count=1
```

Kỳ vọng PASS, đối chiếu `gofl-localize.json`, xem ghi chú màu cam/xanh dương và `gofl: Compare the Agent's changes` (xanh lá/đỏ). Kiểm tra diff thật và xác nhận nguyên nhân được sửa, không chỉ né panic. Không copy bản vá demo về dataset. Extension hiện chỉ snapshot các file GoFL nghi ngờ; nếu Agent sửa file khác, dùng Git diff hoặc công cụ so sánh ngoài để xác minh. Không coi đây là theo dõi toàn workspace.

## 4. Performance

Tạo bản sao mới của goflsample, mở VS Code tại bản sao. `gofl: Profile benchmark (gofl perf)` → Run a benchmark → `BenchmarkDedup` → `100,5000`. Trong workspace settings có thể đặt `"gofl.perfArgs": ["-pkg", "./perf", "-benchtime", "3s"]` để tăng mẫu. Không dùng 10000 với bộ mẫu này vì chỉ có n=100/1000/5000.

Kỳ vọng: hotspot, đường gọi nếu có, prompt E1. Kiểm tra Output → gofl nếu lỗi `NO_PROFILE`, tăng thời lượng đo khi cần. Nếu Agent tối ưu, chỉ sửa Dedup trong bản sao, giữ nguyên hành vi và test. Đo trước/sau cùng máy, cùng Go, cùng tham số, chạy lặp lại:

```sh
go test ./perf -run '^TestDedup$' -count=1
go test ./perf -run '^$' -bench '^BenchmarkDedup$' -benchtime 3s -count=5
```

Ghi số liệu ns/op từng lần, so sánh median theo cùng kích thước, báo cáo dao động. Không lấy số thời gian của người khác làm số đo mới. Nếu Agent làm thay đổi thứ tự hoặc tính đúng của kết quả thì bản vá không đạt, dù benchmark nhanh hơn. CPU profile không đo đầy đủ thời gian chờ I/O.

## 5. Điều kiện chốt bản tham chiếu

| Hạng mục | Minh chứng cần lưu | Trạng thái khi chưa có minh chứng |
|---|---|---|
| CLI Crash/Performance | log verify và CI tại commit cụ thể | NOT VERIFIED |
| Extension build | npm test và VSIX | NOT VERIFIED |
| UI Crash và gom nhóm | prompt + ảnh UI + log | NOT VERIFIED |
| UI Performance | hotspot, prompt, ảnh UI | NOT VERIFIED |
| Agent Crash/Performance | localization, diff, kết quả test, số đo | NOT VERIFIED |
| B1 (LLM thật) | 4 cấu hình, số lần chạy theo kế hoạch, model ID, raw results | NOT VERIFIED |
| Chất lượng bản vá | review ngữ nghĩa và kiểm thử | NOT VERIFIED |
| Thực nghiệm LMS | số liệu đã khử thông tin nhạy cảm, điều kiện đo | NOT VERIFIED |
| Báo cáo cuối kỳ | bản tổng hợp, phương pháp, giới hạn, nguồn dữ liệu | NOT VERIFIED |

Tham chiếu các báo cáo cũ để xác định công việc nào đã có minh chứng; không biến NOT VERIFIED thành PASS khi chưa kiểm tra. Nếu phạm vi môn học không bắt buộc một mục nghiên cứu, cần thống nhất với nhóm/giảng viên và ghi rõ là giới hạn thay vì giả lập kết quả. Khi các tiêu chí bắt buộc đạt, tạo tag tại commit đã nghiệm thu; giữ nguyên lịch sử và ghi nhận nguồn gốc mã.
