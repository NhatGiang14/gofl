# GoFL — định vị lỗi cho dự án Go (IT5440)

GoFL tái hiện và mở rộng hai hướng nghiên cứu về định vị lỗi, gồm hai CLI độc lập và một VS Code extension chung. Đây không phải một binary tích hợp cả hai lệnh. Agent sửa lỗi là công cụ bên ngoài; extension tạo prompt, hiển thị vị trí nghi ngờ và đối chiếu thay đổi.

| Hướng | Lệnh | Ý tưởng |
|---|---|---|
| Crash (C) | `gofl crash` | Phân tích stack trace, gom nhóm và xếp hạng file/hàm; tùy chọn LLM |
| Performance (E) | `gofl perf` | Differential profiling, hotspot và đường gọi quan trọng |

## Yêu cầu

Go 1.26 trở lên (module C hỗ trợ 1.23); Node.js 22; VS Code >= 1.90. Cần mạng để tải dependencies lần đầu. Không cần API key cho build, unit test hay smoke test offline. Agent/LLM thật có thể cần tài khoản, mạng và chi phí riêng.

## Kiểm tra từ bản clone sạch

Tại **thư mục gốc repository**, chạy:

```sh
node scripts/verify.mjs
```

Script chạy `go vet`, `go test -count=1`, build hai binary trong thư mục tạm, kiểm tra C9/E0/E1 và profiling với hai pprof lưu sẵn, `npm ci`, test và đóng gói extension. Để dùng dependency đã cài: `node scripts/verify.mjs --skip-install`. Chỉ kiểm tra C: `node scripts/verify.mjs --crash-only`. CI ở `.github/workflows/ci.yml` kiểm tra trên Linux, Windows và macOS. Không coi CI là minh chứng cho thao tác GUI hoặc thực nghiệm với Agent thật.

## Build và cài thủ công

Tại gốc repo, trên macOS/Linux:

```sh
(cd plan_crash/crash_repro && go build -trimpath -o gofl ./cmd/gofl)
(cd plan_efficency/gofl-run/src && go build -trimpath -o gofl ./cmd/gofl)
(cd extension && npm ci && npm run package)
code --install-extension extension/gofl-vscode-0.3.0.vsix --force
```

Trên Windows PowerShell:

```powershell
Push-Location plan_crash/crash_repro
 go build -trimpath -o gofl.exe ./cmd/gofl
Pop-Location
Push-Location plan_efficency/gofl-run/src
 go build -trimpath -o gofl.exe ./cmd/gofl
Pop-Location
Push-Location extension
 npm ci
 npm run package
Pop-Location
code --install-extension extension/gofl-vscode-0.3.0.vsix --force
```

Nếu `code` chưa có trong PATH, cài bằng **Extensions → Install from VSIX...**. Trong User Settings của VS Code, đặt `gofl.path` và `gofl.perfPath` thành đường dẫn tuyệt đối tới hai binary vừa build (Windows có `.exe`). Không commit đường dẫn cá nhân. Đặt `gofl.agentMode` là `e1` để nhận ranking, hoặc `e0` để đối chứng.

## Demo và nghiệm thu

Xem [hướng dẫn nghiệm thu](docs/ACCEPTANCE.md) để chạy C9, Performance và Agent trên bản sao dataset. `goflsample`/`goflrealworld` có lỗi cố ý: **không sửa dataset gốc, không yêu cầu toàn bộ test của dataset PASS**. Chạy `go test ./...` riêng trong hai module công cụ, không chạy ở gốc repo.

## Cấu trúc

- `plan_crash/crash_repro/`: CLI C, thuật toán, dữ liệu, benchmark, kết quả; [kế hoạch C](plan_crash/KE_HOACH_BAI_C.md).
- `plan_efficency/gofl-run/src/`: CLI E; [runbook](plan_efficency/gofl-run/RUNBOOK.md) và báo cáo trong thư mục cha.
- `extension/`: tích hợp VS Code, [hướng dẫn](extension/README.md).
- `papers/`: báo cáo tuần; `references/`: bài báo tham khảo.

## Giới hạn nghiên cứu

Kết quả trong `results/` và báo cáo là kết quả đã ghi nhận ở các phiên thực nghiệm trước. Không tự suy diễn rằng B1, Agent Performance, đánh giá ngữ nghĩa bản vá, thử nghiệm trên LMS hoặc báo cáo cuối kỳ đã hoàn tất. Đánh dấu rõ điều chưa xác minh và lưu minh chứng khi thực hiện mới.
