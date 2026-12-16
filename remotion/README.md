# remotion: Premium Motion Graphics Engine

Dựng video hoạt hình giấy cắt từ JSON. Demo: `projects/thay-boi-xem-voi` → `out/thay-boi-xem-voi.mp4`.

```bash
npm install
npm run audio -- thay-boi-xem-voi      # tạo giọng (cần server/ chạy: uv run dev)
npm run validate -- thay-boi-xem-voi   # schema, tham chiếu, asset, audio
npm run review -- thay-boi-xem-voi     # ảnh duyệt trong out/review/
npm run approve -- thay-boi-xem-voi --stage=assets      # rồi --stage=storyboard; --item=<ảnh> để duyệt từng ảnh
npm run movie -- thay-boi-xem-voi      # 1080p; --scale=1 là 720p, --scale=3 là 4K
npm run generate -- thay-boi-xem-voi   # audio + kiểm tra + render
npm run dev                            # Remotion Studio
npm run assets                         # sinh lại hình và âm thanh
```

Video mới: tạo `projects/<id>/project.json` (xem [docs/AI_AUTHORING.md](docs/AI_AUTHORING.md)).

## Duyệt trước khi render

Render bị chặn cho tới khi mọi ảnh tạo hình và storyboard đã được duyệt. Dễ nhất là dùng trang **Video** trong client
(cần `uv run dev` ở server và `npm run dev` ở client). Mỗi ảnh có nút Duyệt, Tạo lại; ảnh tạo hình có thêm Đổi mẫu
(đổi màu / viền giấy, lưu ở `public/assets/variants.json`; vẽ lại đè lên SVG của nhóm đó). Sửa một cảnh chỉ làm ảnh
của cảnh đó phải duyệt lại.

Thẻ nhân vật có phần **Sửa mô tả** (mũ, mặt, râu, trang phục, dáng, phụ kiện; mô tả gốc ở `scripts/character-specs.ts`):
**Tạo lại** chỉ vẽ lại các mảnh thuộc mục đã sửa, qua Claude Code CLI
(đã đăng nhập; tính vào hạn mức gói), hoặc qua API nếu `server/.env` có `ANTHROPIC_API_KEY`. Claude trả về danh sách mảnh giấy, lưu ở `public/assets/characters/<id>/design.json`;
**Bản gốc** bỏ bản đó (được cất vào `public/assets/design-backup/`). CLI:
`npm run design -- <dự án> --item=character-<id>.jpeg --sections='{"outfit":"..."}'`.

## Từ ý tưởng tới video (trang Video, 8 bước)

Ý tưởng → Kịch bản → Storyboard → Âm thanh → Hình ảnh → Dựng cảnh → Ráp, hậu kỳ → Xuất bản.
Ba bước đầu do `scripts/story.ts` xử lý (dữ liệu ở `projects/<id>/story.json`):

1. Claude đọc truyện và liệt kê **đúng** nhân vật (người hoặc con vật), bối cảnh, đạo cụ cần có. Chưa vẽ gì.
2. Bạn duyệt: mỗi mục chọn **Tạo mới** hoặc **Dùng lại** hình trong kho (mục đã có hình tương tự thì bắt buộc chọn).
   Danh sách thiếu / sai thì nhờ Claude sửa.
3. Claude vẽ các hình mới (mỗi hình một lượt), rồi viết kịch bản; sau đó dàn cảnh và code ghép thành `project.json`.

## Kho hình dùng chung

Hình mới được lưu lại để dự án sau chọn dùng lại. Danh mục ở `public/assets/library.json` (engine đọc file này),
dữ liệu vẽ nằm cạnh từng hình: `characters/<mã>/design.json` (người) hoặc `creature.json` (con vật),
`env/<mã>/drawing.json`, `props/<mã>/drawing.json`. Ở bước Hình ảnh, sửa mô tả rồi **Tạo lại** để Claude vẽ lại;
dự án khác dùng chung hình đó cũng đổi theo và cần duyệt lại. Bản cũ được cất vào `public/assets/design-backup/`.

## Màu và phong cách riêng của dự án (bước Hình ảnh)

Mỗi dự án đổi được màu (theo từng nhân vật, và bối cảnh + đạo cụ) và phong cách: giấy cắt, phẳng, viền mực, vải nỉ, nỉ phồng viền đen, pastel.
Lưu ở `projects/<id>/theme.json`. Hình gốc dùng chung không bị sửa: khi render, script tạo bản sao đã đổi màu ở
`out/theme/<id>/public`. Màu chữ phụ đề và tiêu đề không thuộc phần này.

## Âm thanh (bước 4)

Chọn giọng VieNeu cho từng nhân vật (nghe thử trước khi lưu), nghe lại từng câu, **Đọc lại** riêng một câu, rồi duyệt.
Đổi giọng làm toàn bộ ảnh dựng cảnh phải duyệt lại. Duyệt âm thanh ghi vào `projects/<id>/audio-approval.json` và không khoá các bước sau.

## Xem thử và sửa từng cảnh (bước Dựng cảnh)

- **Xem thử cảnh**: render riêng một cảnh ở 1920×1080 (video đầy đủ cũng vậy) vào `out/scenes/<id>/`, không cần duyệt.
  CLI: `npm run movie -- <dự án> --scene=<id cảnh>`.
- **Góc máy**: sửa tay kiểu máy, thời điểm, đối tượng nhìn, độ mạnh; thêm hoặc xoá góc. Không tốn lượt Claude.
- **Sửa cảnh**: Claude chỉ sửa góc máy, vị trí, hành động, đạo cụ và chuyển cảnh của một cảnh; lời thoại và tiêu đề giữ nguyên.
  Cảnh đó phải duyệt lại. **Hoàn tác** trả về bản trước lần sửa gần nhất (`projects/<id>/scene-backup/`).
- Với dự án làm từ ý tưởng, bấm tạo lại storyboard ở bước 3 sẽ ghi đè các lần sửa cảnh.

## Cấu trúc

```
src/schema          Zod: project, manifest, rig
src/engine          timeline, nạp + kiểm tra, SceneView, Movie, đạo cụ
src/characters      rig cha-con, animator
src/animation       preset chuyển động + easing
src/camera          preset camera + parallax
src/environments    môi trường (dữ liệu) + texture giấy
src/transitions     chuyển cảnh
src/motion          typography, phụ đề
scripts             asset, âm thanh, TTS, kiểm tra, render
public/assets       SVG/PNG/WAV (sinh bằng script; có thể thay bằng tranh vẽ tay cùng tên)
```

- **Thêm nhân vật:** một dòng `character(...)` trong `scripts/make-assets.ts`, hoặc một thư mục có `rig.json` và các file bộ phận.
- **Thêm đạo cụ:** `src/engine/props.tsx` và `propFiles.ts`. **Thêm môi trường:** `src/environments/library.ts`.
- **Xác định:** mọi hình là hàm của số frame, không dùng đồng hồ thực hay `Math.random`.

## Giới hạn

- Miệng theo biên độ âm thanh, không phải lip-sync theo âm vị.
- Tô sáng từng từ chia theo số ký tự (TTS không trả timing từng từ).
- Chưa dùng Three.js; chiều sâu là parallax 2.5D.
- Nhân vật chỉ có góc nhìn chính diện (lật trái/phải), chưa có góc nghiêng.

Giấy phép: Remotion miễn phí cho cá nhân và công ty tối đa 3 người (https://remotion.dev/license).
